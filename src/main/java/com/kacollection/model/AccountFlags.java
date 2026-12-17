package com.kacollection.model;

import java.time.LocalDateTime;

/** Login/verification flags for an account (moderation + approval flow). */
public record AccountFlags(
        int userId,
        boolean disabled,
        boolean emailVerified,
        String verifyCodeHash,
        LocalDateTime verifyExpiresAt) {
}
