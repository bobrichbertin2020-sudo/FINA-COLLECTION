package com.kacollection.model;

import java.time.LocalDateTime;

/** One-shot password reset token. Only the SHA-256 hash is stored server-side. */
public record PasswordResetToken(
        String tokenHash,
        int userId,
        LocalDateTime expiresAt,
        LocalDateTime usedAt,
        LocalDateTime createdAt,
        String emailAddress) {
}
