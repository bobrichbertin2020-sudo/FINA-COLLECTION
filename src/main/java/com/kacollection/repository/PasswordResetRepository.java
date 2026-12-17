package com.kacollection.repository;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Optional;

import com.kacollection.model.PasswordResetToken;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** JdbcTemplate access for single-use password reset tokens (see migration v9). */
@Repository
public class PasswordResetRepository {
    private final JdbcTemplate jdbc;

    public PasswordResetRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insert(String tokenHash, int userId, LocalDateTime expiresAt) {
        jdbc.update("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                tokenHash, userId, Timestamp.valueOf(expiresAt));
    }

    /** A token is valid only if unused and not expired. */
    public Optional<PasswordResetToken> findValid(String tokenHash, LocalDateTime now) {
        return jdbc.query("""
                SELECT t.token_hash, t.user_id, t.expires_at, t.used_at, t.created_at, u.email_address
                FROM password_reset_tokens t JOIN users u ON u.id = t.user_id
                WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > ?
                """,
                (row, n) -> new PasswordResetToken(
                        row.getString("token_hash"),
                        row.getInt("user_id"),
                        row.getTimestamp("expires_at").toLocalDateTime(),
                        row.getTimestamp("used_at") == null ? null
                                : row.getTimestamp("used_at").toLocalDateTime(),
                        row.getTimestamp("created_at").toLocalDateTime(),
                        row.getString("email_address")),
                tokenHash, Timestamp.valueOf(now)).stream().findFirst();
    }

    public boolean markUsed(String tokenHash, LocalDateTime now) {
        return jdbc.update(
                "UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL",
                Timestamp.valueOf(now), tokenHash) > 0;
    }

    /** Housekeeping: drop expired or already-used tokens. */
    public int deleteExpired(LocalDateTime now) {
        return jdbc.update(
                "DELETE FROM password_reset_tokens WHERE expires_at <= ? OR used_at IS NOT NULL",
                Timestamp.valueOf(now));
    }
}
