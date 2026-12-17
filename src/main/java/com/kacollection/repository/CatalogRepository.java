package com.kacollection.repository;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;

import com.kacollection.model.Product;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CatalogRepository {
    private final JdbcTemplate jdbc;

    public CatalogRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Product> findAll() {
        // Use only the guaranteed primary key for compatibility with databases that
        // predate the created_at migration.
        return jdbc.query("SELECT * FROM products ORDER BY id ASC", this::mapProduct);
    }

    public long count() {
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM products", Long.class);
        return total == null ? 0 : total;
    }

    public List<Product> findPage(int limit, int offset) {
        return jdbc.query(
                "SELECT * FROM products ORDER BY id ASC LIMIT ? OFFSET ?",
                this::mapProduct, limit, offset);
    }

    public Optional<Product> findById(String id) {
        return jdbc.query("SELECT * FROM products WHERE id = ?", this::mapProduct, id)
                .stream().findFirst();
    }

    public Product insert(@Nullable Product product) {
        if (product == null) throw new IllegalArgumentException("product must not be null.");
        jdbc.update("""
                INSERT INTO products (id, name, category, price, discount_price, buying_price, image, images, description, score, stock_quantity, sizes, colors)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, product.id(), product.name(), product.category(), product.price(), product.discountPrice(),
                product.buyingPrice() == null ? BigDecimal.ZERO : product.buyingPrice(),
                product.image(), toImagesJson(product.images()), product.description(), product.score(),
                product.stock() == null ? 0 : product.stock(), joinSizes(product.sizes()),
                joinColors(product.colors()));
        return findById(product.id()).orElseThrow();
    }

    public boolean update(String id, String name, String category, BigDecimal price,
            BigDecimal discountPrice, boolean clearDiscount, BigDecimal buyingPrice, String image,
            String imagesJson, boolean imagesTouched,
            String description, Integer score, Integer stock, java.util.List<String> sizes,
            boolean sizesTouched, java.util.List<String> colors, boolean colorsTouched) {
        // NOTE: category is plain VARCHAR now (admin-defined), so no ::product_category cast.
        // COALESCE(?, ...) with a null keeps the old value; clearDiscount forces discount to NULL.
        // sizesTouched/colorsTouched/imagesTouched with null/empty clears the options.
        return jdbc.update("""
                UPDATE products SET name = COALESCE(?, name), category = COALESCE(?, category),
                price = COALESCE(?, price),
                discount_price = CASE WHEN ? THEN NULL ELSE COALESCE(?, discount_price) END,
                buying_price = COALESCE(?, buying_price),
                image = COALESCE(?, image), images = CASE WHEN ? THEN ? ELSE images END,
                description = COALESCE(?, description),
                score = COALESCE(?, score), stock_quantity = COALESCE(?, stock_quantity),
                sizes = CASE WHEN ? THEN ? ELSE sizes END,
                colors = CASE WHEN ? THEN ? ELSE colors END WHERE id = ?
                """, name, category, price, clearDiscount, discountPrice, buyingPrice, image,
                imagesTouched, imagesTouched ? imagesJson : null, description,
                score, stock, sizesTouched, sizesTouched ? joinSizes(sizes) : null,
                colorsTouched, colorsTouched ? joinColors(colors) : null, id) > 0;
    }

    /** Sizes stored as comma-separated TEXT (null/empty = no specific sizes). */
    @Nullable
    static String joinSizes(@Nullable List<String> sizes) {
        if (sizes == null) return null;
        String joined = sizes.stream().filter(s -> s != null).map(String::trim)
                .filter(s -> !s.isEmpty()).collect(java.util.stream.Collectors.joining(","));
        return joined.isEmpty() ? null : joined;
    }

    static java.util.List<String> splitSizes(@Nullable String raw) {
        if (raw == null || raw.isBlank()) return java.util.List.of();
        return java.util.Arrays.stream(raw.split(",")).map(String::trim)
                .filter(s -> !s.isEmpty()).toList();
    }

    /** Colors stored as comma-separated TEXT (null/empty = no specific colors). */
    @Nullable
    static String joinColors(@Nullable List<String> colors) {
        if (colors == null) return null;
        String joined = colors.stream().filter(s -> s != null).map(String::trim)
                .filter(s -> !s.isEmpty()).collect(java.util.stream.Collectors.joining(","));
        return joined.isEmpty() ? null : joined;
    }

    static java.util.List<String> splitColors(@Nullable String raw) {
        if (raw == null || raw.isBlank()) return java.util.List.of();
        return java.util.Arrays.stream(raw.split(",")).map(String::trim)
                .filter(s -> !s.isEmpty()).toList();
    }

    /** Gallery stored as a JSON array TEXT (data URLs contain commas, so no CSV). */
    private static final com.fasterxml.jackson.databind.ObjectMapper JSON =
            new com.fasterxml.jackson.databind.ObjectMapper();

    @Nullable
    public static String toImagesJson(@Nullable List<String> images) {
        if (images == null) return null;
        var cleaned = images.stream().filter(s -> s != null).map(String::trim)
                .filter(s -> !s.isEmpty()).toList();
        if (cleaned.isEmpty()) return null;
        try {
            return JSON.writeValueAsString(cleaned);
        } catch (Exception ex) {
            throw new IllegalArgumentException("images could not be encoded.");
        }
    }

    static java.util.List<String> fromImagesJson(@Nullable String raw) {
        if (raw == null || raw.isBlank()) return java.util.List.of();
        try {
            var parsed = JSON.readValue(raw,
                    new com.fasterxml.jackson.core.type.TypeReference<java.util.List<String>>() {
                    });
            if (parsed == null) return java.util.List.of();
            return parsed.stream().filter(s -> s != null).map(String::trim)
                    .filter(s -> !s.isEmpty()).toList();
        } catch (Exception ex) {
            return java.util.List.of(); // corrupt value -> no gallery, cover still shows
        }
    }

    /** Atomically set stock (used by stock-management panel). */
    public boolean setStock(String id, int stock) {
        return jdbc.update("UPDATE products SET stock_quantity = ? WHERE id = ?", stock, id) > 0;
    }

    /** Atomically decrement stock by qty only if enough is in stock. Returns true if decremented. */
    public boolean decrementStock(String id, int quantity) {
        return jdbc.update(
                "UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?",
                quantity, id, quantity) > 0;
    }

    public boolean delete(String id) {
        return jdbc.update("DELETE FROM products WHERE id = ?", id) > 0;
    }

    public java.util.List<Product> findLowStock(int threshold) {
        return jdbc.query("SELECT * FROM products WHERE stock_quantity <= ? ORDER BY stock_quantity ASC",
                this::mapProduct, threshold);
    }

    private Product mapProduct(java.sql.ResultSet row, int rowNumber) throws java.sql.SQLException {
        int stock;
        try {
            stock = row.getInt("stock_quantity");
            if (row.wasNull()) stock = 0;
        } catch (java.sql.SQLException missing) {
            stock = 0; // column missing before migration -> treat as 0
        }
        java.math.BigDecimal discount = null;
        try {
            discount = row.getBigDecimal("discount_price");
        } catch (java.sql.SQLException missing) {
            discount = null; // column missing before migration v4 -> no discount
        }
        java.math.BigDecimal buying = null;
        try {
            buying = row.getBigDecimal("buying_price");
        } catch (java.sql.SQLException missing) {
            buying = BigDecimal.ZERO; // column missing before migration v7
        }
        if (buying == null) buying = BigDecimal.ZERO;
        java.util.List<String> sizes;
        try {
            sizes = splitSizes(row.getString("sizes"));
        } catch (java.sql.SQLException missing) {
            sizes = java.util.List.of(); // column missing before migration v5 -> no sizes
        }
        java.util.List<String> colors;
        try {
            colors = splitColors(row.getString("colors"));
        } catch (java.sql.SQLException missing) {
            colors = java.util.List.of(); // column missing before migration v6 -> no colors
        }
        java.util.List<String> images;
        try {
            images = fromImagesJson(row.getString("images"));
        } catch (java.sql.SQLException missing) {
            images = java.util.List.of(); // column missing before migration v11 -> cover only
        }
        Timestamp created = null;
        try {
            created = row.getTimestamp("created_at");
        } catch (java.sql.SQLException missing) {
            created = null;
        }
        Integer score = null;
        try {
            score = row.getObject("score", Integer.class);
        } catch (java.sql.SQLException missing) {
            score = null;
        }
        return new Product(row.getString("id"), row.getString("name"), row.getString("category"),
                row.getBigDecimal("price"), discount, buying, row.getString("image"), images,
                row.getString("description"), score, stock, sizes,
                colors, created == null ? null : created.toLocalDateTime());
    }
}
