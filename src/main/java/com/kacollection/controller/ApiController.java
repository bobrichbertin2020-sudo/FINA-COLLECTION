package com.kacollection.controller;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import com.kacollection.model.AppUser;
import com.kacollection.model.Order;
import com.kacollection.model.Product;
import com.kacollection.model.LoginRequest;
import com.kacollection.service.ContactService;
import com.kacollection.service.PasswordResetService;
import com.kacollection.service.StoreService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
// CORS is enforced globally in WebConfig (env-driven app.cors.allowed-origins).
public class ApiController {
    public record AuthResponse(
            Integer id,
            String username,
            String emailAddress,
            String role,
            String token,
            boolean emailVerified) {
    }

    private AuthResponse toAuthResponse(AppUser user, JwtService jwt) {
        String role = user.role() == null ? "buyer" : user.role();
        String token = jwt.generateToken(user.id() == null ? 0 : user.id(), user.emailAddress(), role);
        return new AuthResponse(user.id(), user.username(), user.emailAddress(), role, token,
                service.isEmailVerified(user.emailAddress()));
    }

    private final StoreService service;
    private final JwtService jwt;
    private final EmailService email;
    private final ContactService contact;
    private final PasswordResetService passwordResets;

    public ApiController(StoreService service, JwtService jwt, EmailService email,
            ContactService contact, PasswordResetService passwordResets) {
        this.service = service;
        this.jwt = jwt;
        this.email = email;
        this.contact = contact;
        this.passwordResets = passwordResets;
    }

    /* ---------- DTOs (bean validation, no mass-assignment via Map) ---------- */

