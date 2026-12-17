package com.kacollection.repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;

import com.kacollection.model.AppUser;
import com.kacollection.model.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class OrderRepository {
    private static final String ORDER_SELECT = """
            SELECT o.*, u.username, u.contact_number, u.email_address
            FROM orders o JOIN users u ON u.id = o.user_id
            """;

    private final JdbcTemplate jdbc;

    public OrderRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<Order> findAll() {
        return jdbc.query(ORDER_SELECT + "ORDER BY o.created_at DESC", this::mapOrder);
    }

    public long count() {
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM orders", Long.class);
        return total == null ? 0 : total;
    }

    public List<Order> findPage(int limit, int offset) {
        return jdbc.query(ORDER_SELECT + "ORDER BY o.created_at DESC LIMIT ? OFFSET ?",
                this::mapOrder, limit, offset);
    }

    public long countUsers() {
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class);
        return total == null ? 0 : total;
    }

    public List<AppUser> findUsersPage(int limit, int offset) {
        return jdbc.query("SELECT * FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?",
                this::mapUser, limit, offset);
    }

    public Optional<Order> findById(String id) {
        return jdbc.query(ORDER_SELECT + "WHERE o.id = ?", this::mapOrder, id).stream().findFirst();
    }

    public Optional<AppUser> findUserByEmail(String email) {
        return jdbc.query("SELECT * FROM users WHERE email_address = ?", this::mapUser, email)
                .stream().findFirst();
    }

    public AppUser insertUser(AppUser user) {
        Integer id = jdbc.queryForObject("""
                INSERT INTO users (username, contact_number, email_address) VALUES (?, ?, ?) RETURNING id
                """, Integer.class, user.username(), user.contactNumber(), user.emailAddress());
        return new AppUser(id, user.username(), user.contactNumber(), user.emailAddress(), user.createdAt(),
                user.role() == null ? "buyer" : user.role());
    }

    public AppUser insertUserWithPassword(AppUser user, String passwordHash) {
        Integer id = jdbc.queryForObject("""
                INSERT INTO users (username, contact_number, email_address, password_hash, role)
                VALUES (?, ?, ?, ?, ?) RETURNING id
                """, Integer.class, user.username(), user.contactNumber(), user.emailAddress(), passwordHash,
                user.role() == null ? "buyer" : user.role());
        return findUserById(id).orElseThrow();
    }

    public Optional<AppUser> findUserById(int id) {
        return jdbc.query("SELECT * FROM users WHERE id = ?", this::mapUser, id).stream().findFirst();
    }

    public String findPasswordHashByEmail(String email) {
        List<String> hashes = jdbc.query("SELECT password_hash FROM users WHERE email_address = ?",
                (row, n) -> row.getString("password_hash"), email);
        return hashes.isEmpty() ? null : hashes.get(0);
    }

    public boolean setPasswordHash(String email, String passwordHash) {
        return jdbc.update("UPDATE users SET password_hash = ? WHERE email_address = ?", passwordHash, email) > 0;
    }

    public boolean updateRole(String email, String role) {
        return jdbc.update("UPDATE users SET role = ? WHERE email_address = ?", role, email) > 0;
    }

    public boolean updateRoleById(int id, String role) {
        return jdbc.update("UPDATE users SET role = ? WHERE id = ?", role, id) > 0;
    }

    public boolean updateProfile(int id, String username, String contactNumber) {
        return jdbc.update("UPDATE users SET username = ?, contact_number = ? WHERE id = ?",
                username, contactNumber, id) > 0;
    }

    public long countOrdersByUser(int userId) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM orders WHERE user_id = ?", Long.class, userId);
        return total == null ? 0 : total;
    }

    /** Pending (unfinished) orders for an account — these block termination. */
    public long countPendingOrdersByUser(int userId) {
        Long total = jdbc.queryForObject("SELECT COUNT(*) FROM orders WHERE user_id = ? AND status = 'Pending'",
                Long.class, userId);
        return total == null ? 0 : total;
    }

    /** Every admin (seller) email — all admins get shop/order emails. */
    public java.util.List<String> findEmailsByRole(String role) {
        return jdbc.query("SELECT email_address FROM users WHERE role = ? AND disabled = FALSE",
                (row, n) -> row.getString("email_address"), role);
    }

    /** Terminate-with-records: wipe personal data but keep the row so past
     * (Completed) orders stay in the records. Email is uniquified. */
    public boolean anonymizeUser(int id) {
        return jdbc.update("UPDATE users SET username = 'Removed User', contact_number = '-',"
                + " email_address = 'removed-' || ? || '@deleted.local', password_hash = NULL,"
                + " disabled = TRUE, email_verified = TRUE,"
                + " verify_code_hash = NULL, verify_expires_at = NULL WHERE id = ?",
                String.valueOf(id), id) > 0;
    }

    public boolean deleteUser(int id) {
        return jdbc.update("DELETE FROM users WHERE id = ?", id) > 0;
    }

    /* ---------- Moderation + email verification (migration v10) ---------- */

    public boolean setDisabled(int id, boolean disabled) {
        return jdbc.update("UPDATE users SET disabled = ? WHERE id = ?", disabled, id) > 0;
    }

    public java.util.Optional<com.kacollection.model.AccountFlags> findFlagsByEmail(String email) {
        return jdbc.query("SELECT id, disabled, email_verified, verify_code_hash, verify_expires_at"
                + " FROM users WHERE email_address = ?",
                (row, n) -> {
                    java.sql.Timestamp expires = row.getTimestamp("verify_expires_at");
                    return new com.kacollection.model.AccountFlags(row.getInt("id"),
                            Boolean.TRUE.equals(row.getObject("disabled", Boolean.class)),
                            Boolean.TRUE.equals(row.getObject("email_verified", Boolean.class)),
                            row.getString("verify_code_hash"),
                            expires == null ? null : expires.toLocalDateTime());
                }, email).stream().findFirst();
    }

    public boolean markUnverified(String email, String codeHash, java.time.LocalDateTime expiresAt) {
        return jdbc.update("UPDATE users SET email_verified = FALSE, verify_code_hash = ?,"
                + " verify_expires_at = ? WHERE email_address = ?",
                codeHash, java.sql.Timestamp.valueOf(expiresAt), email) > 0;
    }

    public boolean verifyEmail(String email) {
        return jdbc.update("UPDATE users SET email_verified = TRUE, verify_code_hash = NULL,"
                + " verify_expires_at = NULL WHERE email_address = ?", email) > 0;
    }

    public java.util.List<java.util.Map<String, Object>> findAllForAdmin() {
        return jdbc.query("SELECT id, username, contact_number, email_address, role, disabled,"
                + " email_verified, created_at FROM users ORDER BY created_at DESC",
                (row, n) -> {
                    java.util.Map<String, Object> m = new java.util.LinkedHashMap<>();
                    m.put("id", row.getInt("id"));
                    m.put("username", row.getString("username"));
                    m.put("contactNumber", row.getString("contact_number"));
                    m.put("emailAddress", row.getString("email_address"));
                    m.put("role", row.getString("role"));
                    m.put("disabled", Boolean.TRUE.equals(row.getObject("disabled", Boolean.class)));
                    m.put("emailVerified",
                            Boolean.TRUE.equals(row.getObject("email_verified", Boolean.class)));
                    java.sql.Timestamp created = row.getTimestamp("created_at");
                    m.put("createdAt", created == null ? null : created.toLocalDateTime().toString());
                    return m;
                });
    }

    public boolean setPasswordHashAndRole(String email, String passwordHash, String role) {
        return jdbc.update("UPDATE users SET password_hash = ?, role = ? WHERE email_address = ?",
                passwordHash, role, email) > 0;
    }

    public void insertOrder(Order order) {
        // category is VARCHAR (admin-defined); status stays an enum.
        jdbc.update("""
                INSERT INTO orders (id, user_id, product_id, product_name, category, address, amount_paid, cost_price, cost_basis_known, status, quantity, size, color, unit_price)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::order_status, ?, ?, ?, ?)
                """, order.id(), order.userId(), order.productId(), order.productName(), order.category(),
                order.address(), order.amountPaid(), order.costPrice(), order.costBasisKnown(), order.status(),
                order.quantity(), order.size(), order.color(), order.unitPrice());
    }

    public boolean updateStatus(String id, String status) {
        return jdbc.update("UPDATE orders SET status = ?::order_status WHERE id = ?", status, id) > 0;
    }

    /** Delete a finished order (Completed/Terminated only — enforced in service). */
    public boolean deleteOrder(String id) {
        return jdbc.update("DELETE FROM orders WHERE id = ?", id) > 0;
    }

    public List<AppUser> findAllUsers() {
        return jdbc.query("SELECT * FROM users ORDER BY created_at DESC", this::mapUser);
    }

    private Order mapOrder(java.sql.ResultSet row, int rowNumber) throws java.sql.SQLException {
        Date date = row.getDate("date");
        int quantity = 1;
        try {
            quantity = row.getInt("quantity");
            if (row.wasNull() || quantity < 1) quantity = 1;
        } catch (java.sql.SQLException missing) {
            quantity = 1; // column missing before migration v5
        }
        String size = null;
        try {
            size = row.getString("size");
        } catch (java.sql.SQLException missing) {
            size = null;
        }
        String color = null;
        try {
            color = row.getString("color");
        } catch (java.sql.SQLException missing) {
            color = null;
        }
        java.math.BigDecimal unitPrice = null;
        try {
            unitPrice = row.getBigDecimal("unit_price");
        } catch (java.sql.SQLException missing) {
            unitPrice = null;
        }
        if (unitPrice == null) unitPrice = row.getBigDecimal("amount_paid");
        return new Order(row.getString("id"), row.getInt("user_id"), row.getString("product_id"),
                row.getString("product_name"), row.getString("category"), row.getString("address"),
                row.getBigDecimal("amount_paid"), row.getBigDecimal("cost_price"),
                row.getBoolean("cost_basis_known"), row.getString("status"),
                date == null ? null : date.toLocalDate(), row.getString("username"),
                row.getString("contact_number"), row.getString("email_address"),
                quantity, size, color, unitPrice);
    }

    private AppUser mapUser(java.sql.ResultSet row, int rowNumber) throws java.sql.SQLException {
        Timestamp created = row.getTimestamp("created_at");
        String role = "buyer";
        try {
            String raw = row.getString("role");
            if (raw != null && !raw.isBlank()) role = raw;
        } catch (java.sql.SQLException missing) {
            role = "buyer";
        }
        return new AppUser(row.getInt("id"), row.getString("username"), row.getString("contact_number"),
                row.getString("email_address"), created == null ? null : created.toLocalDateTime(), role);
    }
}
