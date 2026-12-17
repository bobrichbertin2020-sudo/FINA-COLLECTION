package com.kacollection.service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import com.kacollection.controller.EmailService;
import com.kacollection.controller.JwtService;
import com.kacollection.model.AppUser;
import com.kacollection.model.Order;
import com.kacollection.model.Product;
import com.kacollection.model.LoginRequest;
import com.kacollection.repository.CatalogRepository;
import com.kacollection.repository.OrderRepository;
import org.jspecify.annotations.Nullable;
import org.mindrot.jbcrypt.BCrypt;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class StoreService {
    private static final Logger log = LoggerFactory.getLogger(StoreService.class);
    private static final Set<String> STATUSES = Set.of("Completed", "Terminated", "Pending");

    /** Dynamic categories: any slug 2-30 chars (letters, digits, spaces, dashes), stored lowercase with dashes. */
    private static final Pattern CATEGORY_PATTERN =
            Pattern.compile("^[A-Za-z0-9][A-Za-z0-9\\- ]{1,29}$");

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    /** Rwanda-only phone: +250XXXXXXXXX or local 0XXXXXXXXX (9 digits). Spaces/dashes tolerated. */
    private static final Pattern PHONE_PATTERN = Pattern.compile("^(?:\\+250|0)\\d{9}$");

    /** Strip spaces/dashes, convert local 0… to +250…. */
    private static String normalizeRwPhone(String raw) {
        String digits = raw.trim().replaceAll("[\\s\\-()]", "");
        if (digits.startsWith("0")) digits = "+250" + digits.substring(1);
        return digits;
    }

    /** Required Rwanda phone (orders): throws 400 with a helpful message. */
    private static String requireRwPhone(@Nullable Map<String, Object> body, String key) {
        String phone = normalizeRwPhone(required(body, key));
        if (!PHONE_PATTERN.matcher(phone).matches())
            throw badRequest(key + " must be a valid Rwanda number, e.g. +250788123456.");
        return phone;
    }

    /** Optional Rwanda phone (profile/register): "Not provided" passes through, else normalized. */
    @Nullable
    private static String optionalRwPhone(@Nullable String value) {
        if (value == null || "Not provided".equals(value)) return value;
        String phone = normalizeRwPhone(value);
        if (!PHONE_PATTERN.matcher(phone).matches())
            throw badRequest("contactNumber must be a valid Rwanda number, e.g. +250788123456.");
        return phone;
    }

    private static final BigDecimal MAX_PRICE = new BigDecimal("100000000");
    private static final int MAX_NAME = 255;
    private static final int MAX_DESC = 2000;
    private static final int MAX_IMAGE = 5_000_000;
    private static final int MAX_ADDRESS = 1000;
    private static final int MAX_STOCK = 1_000_000;

    private final CatalogRepository catalog;
    private final OrderRepository orders;
    private final String adminEmail;
    private final String adminPassword;
    private final JwtService jwt;
    private final EmailService mailer;
    private final String googleClientId;
    private final boolean devReturnResetToken;
    private final boolean googleDevFallback;

    public StoreService(CatalogRepository catalog, OrderRepository orders,
            @org.springframework.beans.factory.annotation.Value("${app.admin.email:admin@finatreasures.com}") String adminEmail,
            @org.springframework.beans.factory.annotation.Value("${app.admin.password:}") String adminPassword,
            JwtService jwt, EmailService mailer,
            @org.springframework.beans.factory.annotation.Value("${app.google.client-id:}") String googleClientId,
            @org.springframework.beans.factory.annotation.Value("${app.auth.dev-return-reset-token:true}") boolean devReturnResetToken,
            @org.springframework.beans.factory.annotation.Value("${app.auth.google-dev-fallback:false}") boolean googleDevFallback) {
        this.catalog = catalog;
        this.orders = orders;
        this.adminEmail = adminEmail == null ? "" : adminEmail.toLowerCase().trim();
        this.adminPassword = adminPassword == null ? "" : adminPassword;
        this.jwt = jwt;
        this.mailer = mailer;
        this.googleClientId = googleClientId == null ? "" : googleClientId.trim();
        this.devReturnResetToken = devReturnResetToken;
        this.googleDevFallback = googleDevFallback;
    }

    public List<Product> getProducts() {
        return catalog.findAll().stream().map(this::normalizeProduct).toList();
    }

    public Product getProductById(String id) {
        if (id == null || id.isBlank() || id.length() > 64) throw notFound("Product not found.");
        return catalog.findById(id.trim()).map(this::normalizeProduct)
                .orElseThrow(() -> notFound("Product not found."));
    }

    public record PageResult<T>(java.util.List<T> content, int page, int size, long totalElements, int totalPages) {
    }

    private static int safePage(Integer page) {
        if (page == null) return 0;
        return Math.max(0, page);
    }

    private static int safeSize(Integer size) {
        if (size == null) return 20;
        return Math.min(Math.max(size, 1), 100);
    }

    public PageResult<Product> getProductsPaged(Integer page, Integer size) {
        int p = safePage(page);
        int s = safeSize(size);
        long total = catalog.count();
        java.util.List<Product> content = catalog.findPage(s, p * s).stream()
                .map(this::normalizeProduct).toList();
        int totalPages = (int) Math.ceil(total / (double) s);
        return new PageResult<>(content, p, s, total, totalPages);
    }

    public PageResult<Order> getOrdersPaged(Integer page, Integer size) {
        int p = safePage(page);
        int s = safeSize(size);
        long total = orders.count();
        java.util.List<Order> content = orders.findPage(s, p * s);
        int totalPages = (int) Math.ceil(total / (double) s);
        return new PageResult<>(content, p, s, total, totalPages);
    }

    public PageResult<AppUser> getUsersPaged(Integer page, Integer size) {
        int p = safePage(page);
        int s = safeSize(size);
        long total = orders.countUsers();
        java.util.List<AppUser> content = orders.findUsersPage(s, p * s);
        int totalPages = (int) Math.ceil(total / (double) s);
        return new PageResult<>(content, p, s, total, totalPages);
    }

    public List<Product> getLowStock(int threshold) {
        int safe = Math.min(Math.max(threshold, 0), 1000);
        return catalog.findLowStock(safe).stream().map(this::normalizeProduct).toList();
    }

    public Product createProduct(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String name = required(body, "name");
        if (name.length() < 2 || name.length() > MAX_NAME) throw badRequest("name must be 2-255 characters.");
        String category = category(body);
        BigDecimal price = decimal(body.get("price"), "price");
        requirePriceRange(price);
        BigDecimal discountPrice = optionalDiscount(body.get("discountPrice"));
        requireDiscountRange(price, discountPrice);
        BigDecimal buyingPrice = requiredBuyingPrice(body.get("buyingPrice") == null
                ? body.get("buying_price") : body.get("buyingPrice"));
        String imageRaw = body.get("image") == null ? null : String.valueOf(body.get("image")).trim();
        java.util.List<String> gallery = images(body.get("images"));
        // Cover: explicit `image` wins, else the first gallery image. Gallery always
        // contains the cover first so the product page can swipe through everything.
        String image;
        if (imageRaw != null && !imageRaw.isBlank()) {
            image = sanitizeImage(imageRaw);
        } else if (gallery != null && !gallery.isEmpty()) {
            image = gallery.get(0);
        } else {
            throw badRequest("image is required.");
        }
        if (gallery == null) gallery = java.util.List.of(image);
        if (!gallery.contains(image)) {
            var withCover = new java.util.ArrayList<String>();
            withCover.add(image);
            withCover.addAll(gallery);
            gallery = withCover.stream().distinct().limit(MAX_IMAGES).toList();
        }
        String description = sanitizeText(optional(body, "description", ""), MAX_DESC, "description");
        int score = score(body.getOrDefault("score", 3));
        int stock = stock(body.getOrDefault("stock", body.getOrDefault("stockQuantity", 0)));
        java.util.List<String> sizes = sizes(body.get("sizes"));
        java.util.List<String> colors = colors(body.get("colors"));
        Product product = new Product("prod-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12),
                name.trim(), category, price, discountPrice, buyingPrice, image, gallery, description, score, stock,
                sizes, colors, null);
        return normalizeProduct(catalog.insert(product));
    }

    public Product updateProduct(String id, @Nullable Map<String, Object> body) {
        body = requireBody(body);
        requireId(id);
        // Fail loudly if the product does not exist instead of reporting a false success.
        catalog.findById(id).orElseThrow(() -> notFound("Product not found."));
        String category = optional(body, "category", null);
        if (category != null) category = normalizeCategory(category);
        String name = optional(body, "name", null);
        if (name != null && (name.trim().length() < 2 || name.length() > MAX_NAME))
            throw badRequest("name must be 2-255 characters.");
        BigDecimal price = body.get("price") == null ? null : decimal(body.get("price"), "price");
        if (price != null) requirePriceRange(price);
        // discountPrice: omitted -> unchanged; null/blank -> clear; value -> validate.
        boolean discountTouched = body.containsKey("discountPrice")
                || body.containsKey("discount_price") || body.containsKey("discount");
        Object discountRaw = body.containsKey("discountPrice") ? body.get("discountPrice")
                : body.containsKey("discount_price") ? body.get("discount_price") : body.get("discount");
        BigDecimal discountPrice = null;
        boolean clearDiscount = false;
        if (discountTouched) {
            if (discountRaw == null || String.valueOf(discountRaw).isBlank()) {
                clearDiscount = true;
            } else {
                discountPrice = decimal(discountRaw, "discountPrice");
            }
        }
        // Validate discount against the final price (new price if given, else current).
        BigDecimal finalPrice = price != null ? price
                : catalog.findById(id).map(Product::price).orElse(null);
        if (!discountTouched) {
            // Unchanged discount must still be valid against a new price.
            BigDecimal currentDiscount = catalog.findById(id).map(Product::discountPrice).orElse(null);
            if (price != null) requireDiscountRange(finalPrice, currentDiscount);
        } else if (!clearDiscount) {
            requireDiscountRange(finalPrice, discountPrice);
        }
        BigDecimal buyingPrice = null;
        if (body.containsKey("buyingPrice") || body.containsKey("buying_price")) {
            Object raw = body.containsKey("buyingPrice") ? body.get("buyingPrice") : body.get("buying_price");
            buyingPrice = requiredBuyingPrice(raw);
        }
        String image = body.get("image") == null ? null : sanitizeImage(String.valueOf(body.get("image")));
        // images: omitted -> unchanged; null/empty -> clear gallery; array -> set (cover prepended).
        boolean imagesTouched = body.containsKey("images");
        java.util.List<String> gallery = imagesTouched ? images(body.get("images")) : null;
        if (imagesTouched && gallery != null && !gallery.isEmpty()) {
            String cover = image != null ? image
                    : catalog.findById(id).map(Product::image).orElse(null);
            if (cover != null && !cover.isBlank() && !gallery.contains(cover)) {
                var withCover = new java.util.ArrayList<String>();
                withCover.add(cover);
                withCover.addAll(gallery);
                gallery = withCover.stream().distinct().limit(MAX_IMAGES).toList();
            }
        }
        String description = body.get("description") == null ? null
                : sanitizeText(String.valueOf(body.get("description")), MAX_DESC, "description");
        Integer score = body.get("score") == null ? null : score(body.get("score"));
        Integer stock = body.get("stock") == null && body.get("stockQuantity") == null ? null
                : stock(body.get("stock") == null ? body.get("stockQuantity") : body.get("stock"));
        // sizes: omitted -> unchanged; null/empty -> clear; array or comma string -> set.
        boolean sizesTouched = body.containsKey("sizes");
        java.util.List<String> sizes = sizesTouched ? sizes(body.get("sizes")) : null;
        // colors: same semantics as sizes.
        boolean colorsTouched = body.containsKey("colors");
        java.util.List<String> colors = colorsTouched ? colors(body.get("colors")) : null;
        boolean updated = catalog.update(id, name == null ? null : name.trim(), category, price,
                discountPrice, clearDiscount, buyingPrice, image,
                imagesTouched ? CatalogRepository.toImagesJson(gallery) : null, imagesTouched,
                description, score, stock, sizes,
                sizesTouched, colors, colorsTouched);
        if (!updated) throw notFound("Product not found.");
        return catalog.findById(id).map(this::normalizeProduct)
                .orElseThrow(() -> notFound("Product not found."));
    }

    public Product setStock(String id, int stock) {
        requireId(id);
        if (stock < 0 || stock > MAX_STOCK) throw badRequest("stock must be 0-" + MAX_STOCK + ".");
        if (!catalog.setStock(id, stock)) throw notFound("Product not found.");
        return catalog.findById(id).map(this::normalizeProduct)
                .orElseThrow(() -> notFound("Product not found."));
    }

    public void deleteProduct(String id) {
        requireId(id);
        if (!catalog.delete(id)) throw notFound("Product not found.");
    }

    public List<Order> getOrders() {
        return orders.findAll();
    }

    @Transactional
    public Order createOrder(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String username = required(body, "username");
        if (username.trim().length() < 2 || username.length() > 100)
            throw badRequest("username must be 2-100 characters.");
        String phone = requireRwPhone(body, "contactNumber");
        String email = required(body, "emailAddress").toLowerCase().trim();
        if (email.length() > MAX_NAME || !EMAIL_PATTERN.matcher(email).matches())
            throw badRequest("emailAddress is invalid.");
        String address = required(body, "address");
        if (address.trim().length() < 5 || address.length() > MAX_ADDRESS)
            throw badRequest("address must be 5-1000 characters.");

        // Server-side price truth: productId is required, prices from DB are authoritative.
        // Legacy clients may still send amountPaid/costPrice/productName/category -> ignored.
        String productId = optional(body, "productId", null);
        if (productId == null || productId.isBlank()) throw badRequest("productId is required.");
        Product product = catalog.findById(productId.trim())
                .orElseThrow(() -> notFound("Product not found."));

        AppUser user = orders.findUserByEmail(email).orElseGet(() -> orders.insertUser(
                new AppUser(null, username.trim(), phone.trim(), email, LocalDateTime.now(), "buyer")));
        // Returning buyer typed a (new) number at checkout: keep the account
        // fresh so the order below carries the number they just entered.
        if (!phone.equals(user.contactNumber())) {
            orders.updateProfile(user.id(), user.username(), phone);
            user = orders.findUserById(user.id()).orElseThrow();
        }
        int quantity = quantity(body.get("quantity"));
        String size = optionalSize(body.get("size"));
        String color = optionalColor(body.get("color"));
        // Decrement stock atomically by the ordered quantity; fail if not enough in stock.
        if (!catalog.decrementStock(product.id(), quantity))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Product is out of stock.");

        // Snapshot buying cost only when the product has a nonzero recorded buying price.
        BigDecimal effective = effectivePrice(product);
        BigDecimal qty = BigDecimal.valueOf(quantity);
        BigDecimal buyingPrice = product.buyingPrice();
        boolean costBasisKnown = buyingPrice != null && buyingPrice.signum() > 0;
        BigDecimal costPrice = costBasisKnown ? buyingPrice.multiply(qty) : BigDecimal.ZERO;
        Order order = new Order("order-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12),
                user.id(), product.id(), product.name(), product.category(),
                address.trim(), effective.multiply(qty), costPrice, costBasisKnown, "Pending", null,
                user.username(), user.contactNumber(), user.emailAddress(),
                quantity, size, color, effective);
        orders.insertOrder(order);
        Order saved = orders.findById(order.id()).orElseThrow();
        // Backend emails the admin + customer asynchronously; the order never waits on mail.
        try {
            String detail = (size == null ? "" : "Size " + size) + (color == null ? ""
                    : (size == null ? "" : " · ") + color);
            var line = new EmailService.OrderLine(product.name(), detail, quantity,
                    effective.multiply(qty).toPlainString());
            mailer.notifyAdminOrder(shopRecipients(), "New FINA Treasures order " + saved.id(),
                    user.username(), user.contactNumber(), user.emailAddress(), address.trim(),
                    java.util.List.of(line), effective.multiply(qty).toPlainString());
            mailer.confirmCustomerOrder(user.emailAddress(),
                    "Your FINA Treasures order " + saved.id() + " is received",
                    user.username(), java.util.List.of(line),
                    effective.multiply(qty).toPlainString(), address.trim());
        } catch (Exception ex) {
            log.warn("Order email failed for order {}: {}", saved.id(), ex.getMessage());
        }
        return saved;
    }

    /**
     * Cart checkout: one transaction for all bag lines + order emails
     * (one summary to the admin, one confirmation to the customer).
     */
    @Transactional
    public java.util.List<Order> createOrdersBatch(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String username = required(body, "username");
        if (username.trim().length() < 2 || username.length() > 100)
            throw badRequest("username must be 2-100 characters.");
        String phone = requireRwPhone(body, "contactNumber");
        String email = required(body, "emailAddress").toLowerCase().trim();
        if (email.length() > MAX_NAME || !EMAIL_PATTERN.matcher(email).matches())
            throw badRequest("emailAddress is invalid.");
        String address = required(body, "address");
        if (address.trim().length() < 5 || address.length() > MAX_ADDRESS)
            throw badRequest("address must be 5-1000 characters.");
        Object rawItems = body.get("items");
        java.util.List<Map<String, Object>> items;
        if (rawItems instanceof java.util.List<?> list) {
            items = new java.util.ArrayList<>(list.size());
            for (Object rawItem : list) {
                if (!(rawItem instanceof Map<?, ?> rawMap))
                    throw badRequest("items must contain objects.");
                Map<String, Object> item = new java.util.LinkedHashMap<>();
                for (Map.Entry<?, ?> entry : rawMap.entrySet()) {
                    if (!(entry.getKey() instanceof String key))
                        throw badRequest("items must contain objects with string keys.");
                    item.put(key, entry.getValue());
                }
                items.add(item);
            }
        } else {
            throw badRequest("items is required (non-empty array).");
        }
        if (items.isEmpty() || items.size() > 50) throw badRequest("items must have 1-50 entries.");

        AppUser user = orders.findUserByEmail(email).orElseGet(() -> orders.insertUser(
                new AppUser(null, username.trim(), phone.trim(), email, LocalDateTime.now(), "buyer")));
        // Same as single checkout: persist the number just typed at checkout.
        if (!phone.equals(user.contactNumber())) {
            orders.updateProfile(user.id(), user.username(), phone);
            user = orders.findUserById(user.id()).orElseThrow();
        }

        java.util.List<Order> saved = new java.util.ArrayList<>();
        java.math.BigDecimal total = BigDecimal.ZERO;
        for (Map<String, Object> item : items) {
            Object rawProductId = item.get("productId");
            if (rawProductId == null) throw badRequest("items[].productId is required.");
            String productId = String.valueOf(rawProductId).trim();
            if (productId.isBlank()) throw badRequest("items[].productId is required.");
            Product product = catalog.findById(productId)
                    .orElseThrow(() -> notFound("Product not found."));
            int qty = quantity(item.get("quantity"));
            String size = optionalSize(item.get("size"));
            String color = optionalColor(item.get("color"));
            if (!catalog.decrementStock(product.id(), qty))
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        product.name() + " is out of stock.");
            BigDecimal effective = effectivePrice(product);
            BigDecimal quantityAmount = BigDecimal.valueOf(qty);
            BigDecimal lineTotal = effective.multiply(quantityAmount);
            total = total.add(lineTotal);
            BigDecimal buyingPrice = product.buyingPrice();
            boolean costBasisKnown = buyingPrice != null && buyingPrice.signum() > 0;
            BigDecimal costPrice = costBasisKnown ? buyingPrice.multiply(quantityAmount) : BigDecimal.ZERO;
            Order order = new Order("order-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12),
                    user.id(), product.id(), product.name(), product.category(),
                    address.trim(), lineTotal, costPrice, costBasisKnown, "Pending", null,
                    user.username(), user.contactNumber(), user.emailAddress(),
                    qty, size, color, effective);
            orders.insertOrder(order);
            Order row = orders.findById(order.id()).orElseThrow();
            saved.add(row);
        }
        try {
            var lines = saved.stream()
                    .map(row -> {
                        String detail = (row.size() == null ? "" : "Size " + row.size())
                                + (row.color() == null ? ""
                                        : (row.size() == null ? "" : " · ") + row.color());
                        return new EmailService.OrderLine(row.productName(), detail, row.quantity(),
                                row.amountPaid().toPlainString());
                    })
                    .toList();
            mailer.notifyAdminOrder(shopRecipients(),
                    "New FINA Treasures order (" + saved.size() + " items)",
                    user.username(), user.contactNumber(), user.emailAddress(), address.trim(),
                    lines, total.toPlainString());
            mailer.confirmCustomerOrder(user.emailAddress(),
                    "Your FINA Treasures order (" + saved.size() + " items) is received",
                    user.username(), lines, total.toPlainString(), address.trim());
        } catch (Exception ex) {
            log.warn("Order batch email failed: {}", ex.getMessage());
        }
        return saved;
    }

    public Order updateOrderStatus(String id, @Nullable Map<String, Object> body) {
        body = requireBody(body);
        requireId(id);
        String status = required(body, "status");
        if (!STATUSES.contains(status)) {
            throw badRequest("status must be one of Completed, Terminated, Pending.");
        }
        if (!orders.updateStatus(id, status)) throw notFound("Order not found.");
        return orders.findById(id).orElseThrow(() -> notFound("Order not found."));
    }

    /** Delete an order — seller only, and only finished orders (Completed or
     * Terminated). Pending orders must be completed/terminated first. */
    public void deleteOrder(String id) {
        requireSeller();
        requireId(id);
        Order order = orders.findById(id).orElseThrow(() -> notFound("Order not found."));
        if (!"Completed".equals(order.status()) && !"Terminated".equals(order.status())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only Completed or Terminated orders can be deleted. Pending orders must be finished first.");
        }
        if (!orders.deleteOrder(id)) throw notFound("Order not found.");
        log.info("[orders] deleted {} (status {})", id, order.status());
    }

    /* ---------- Buyer account (self-service, JWT identity) ---------- */

    public record CurrentUser(int id, String email) {
    }

    private CurrentUser currentUser() {
        try {
            var auth = org.springframework.security.core.context.SecurityContextHolder
                    .getContext().getAuthentication();
            if (auth == null || !auth.isAuthenticated()) throw unauthorized();
            String principal = String.valueOf(auth.getPrincipal());
            int sep = principal.lastIndexOf('|');
            if (sep <= 0) throw unauthorized();
            String email = principal.substring(0, sep).toLowerCase().trim();
            int id = Integer.parseInt(principal.substring(sep + 1).trim());
            var user = orders.findUserById(id)
                    .orElseThrow(StoreService::unauthorized);
            if (user.emailAddress() == null || !user.emailAddress().equalsIgnoreCase(email)) throw unauthorized();
            return new CurrentUser(id, email);
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw unauthorized();
        }
    }

    public AppUser me() {
        CurrentUser current = currentUser();
        return orders.findUserById(current.id())
                .orElseThrow(() -> unauthorized());
    }

    public AppUser updateMe(@Nullable Map<String, Object> body) {
        CurrentUser current = currentUser();
        body = requireBody(body);
        AppUser user = orders.findUserById(current.id()).orElseThrow(StoreService::unauthorized);
        String username = body.containsKey("username") && body.get("username") != null
                ? String.valueOf(body.get("username")).trim()
                : user.username() == null ? "" : user.username();
        String contact = body.containsKey("contactNumber") && body.get("contactNumber") != null
                ? String.valueOf(body.get("contactNumber")).trim()
                : user.contactNumber() == null ? "Not provided" : user.contactNumber();
        if (username.length() < 2 || username.length() > 100)
            throw badRequest("username must be 2-100 characters.");
        if (!"Not provided".equals(contact)) contact = optionalRwPhone(contact);
        orders.updateProfile(current.id(), username, contact);
        return orders.findUserById(current.id()).orElseThrow(StoreService::unauthorized);
    }

    public Map<String, String> changePassword(@Nullable Map<String, Object> body) {
        CurrentUser current = currentUser();
        body = requireBody(body);
        String currentPassword = String.valueOf(body.getOrDefault("currentPassword", ""));
        String newPassword = String.valueOf(body.getOrDefault("newPassword",
                body.getOrDefault("password", "")));
        if (newPassword.length() < 8 || newPassword.length() > 128)
            throw badRequest("password must be 8-128 characters.");
        String hash = orders.findPasswordHashByEmail(current.email());
        if (hash != null && !hash.isBlank()) {
            if (currentPassword.isBlank() || !BCrypt.checkpw(currentPassword, hash))
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Current password is incorrect.");
        }
        orders.setPasswordHash(current.email(), BCrypt.hashpw(newPassword, BCrypt.gensalt(12)));
        log.info("[auth] password changed for user {}", current.id());
        return Map.of("message", "Password updated.");
    }

    public void deleteMe() {
        CurrentUser current = currentUser();
        if (orders.countPendingOrdersByUser(current.id()) > 0)
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This account has pending orders and cannot be deleted. Contact support instead.");
        if (orders.countOrdersByUser(current.id()) > 0) {
            // Completed orders exist: wipe personal data but keep the records.
            orders.anonymizeUser(current.id());
            return;
        }
        if (!orders.deleteUser(current.id())) throw unauthorized();
    }

    /** Admin user management: change buyer/seller role (cannot change yourself). */
    public AppUser setUserRole(int id, String role) {
        CurrentUser current = requireSeller();
        if (id == current.id())
            throw badRequest("You cannot change your own role.");
        if (!"buyer".equals(role) && !"seller".equals(role))
            throw badRequest("role must be buyer or seller.");
        if (!orders.updateRoleById(id, role)) throw notFound("Account not found.");
        return orders.findUserById(id).orElseThrow(() -> notFound("Account not found."));
    }

    /** Admin moderation: suspend (or unsuspend) an account. Suspended users
     * cannot sign in but their orders stay in the records. */
    public Map<String, Object> setUserDisabled(int id, boolean disabled) {
        CurrentUser current = requireSeller();
        if (id == current.id()) throw badRequest("You cannot suspend your own account.");
        if (!orders.setDisabled(id, disabled)) throw notFound("Account not found.");
        return orders.findUserById(id)
                .map(u -> Map.<String, Object>of("id", u.id(), "emailAddress", u.emailAddress(),
                        "disabled", disabled))
                .orElseThrow(() -> notFound("Account not found."));
    }

    /** Admin moderation: permanently terminate an account. Blocked while the
     * account has pending orders (suspend instead). Accounts with only
     * Completed orders are anonymized so sales records are never lost. */
    public void deleteUserAccount(int id) {
        CurrentUser current = requireSeller();
        if (id == current.id()) throw badRequest("You cannot delete your own account.");
        if (orders.countPendingOrdersByUser(id) > 0)
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This account has pending orders. Suspend it instead of deleting.");
        if (orders.countOrdersByUser(id) > 0) {
            if (!orders.anonymizeUser(id)) throw notFound("Account not found.");
            log.info("[auth] admin {} terminated (anonymized) account {}", current.id(), id);
            return;
        }
        if (!orders.deleteUser(id)) throw notFound("Account not found.");
        log.info("[auth] admin {} terminated account {}", current.id(), id);
    }

    public java.util.List<java.util.Map<String, Object>> getUsersForAdmin() {
        requireSeller();
        return orders.findAllForAdmin();
    }

    private CurrentUser requireSeller() {
        CurrentUser current = currentUser();
        AppUser admin = orders.findUserById(current.id()).orElseThrow(StoreService::unauthorized);
        if (!"seller".equalsIgnoreCase(admin.role()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Admin access required.");
        return current;
    }

    private void rejectSuspended(String email) {
        if (orders.findFlagsByEmail(email).map(com.kacollection.model.AccountFlags::disabled).orElse(false))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "This account was suspended. Contact support.");
    }

    private static ResponseStatusException unauthorized() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required.");
    }

    public boolean isEmailVerified(String email) {
        if (email == null) return true;
        return orders.findFlagsByEmail(email.toLowerCase().trim())
                .map(com.kacollection.model.AccountFlags::emailVerified).orElse(true);
    }

    /** Every shop inbox: ADMIN_EMAIL plus all active admin (seller) accounts,
     * so future admins automatically receive order mail. */
    private java.util.List<String> shopRecipients() {
        java.util.LinkedHashSet<String> all = new java.util.LinkedHashSet<>();
        if (adminEmail != null && !adminEmail.isBlank()) all.add(adminEmail.toLowerCase().trim());
        for (String seller : orders.findEmailsByRole("seller")) {
            if (seller != null && !seller.isBlank()) all.add(seller.toLowerCase().trim());
        }
        return java.util.List.copyOf(all);
    }

    public List<AppUser> getUsers() {
        return orders.findAllUsers();
    }

    @Transactional
    public AppUser login(LoginRequest request) {
        if (request == null) throw badRequest("Login data is required.");
        String email = requiredValue(request.email(), "email").toLowerCase().trim();
        if (email.length() > MAX_NAME || !EMAIL_PATTERN.matcher(email).matches())
            throw badRequest("email is invalid.");
        String firstName = requiredValue(request.firstName(), "firstName").trim();
        String lastName = requiredValue(request.lastName(), "lastName").trim();
        if (firstName.length() < 2 || firstName.length() > 50 || lastName.length() < 2 || lastName.length() > 50)
            throw badRequest("firstName/lastName must be 2-50 characters.");
        return orders.findUserByEmail(email).orElseGet(() -> orders.insertUser(
                new AppUser(null, firstName + " " + lastName, "Not provided", email, LocalDateTime.now(),
                        "buyer")));
    }

    @Transactional
    public AppUser register(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String email = required(body, "email").toLowerCase().trim();
        if (email.length() > MAX_NAME || !EMAIL_PATTERN.matcher(email).matches())
            throw badRequest("email is invalid.");
        String firstName = required(body, "firstName").trim();
        String lastName = required(body, "lastName").trim();
        if (firstName.length() < 2 || firstName.length() > 50 || lastName.length() < 2 || lastName.length() > 50)
            throw badRequest("firstName/lastName must be 2-50 characters.");
        String password = required(body, "password");
        if (password.length() < 8 || password.length() > 128)
            throw badRequest("password must be 8-128 characters.");
        String contactNumber = optionalRwPhone(optional(body, "contactNumber", "Not provided"));
        String hash = BCrypt.hashpw(password, BCrypt.gensalt(12));
        var existing = orders.findUserByEmail(email);
        if (existing.isPresent()) {
            String currentHash = orders.findPasswordHashByEmail(email);
            if (currentHash != null && !currentHash.isBlank()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered. Please sign in.");
            }
            // Legacy passwordless account: attach a password now (already verified).
            orders.setPasswordHash(email, hash);
            return orders.findUserByEmail(email).orElseThrow();
        }
        AppUser created = orders.insertUserWithPassword(
                new AppUser(null, (firstName + " " + lastName).trim(), contactNumber.trim(), email,
                        LocalDateTime.now(), "buyer"),
                hash);
        // New accounts need email approval before they can sign in.
        sendApprovalCode(email, created.username());
        return orders.findUserByEmail(email).orElseThrow();
    }

    /** Generate a 6-digit approval code, store only its hash, email the code. */
    private void sendApprovalCode(String email, String username) {
        String code = String.format("%06d", new java.security.SecureRandom().nextInt(1000000));
        orders.markUnverified(email, sha256(code), LocalDateTime.now().plusMinutes(15));
        try {
            mailer.sendVerificationCode(email, username, code);
        } catch (Exception ex) {
            log.warn("Approval email failed for {}: {}", email, ex.getMessage());
        }
    }

    /** Confirm a signup approval code and sign the user in (returns the user). */
    @Transactional
    public AppUser verifyCode(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String email = String.valueOf(body.getOrDefault("email", "")).toLowerCase().trim();
        String code = String.valueOf(body.getOrDefault("code", "")).trim().replaceAll("\\s+", "");
        if (!EMAIL_PATTERN.matcher(email).matches()) throw badRequest("email is invalid.");
        if (!code.matches("\\d{6}")) throw badRequest("code must be the 6-digit approval code.");
        var flags = orders.findFlagsByEmail(email)
                .orElseThrow(() -> badRequest("Code is invalid or expired."));
        if (flags.emailVerified()) return orders.findUserByEmail(email).orElseThrow();
        if (flags.verifyCodeHash() == null || !flags.verifyCodeHash().equals(sha256(code))
                || flags.verifyExpiresAt() == null
                || flags.verifyExpiresAt().isBefore(LocalDateTime.now()))
            throw badRequest("Code is invalid or expired.");
        orders.verifyEmail(email);
        log.info("[auth] email verified for user {}", flags.userId());
        return orders.findUserByEmail(email).orElseThrow();
    }

    /** Re-send an approval code (generic response, throttled). */
    public Map<String, String> resendCode(@Nullable Map<String, Object> body, String ip) {
        body = requireBody(body);
        String email = String.valueOf(body.getOrDefault("email", "")).toLowerCase().trim();
        if (!throttleKey("verify:" + email) || !throttleKey("verifyip:" + (ip == null ? "?" : ip)))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many requests. Please try again later.");
        orders.findUserByEmail(email).ifPresent(user -> orders.findFlagsByEmail(email)
                .filter(flags -> !flags.emailVerified())
                .ifPresent(flags -> sendApprovalCode(email, user.username())));
        return Map.of("message", "If this email has a pending account, a new code was sent.");
    }

    private final java.util.concurrent.ConcurrentHashMap<String,
            java.util.Deque<LocalDateTime>> verifyHits = new java.util.concurrent.ConcurrentHashMap<>();

    private boolean throttleKey(String key) {
        LocalDateTime now = LocalDateTime.now();
        java.util.Deque<LocalDateTime> dq = verifyHits.computeIfAbsent(key, k -> new java.util.ArrayDeque<>());
        synchronized (dq) {
            while (!dq.isEmpty() && dq.peekFirst().isBefore(now.minusHours(1))) dq.pollFirst();
            if (dq.size() >= 3) return false;
            dq.addLast(now);
            return true;
        }
    }

    private static String sha256(String value) {
        try {
            byte[] digest = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    @Transactional
    public AppUser loginWithPassword(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String email = required(body, "email").toLowerCase().trim();
        if (!EMAIL_PATTERN.matcher(email).matches()) throw badRequest("email is invalid.");
        String password = required(body, "password");
        if (password.isBlank()) throw badRequest("password is required.");
        // Admin bootstrap: ADMIN_EMAIL + ADMIN_PASSWORD (env) grants seller without a prior DB hash.
        if (!adminEmail.isEmpty() && email.equals(adminEmail) && !adminPassword.isEmpty()
                && password.equals(adminPassword)) {
            return ensureSeller(email, "System Administrator");
        }
        var user = orders.findUserByEmail(email).orElseThrow(
                () -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password."));
        var flags = orders.findFlagsByEmail(email).orElse(null);
        if (flags != null && flags.disabled())
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "This account was suspended. Contact support.");
        if (flags != null && !flags.emailVerified())
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Please verify your email first. Check your inbox for the approval code.");
        String hash = orders.findPasswordHashByEmail(email);
        if (hash == null || hash.isBlank() || !BCrypt.checkpw(password, hash)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }
        return user;
    }

    /** Creates/promotes the admin user to role seller (used for env-password bootstrap). */
    @Transactional
    public AppUser ensureSeller(String email, String displayName) {
        if (email == null || email.isBlank()) throw badRequest("email is required.");
        String normalized = email.toLowerCase().trim();
        var existing = orders.findUserByEmail(normalized);
        if (existing.isPresent()) {
            AppUser user = existing.orElseThrow();
            if (!"seller".equalsIgnoreCase(user.role())) {
                orders.updateRole(normalized, "seller");
            }
            return orders.findUserByEmail(normalized).orElseThrow();
        }
        String hash = adminPassword.isEmpty() ? null
                : BCrypt.hashpw(adminPassword, BCrypt.gensalt(12));
        if (hash == null) {
            return orders.insertUser(new AppUser(null, displayName, "Not provided", normalized,
                    LocalDateTime.now(), "seller"));
        }
        return orders.insertUserWithPassword(new AppUser(null, displayName, "Not provided", normalized,
                LocalDateTime.now(), "seller"), hash);
    }

    /**
     * Forgot password: always returns a generic message (no email enumeration).
     * A short-lived reset token is logged server-side; in dev it is also
     * returned so the UI can complete the reset without an email provider.
     */
    public Map<String, Object> forgotPassword(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String email = String.valueOf(body.getOrDefault("email", "")).toLowerCase().trim();
        if (!EMAIL_PATTERN.matcher(email).matches()) throw badRequest("email is invalid.");
        String token = jwt.generateResetToken(email);
        boolean exists = orders.findUserByEmail(email).isPresent();
        log.info("[auth] password reset requested for {} (exists={}). Reset token (valid 1h): {}",
                email, exists, token);
        if (devReturnResetToken) {
            return Map.of("message",
                    "If an account exists for this email, a reset link was sent. (Dev: token returned.)",
                    "resetToken", token);
        }
        return Map.of("message", "If an account exists for this email, a reset link was sent.");
    }

    @Transactional
    public AppUser resetPassword(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String token = String.valueOf(body.getOrDefault("token", "")).trim();
        String newPassword = String.valueOf(body.getOrDefault("newPassword",
                body.getOrDefault("password", "")));
        if (token.isEmpty()) throw badRequest("token is required.");
        if (newPassword.length() < 8 || newPassword.length() > 128)
            throw badRequest("password must be 8-128 characters.");
        String email = jwt.validateResetToken(token);
        if (email == null) throw badRequest("Reset link is invalid or expired.");
        var user = orders.findUserByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Account not found."));
        orders.setPasswordHash(email, BCrypt.hashpw(newPassword, BCrypt.gensalt(12)));
        log.info("[auth] password reset completed for {}", email);
        return orders.findUserByEmail(email).orElse(user);
    }

    /**
     * Google sign-in. When GOOGLE_CLIENT_ID is configured and an idToken is
     * supplied, it is verified against Google's tokeninfo endpoint (aud must
     * match). Otherwise a dev fallback accepts a verified-frontend email payload.
     */
    @Transactional
    public AppUser googleLogin(@Nullable Map<String, Object> body) {
        body = requireBody(body);
        String idToken = String.valueOf(body.getOrDefault("idToken",
                body.getOrDefault("credential", ""))).trim();
        if (!idToken.isEmpty() && !"null".equals(idToken)) {
            Map<String, Object> info = verifyGoogleToken(idToken);
            String email = String.valueOf(info.getOrDefault("email", "")).toLowerCase().trim();
            if (!EMAIL_PATTERN.matcher(email).matches())
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google account has no valid email.");
            if (!googleClientId.isEmpty()) {
                String aud = String.valueOf(info.getOrDefault("aud", ""));
                if (!googleClientId.equals(aud))
                    throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google token audience mismatch.");
            }
            Object verified = info.get("email_verified");
            if ("false".equalsIgnoreCase(String.valueOf(verified)))
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Google email is not verified.");
            String given = String.valueOf(info.getOrDefault("given_name", "")).trim();
            String family = String.valueOf(info.getOrDefault("family_name", "")).trim();
            String name = String.valueOf(info.getOrDefault("name", "")).trim();
            if (given.isEmpty() && !name.isEmpty()) {
                String[] parts = name.split("\\s+");
                given = parts[0];
                family = parts.length > 1 ? String.join(" ", java.util.Arrays.copyOfRange(parts, 1, parts.length)) : given;
            }
            if (given.length() < 2) given = email.split("@")[0];
            if (family.length() < 2) family = given;
            final String f = given.substring(0, Math.min(50, given.length()));
            final String l = family.substring(0, Math.min(50, family.length()));
            rejectSuspended(email);
            AppUser googleUser = orders.findUserByEmail(email).orElseGet(() -> orders.insertUser(
                    new AppUser(null, (f + " " + l).trim(), "Not provided", email, LocalDateTime.now(), "buyer")));
            orders.verifyEmail(email); // Google emails are already verified.
            return orders.findUserByEmail(email).orElse(googleUser);
        }
        // Dev fallback (no GIS configured): trust email+names from the client.
        // DANGEROUS in production (anyone can claim any email) — hard-off
        // unless explicitly enabled for local development.
        if (!googleDevFallback)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Google sign-in is not enabled on this server.");
        String email = String.valueOf(body.getOrDefault("email", "")).toLowerCase().trim();
        if (!EMAIL_PATTERN.matcher(email).matches()) throw badRequest("email is invalid.");
        String firstName = String.valueOf(body.getOrDefault("firstName", "Google")).trim();
        String lastName = String.valueOf(body.getOrDefault("lastName", "User")).trim();
        if (firstName.length() < 2) firstName = email.split("@")[0];
        if (lastName.length() < 2) lastName = firstName;
        final String f = firstName.substring(0, Math.min(50, firstName.length()));
        final String l = lastName.substring(0, Math.min(50, lastName.length()));
        log.warn("[auth] Google dev-fallback login for {} (configure GOOGLE_CLIENT_ID + GIS for verified login).", email);
        rejectSuspended(email);
        AppUser fallbackUser = orders.findUserByEmail(email).orElseGet(() -> orders.insertUser(
                new AppUser(null, (f + " " + l).trim(), "Not provided", email, LocalDateTime.now(), "buyer")));
        orders.verifyEmail(email);
        return orders.findUserByEmail(email).orElse(fallbackUser);
    }

    private Map<String, Object> verifyGoogleToken(String idToken) {
        try {
            var rest = new org.springframework.web.client.RestTemplate();
            String url = "https://oauth2.googleapis.com/tokeninfo?id_token="
                    + java.net.URLEncoder.encode(idToken, java.nio.charset.StandardCharsets.UTF_8);
            var response = rest.exchange(url, org.springframework.http.HttpMethod.GET,
                    org.springframework.http.HttpEntity.EMPTY,
                    new org.springframework.core.ParameterizedTypeReference<Map<String, Object>>() {
                    });
            @Nullable Map<String, Object> info = response.getBody();
            if (info == null || info.containsKey("error"))
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid Google credential.");
            return info;
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Could not verify Google credential.");
        }
    }

    private Product normalizeProduct(@Nullable Product product) {
        if (product == null) throw new IllegalStateException("Catalog returned a null product.");
        BigDecimal price = product.price();
        if (price == null) throw new IllegalStateException("Stored product price is null.");
        BigDecimal discount = product.discountPrice();
        if (discount != null && (discount.compareTo(BigDecimal.ZERO) < 0
                || discount.compareTo(price) >= 0)) {
            discount = null; // stale discount can never be charged; hide it.
        }
        BigDecimal buying = product.buyingPrice() == null ? BigDecimal.ZERO
                : product.buyingPrice().max(BigDecimal.ZERO);
        return new Product(product.id(), product.name(), product.category(), price, discount,
                buying, product.image(), normalizeImages(product.images()),
                product.description() == null ? "" : product.description(),
                product.score() == null ? 3 : product.score(),
                product.stock() == null ? 0 : Math.max(0, product.stock()),
                normalizeSizes(product.sizes()), normalizeColors(product.colors()), product.createdAt());
    }

    /** Price the buyer actually pays: original minus the discount amount (RWF off). */
    private static BigDecimal effectivePrice(@Nullable Product product) {
        if (product == null)
            throw new IllegalStateException("Product is required to calculate its effective price.");
        BigDecimal price = product.price();
        if (price == null)
            throw new IllegalStateException("Product and price are required to calculate its effective price.");
        BigDecimal discount = product.discountPrice();
        if (discount != null && discount.compareTo(BigDecimal.ZERO) >= 0
                && discount.compareTo(price) < 0) {
            return price.subtract(discount);
        }
        return price;
    }

    private static String category(@Nullable Map<String, Object> body) {
        return normalizeCategory(required(body, "category"));
    }

    private static String required(@Nullable Map<String, Object> body, String key) {
        String value = optional(body, key, null);
        return requiredValue(value, key);
    }

    private static String requiredValue(@Nullable String value, String key) {
        if (value == null || value.isBlank()) throw badRequest(key + " is required.");
        return value;
    }

    @Nullable
    private static String optional(@Nullable Map<String, Object> body, String key, @Nullable String fallback) {
        if (body == null) return fallback;
        Object value = body.get(key);
        return value == null ? fallback : String.valueOf(value);
    }

    private static Map<String, Object> requireBody(@Nullable Map<String, Object> body) {
        if (body == null) throw badRequest("Request body is required.");
        return body;
    }

    private static BigDecimal decimal(Object value, String key) {
        try {
            if (value == null || String.valueOf(value).isBlank()) throw new NumberFormatException();
            return new BigDecimal(String.valueOf(value));
        } catch (NumberFormatException exception) {
            throw badRequest(key + " must be a number.");
        }
    }

    private static void requirePriceRange(BigDecimal price) {
        if (price.compareTo(BigDecimal.ZERO) < 0 || price.compareTo(MAX_PRICE) > 0)
            throw badRequest("price must be between 0 and 100000000.");
    }

    private static BigDecimal requiredBuyingPrice(Object value) {
        BigDecimal buying = decimal(value, "buyingPrice");
        if (buying.compareTo(BigDecimal.ZERO) < 0 || buying.compareTo(MAX_PRICE) > 0)
            throw badRequest("buyingPrice must be between 0 and 100000000.");
        return buying;
    }

    private static Integer score(Object value) {
        int parsed;
        try {
            parsed = Integer.parseInt(String.valueOf(value));
        } catch (NumberFormatException exception) {
            throw badRequest("score must be a number.");
        }
        if (parsed < 1 || parsed > 5) throw badRequest("score must be 1-5.");
        return parsed;
    }

    private static Integer stock(Object value) {
        int parsed;
        try {
            parsed = Integer.parseInt(String.valueOf(value));
        } catch (NumberFormatException exception) {
            throw badRequest("stock must be a number.");
        }
        if (parsed < 0 || parsed > MAX_STOCK) throw badRequest("stock must be 0-" + MAX_STOCK + ".");
        return parsed;
    }

    /**
     * Allow https:// URLs, site-local /... paths, and device uploads encoded as
     * {@code data:image/...;base64,...} (admin uploads from PC/phone are converted
     * to data URLs on the frontend). Reject javascript:/vbscript: and non-image data:.
     */
    private static String sanitizeImage(String raw) {
        if (raw == null) throw badRequest("image is required.");
        String value = raw.trim();
        if (value.isEmpty() || value.length() > MAX_IMAGE) throw badRequest("image URL is invalid.");
        String lower = value.toLowerCase();
        if (lower.startsWith("javascript:") || lower.startsWith("vbscript:"))
            throw badRequest("image URL scheme is not allowed.");
        if (value.startsWith("/")) return value; // local /image.jpg etc.
        if (lower.startsWith("https://")) return value;
        if (lower.startsWith("data:image/png;")
                || lower.startsWith("data:image/jpeg;")
                || lower.startsWith("data:image/jpg;")
                || lower.startsWith("data:image/webp;")
                || lower.startsWith("data:image/gif;")) return value;
        throw badRequest("image must be an https:// URL, a local /path, or an uploaded image.");
    }

    private static String sanitizeText(String raw, int max, String field) {
        if (raw == null) return "";
        if (raw.length() > max) throw badRequest(field + " is too long (max " + max + ").");
        return raw.trim();
    }

    private static void requireId(String id) {
        if (id == null || id.isBlank() || id.length() > 64) throw badRequest("Invalid id.");
    }

    /** Admin-set available sizes: JSON array or comma string; each 1-16 chars, max 20. */
    private static java.util.List<String> sizes(Object value) {
        if (value == null) return java.util.List.of();
        java.util.List<String> raw;
        if (value instanceof java.util.List<?> list) {
            raw = list.stream().map(v -> v == null ? "" : String.valueOf(v)).toList();
        } else {
            String text = String.valueOf(value);
            raw = text.isBlank() ? java.util.List.of() : java.util.Arrays.asList(text.split(","));
        }
        java.util.List<String> cleaned = raw.stream().map(String::trim)
                .filter(s -> !s.isEmpty()).toList();
        if (cleaned.size() > 20) throw badRequest("sizes must have at most 20 entries.");
        for (String s : cleaned) {
            if (s.length() > 16) throw badRequest("each size must be at most 16 characters.");
        }
        return cleaned;
    }

    private static java.util.List<String> normalizeSizes(@Nullable List<String> sizes) {
        if (sizes == null) return java.util.List.of();
        return sizes.stream().filter(s -> s != null).map(String::trim)
                .filter(s -> !s.isEmpty() && s.length() <= 16).distinct().limit(20).toList();
    }

    /** Admin-set available colors: JSON array or comma string; each 1-32 chars, max 20. */
    private static java.util.List<String> colors(Object value) {
        if (value == null) return java.util.List.of();
        java.util.List<String> raw;
        if (value instanceof java.util.List<?> list) {
            raw = list.stream().map(v -> v == null ? "" : String.valueOf(v)).toList();
        } else {
            String text = String.valueOf(value);
            raw = text.isBlank() ? java.util.List.of() : java.util.Arrays.asList(text.split(","));
        }
        java.util.List<String> cleaned = raw.stream().map(String::trim)
                .filter(s -> !s.isEmpty()).toList();
        if (cleaned.size() > 20) throw badRequest("colors must have at most 20 entries.");
        for (String s : cleaned) {
            if (s.length() > 32) throw badRequest("each color must be at most 32 characters.");
        }
        return cleaned;
    }

    private static java.util.List<String> normalizeColors(@Nullable List<String> colors) {
        if (colors == null) return java.util.List.of();
        return colors.stream().filter(s -> s != null).map(String::trim)
                .filter(s -> !s.isEmpty() && s.length() <= 32).distinct().limit(20).toList();
    }

    private static final int MAX_IMAGES = 5;

    /** Product gallery: JSON array (or single value); 1-5 entries, each a valid image. */
    @Nullable
    private static List<String> images(@Nullable Object value) {
        if (value == null) return null; // absent -> caller decides default
        java.util.List<String> raw;
        if (value instanceof java.util.List<?> list) {
            raw = list.stream().map(v -> v == null ? "" : String.valueOf(v)).toList();
        } else {
            String text = String.valueOf(value);
            raw = text.isBlank() ? java.util.List.of() : java.util.List.of(text);
        }
        java.util.List<String> cleaned = raw.stream().map(String::trim)
                .filter(s -> !s.isEmpty()).distinct().toList();
        if (cleaned.size() > MAX_IMAGES)
            throw badRequest("a product can have at most " + MAX_IMAGES + " images.");
        for (String s : cleaned) sanitizeImage(s);
        return cleaned;
    }

    private static java.util.List<String> normalizeImages(@Nullable List<String> images) {
        if (images == null) return java.util.List.of();
        return images.stream().filter(s -> s != null).map(String::trim)
                .filter(s -> !s.isEmpty()).distinct().limit(MAX_IMAGES).toList();
    }

    private static int quantity(Object value) {
        if (value == null || String.valueOf(value).isBlank()) return 1;
        int parsed;
        try {
            parsed = Integer.parseInt(String.valueOf(value).trim());
        } catch (NumberFormatException exception) {
            throw badRequest("quantity must be a number.");
        }
        if (parsed < 1 || parsed > 100) throw badRequest("quantity must be 1-100.");
        return parsed;
    }

    @Nullable
    private static String optionalSize(@Nullable Object value) {
        if (value == null || String.valueOf(value).isBlank()) return null;
        String size = String.valueOf(value).trim();
        if (size.length() > 16) throw badRequest("size must be at most 16 characters.");
        return size;
    }

    @Nullable
    private static String optionalColor(@Nullable Object value) {
        if (value == null || String.valueOf(value).isBlank()) return null;
        String color = String.valueOf(value).trim();
        if (color.length() > 32) throw badRequest("color must be at most 32 characters.");
        return color;
    }

    private static String normalizeCategory(String raw) {
        if (raw == null || raw.isBlank()) throw badRequest("category is required.");
        String value = raw.trim();
        if (!CATEGORY_PATTERN.matcher(value).matches())
            throw badRequest("category must be 2-30 letters, numbers, spaces or dashes.");
        return value.toLowerCase().replaceAll("\\s+", "-");
    }

    @Nullable
    private static BigDecimal optionalDiscount(@Nullable Object value) {
        if (value == null || String.valueOf(value).isBlank()) return null;
        return decimal(value, "discountPrice");
    }

    private static void requireDiscountRange(@Nullable BigDecimal price, @Nullable BigDecimal discount) {
        if (discount == null) return;
        if (discount.compareTo(BigDecimal.ZERO) < 0 || discount.compareTo(MAX_PRICE) > 0)
            throw badRequest("discount (RWF off) must be between 0 and 100000000.");
        if (price != null && discount.compareTo(price) >= 0)
            throw badRequest("discount (RWF off) must be lower than the original price (or empty for no discount).");
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private static ResponseStatusException notFound(String message) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, message);
    }
}