    public record ProductCreate(
            @NotBlank @Size(min = 2, max = 255) String name,
            @NotBlank @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9\\- ]{1,29}$") String category,
            @DecimalMin("0") BigDecimal price,
            @DecimalMin("0") BigDecimal discountPrice,
            @DecimalMin("0") BigDecimal buyingPrice,
            @NotBlank @Size(max = 5000000) String image,
            @Size(max = 2000) String description,
            @Min(1) @Max(5) Integer score,
            @Min(0) @Max(1000000) Integer stock,
            @Size(max = 20) List<String> sizes,
            @Size(max = 20) List<String> colors,
            @Size(max = 5) List<String> images) {
    }

    public record ProductUpdate(
            @Size(min = 2, max = 255) String name,
            @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9\\- ]{1,29}$") String category,
            @DecimalMin("0") BigDecimal price,
            @DecimalMin("0") BigDecimal discountPrice,
            @DecimalMin("0") BigDecimal buyingPrice,
            @Size(max = 5000000) String image,
            @Size(max = 2000) String description,
            @Min(1) @Max(5) Integer score,
            @Min(0) @Max(1000000) Integer stock) {
    }

    public record OrderCreate(
            @NotBlank @Size(min = 2, max = 100) String username,
            @NotBlank @Size(min = 7, max = 20) String contactNumber,
            @NotBlank @Size(max = 255) String emailAddress,
            @NotBlank @Size(min = 5, max = 1000) String address,
            @NotBlank @Size(max = 64) String productId,
            @Min(1) @Max(100) Integer quantity,
            @Size(max = 16) String size,
            @Size(max = 32) String color) {
    }

    public record StatusUpdate(@NotBlank String status) {
    }

    public record StockUpdate(@Min(0) @Max(1000000) int stock) {
    }

    public record RegisterRequest(
            @NotBlank String email,
            @NotBlank String firstName,
            @NotBlank String lastName,
            @NotBlank @Size(min = 8, max = 128) String password,
            String contactNumber) {
    }

    public record PasswordLoginRequest(@NotBlank String email, @NotBlank String password) {
    }

    public record ForgotRequest(@NotBlank String email) {
    }

    public record ResetRequest(@NotBlank String token, @NotBlank @Size(min = 8, max = 128) String newPassword) {
    }

    public record OrderItem(
            @NotBlank @Size(max = 64) String productId,
            @Min(1) @Max(100) Integer quantity,
            @Size(max = 16) String size,
            @Size(max = 32) String color) {
    }

    /** Website contact form. name/email required only for anonymous visitors
     * (signed-in buyers are identified from the JWT); message always required. */
    public record ContactCreate(
            @Size(min = 2, max = 100) String name,
            @Size(max = 255) String email,
            @NotBlank @Size(min = 5, max = 2000) String message) {
    }

    public record ForgotPasswordV2Request(
            @NotBlank @jakarta.validation.constraints.Email @Size(max = 255) String email) {
    }

    public record ResetPasswordV2Request(
            @NotBlank String token,
            @NotBlank @Size(min = 8, max = 128) String newPassword) {
    }

    public record ProfileUpdate(
            @Size(min = 2, max = 100) String username,
            @Size(max = 20) String contactNumber) {
    }

    public record RoleUpdate(@NotBlank String role) {
    }

    public record ChangePasswordRequest(
            String currentPassword,
            @NotBlank @Size(min = 8, max = 128) String newPassword) {
    }

    public record OrderBatchCreate(
            @NotBlank @Size(min = 2, max = 100) String username,
            @NotBlank @Size(min = 7, max = 20) String contactNumber,
            @NotBlank @Size(max = 255) String emailAddress,
            @NotBlank @Size(min = 5, max = 1000) String address,
            @Size(min = 1, max = 50) java.util.List<@Valid OrderItem> items) {
    }

    private static Map<String, Object> toMap(ProductCreate dto) {
        var map = new java.util.HashMap<String, Object>();
        map.put("name", dto.name());
        map.put("category", dto.category());
        map.put("price", dto.price());
        if (dto.discountPrice() != null) map.put("discountPrice", dto.discountPrice());
        if (dto.buyingPrice() != null) map.put("buyingPrice", dto.buyingPrice());
        map.put("image", dto.image());
        map.put("description", dto.description() == null ? "" : dto.description());
        map.put("score", dto.score() == null ? 3 : dto.score());
        map.put("stock", dto.stock() == null ? 0 : dto.stock());
        if (dto.sizes() != null) map.put("sizes", dto.sizes());
        if (dto.colors() != null) map.put("colors", dto.colors());
        if (dto.images() != null) map.put("images", dto.images());
        return map;
    }

    private static Map<String, Object> toMap(ProductUpdate dto) {
        var map = new java.util.HashMap<String, Object>();
        if (dto.name() != null) map.put("name", dto.name());
        if (dto.category() != null) map.put("category", dto.category());
        if (dto.price() != null) map.put("price", dto.price());
        if (dto.discountPrice() != null) map.put("discountPrice", dto.discountPrice());
        if (dto.buyingPrice() != null) map.put("buyingPrice", dto.buyingPrice());
        if (dto.image() != null) map.put("image", dto.image());
        if (dto.description() != null) map.put("description", dto.description());
        if (dto.score() != null) map.put("score", dto.score());
        if (dto.stock() != null) {
            map.put("stock", dto.stock());
            map.put("stockQuantity", dto.stock());
        }
        return map;
    }

    @GetMapping("/products")
    public Object products(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        // Paginated envelope when ?page is present; plain array otherwise (back-compat for storefront).
        if (page != null || size != null) return service.getProductsPaged(page, size);
        return service.getProducts();
    }

    @GetMapping("/products/low-stock")
    public List<Product> lowStock(@RequestParam(defaultValue = "5") int threshold) {
        return service.getLowStock(threshold);
    }

    @GetMapping("/products/{id}")
    public Product productById(@PathVariable String id) {
        // Single-row SELECT (was a full-table scan + in-memory filter).
        return service.getProductById(id);
    }

    @PostMapping("/products")
    public ResponseEntity<Product> createProduct(@Valid @RequestBody ProductCreate body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createProduct(toMap(body)));
    }

    // Legacy Map-based create kept for tolerance, delegates to same validation.
    @PostMapping(value = "/products", consumes = "application/json", headers = "X-Legacy=true")
    public ResponseEntity<Product> createProductLegacy(@RequestBody Map<String, Object> body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createProduct(body));
    }

    @PutMapping("/products/{id}")
    public Product updateProduct(@PathVariable String id, @RequestBody Map<String, Object> raw) {
        // Raw map (not DTO) so that `"discountPrice": null` can explicitly clear a discount,
        // while an omitted key leaves it unchanged. Service-level validation still applies.
        return service.updateProduct(id, raw == null ? Map.of() : raw);
    }

    @PatchMapping("/products/{id}/stock")
    public Product updateStock(@PathVariable String id, @Valid @RequestBody StockUpdate body) {
        return service.setStock(id, body.stock());
    }

    @DeleteMapping("/products/{id}")
    public Map<String, Boolean> deleteProduct(@PathVariable String id) {
        service.deleteProduct(id);
        return Map.of("ok", true);
    }

    @GetMapping("/orders")
    public Object orders(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        if (page != null || size != null) return service.getOrdersPaged(page, size);
        return service.getOrders();
    }

    @PostMapping("/orders")
    public ResponseEntity<Order> createOrder(@Valid @RequestBody OrderCreate body) {
        var map = new java.util.HashMap<String, Object>();
        map.put("username", body.username());
        map.put("contactNumber", body.contactNumber());
        map.put("emailAddress", body.emailAddress());
        map.put("address", body.address());
        map.put("productId", body.productId());
        if (body.quantity() != null) map.put("quantity", body.quantity());
        if (body.size() != null) map.put("size", body.size());
        if (body.color() != null) map.put("color", body.color());
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createOrder(map));
    }

    @PostMapping("/orders/batch")
    public ResponseEntity<java.util.List<Order>> createOrdersBatch(@Valid @RequestBody OrderBatchCreate body) {
        var map = new java.util.HashMap<String, Object>();
        map.put("username", body.username());
        map.put("contactNumber", body.contactNumber());
        map.put("emailAddress", body.emailAddress());
        map.put("address", body.address());
        var items = new java.util.ArrayList<Map<String, Object>>();
        if (body.items() != null) {
            for (OrderItem item : body.items()) {
                var m = new java.util.HashMap<String, Object>();
                m.put("productId", item.productId());
                if (item.quantity() != null) m.put("quantity", item.quantity());
                if (item.size() != null) m.put("size", item.size());
                if (item.color() != null) m.put("color", item.color());
                items.add(m);
            }
        }
        map.put("items", items);
        return ResponseEntity.status(HttpStatus.CREATED).body(service.createOrdersBatch(map));
    }

    @GetMapping("/email/status")
    public Map<String, Object> emailStatus() {
        return email.status();
    }

    @PatchMapping("/orders/{id}/status")
    public Order updateOrderStatus(@PathVariable String id, @Valid @RequestBody StatusUpdate body) {
        return service.updateOrderStatus(id, Map.of("status", body.status()));
    }

    @DeleteMapping("/orders/{id}")
    public Map<String, Boolean> deleteOrder(@PathVariable String id) {
        service.deleteOrder(id);
        return Map.of("ok", true);
    }

    @GetMapping("/users")
    public Object users(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        if (page != null || size != null) return service.getUsersPaged(page, size);
        return service.getUsers();
    }

    @PostMapping("/auth/login")
    public AuthResponse login(@RequestBody LoginRequest request) {
        return toAuthResponse(service.login(request), jwt);
    }

    @PostMapping("/auth/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest body) {
        var map = new java.util.HashMap<String, Object>();
        map.put("email", body.email());
        map.put("firstName", body.firstName());
        map.put("lastName", body.lastName());
        map.put("password", body.password());
        if (body.contactNumber() != null) map.put("contactNumber", body.contactNumber());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(toAuthResponse(service.register(map), jwt));
    }

    @PostMapping("/auth/login-password")
    public AuthResponse loginWithPassword(@Valid @RequestBody PasswordLoginRequest body) {
        var map = new java.util.HashMap<String, Object>();
        map.put("email", body.email());
        map.put("password", body.password());
        return toAuthResponse(service.loginWithPassword(map), jwt);
    }

    @PostMapping("/auth/forgot-password")
    public Map<String, Object> forgotPassword(@RequestBody Map<String, Object> body) {
        return service.forgotPassword(body == null ? Map.of() : body);
    }

    @PostMapping("/auth/reset-password")
    public AuthResponse resetPassword(@RequestBody Map<String, Object> body) {
        return toAuthResponse(service.resetPassword(body == null ? Map.of() : body), jwt);
    }

    @PostMapping("/auth/google")
    public AuthResponse googleLogin(@RequestBody Map<String, Object> body) {
        return toAuthResponse(service.googleLogin(body == null ? Map.of() : body), jwt);
    }

    /* ---------- Website contact form (public; auth-aware) ---------- */

    @PostMapping("/submit-form")
    public Map<String, Object> submitForm(@Valid @RequestBody ContactCreate body) {
        var result = contact.submit(body.name(), body.email(), body.message());
        return Map.of(
                "message", "Message received. The shop will reply to " + result.fromEmail() + ".",
                "emailed", result.emailed(),
                "detail", result.detail());
    }

    /* ---------- Token-table password reset (public, rate-limited) ---------- */

    @PostMapping("/forgot-password")
    public Map<String, String> forgotPasswordV2(@Valid @RequestBody ForgotPasswordV2Request body,
            jakarta.servlet.http.HttpServletRequest request) {
        return passwordResets.requestReset(body.email(), request.getRemoteAddr());
    }

    @PostMapping("/reset-password")
    public Map<String, String> resetPasswordV2(@Valid @RequestBody ResetPasswordV2Request body) {
        return passwordResets.reset(body.token(), body.newPassword());
    }

    /* ---------- Buyer account (self-service, any signed-in user) ---------- */

    @GetMapping("/users/me")
    public AppUser myProfile() {
        return service.me();
    }

    @PatchMapping("/users/me")
    public AppUser updateMyProfile(@RequestBody Map<String, Object> body) {
        return service.updateMe(body == null ? Map.of() : body);
    }

    @DeleteMapping("/users/me")
    public Map<String, Boolean> deleteMyAccount() {
        service.deleteMe();
        return Map.of("ok", true);
    }

    @PostMapping("/auth/change-password")
    public Map<String, String> changePassword(@RequestBody Map<String, Object> body) {
        return service.changePassword(body == null ? Map.of() : body);
    }

    /* ---------- Admin user management (seller-only) ---------- */

    @PatchMapping("/users/{id}/role")
    public AppUser setUserRole(@PathVariable int id, @Valid @RequestBody RoleUpdate body) {
        return service.setUserRole(id, body.role());
    }

    public record DisabledUpdate(boolean disabled) {
    }

    @PatchMapping("/users/{id}/disabled")
    public Map<String, Object> setUserDisabled(@PathVariable int id, @RequestBody DisabledUpdate body) {
        return service.setUserDisabled(id, body != null && body.disabled());
    }

    @DeleteMapping("/users/{id}")
    public Map<String, Boolean> deleteUserAccount(@PathVariable int id) {
        service.deleteUserAccount(id);
        return Map.of("ok", true);
    }

    @GetMapping("/admin/users")
    public java.util.List<java.util.Map<String, Object>> adminUsers() {
        return service.getUsersForAdmin();
    }

    /* ---------- Email approval codes (public) ---------- */

    public record VerifyCodeRequest(@NotBlank String email, @NotBlank String code) {
    }

    public record ResendCodeRequest(@NotBlank String email) {
    }

    @PostMapping("/auth/verify-code")
    public AuthResponse verifyCode(@Valid @RequestBody VerifyCodeRequest body) {
        var map = new java.util.HashMap<String, Object>();
        map.put("email", body.email());
        map.put("code", body.code());
        return toAuthResponse(service.verifyCode(map), jwt);
    }

    @PostMapping("/auth/resend-code")
    public Map<String, String> resendCode(@Valid @RequestBody ResendCodeRequest body,
            jakarta.servlet.http.HttpServletRequest request) {
        var map = new java.util.HashMap<String, Object>();
        map.put("email", body.email());
        return service.resendCode(map, request.getRemoteAddr());
    }
}
