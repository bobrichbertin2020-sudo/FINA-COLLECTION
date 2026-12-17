package com.kacollection.controller;

import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Map;

import javax.crypto.SecretKey;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Minimal HS256 JWT issuer/validator. Secret comes from JWT_SECRET env
 * (app.jwt.secret). Tokens carry sub=email, uid, role; 24h expiry by default.
 */
@Service
public class JwtService {

    private final SecretKey key;
    private final long expiryMs;

    public JwtService(
            @Value("${app.jwt.secret:dev-only-change-me-to-a-32-plus-byte-secret-please}") String secret,
            @Value("${app.jwt.expiry-hours:24}") long expiryHours) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        // HS256 needs >= 256 bits; pad short dev secrets (prod must set JWT_SECRET).
        if (bytes.length < 32) {
            byte[] padded = new byte[32];
            System.arraycopy(bytes, 0, padded, 0, bytes.length);
            bytes = padded;
        }
        this.key = Keys.hmacShaKeyFor(bytes);
        this.expiryMs = expiryHours * 3_600_000L;
    }

    public String generateToken(int userId, String email, String role) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .subject(email)
                .claims(Map.of("uid", userId, "role", role == null ? "buyer" : role))
                .issuedAt(new Date(now))
                .expiration(new Date(now + expiryMs))
                .signWith(key)
                .compact();
    }

    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build()
                .parseSignedClaims(token).getPayload();
    }

    public boolean isValid(String token) {
        try {
            Claims claims = parse(token);
            return claims.getExpiration() == null || claims.getExpiration().after(new Date());
        } catch (Exception ex) {
            return false;
        }
    }

    /** Short-lived password-reset token (purpose=reset, 1h expiry). */
    public String generateResetToken(String email) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .subject(email.toLowerCase().trim())
                .claims(Map.of("purpose", "reset"))
                .issuedAt(new Date(now))
                .expiration(new Date(now + 3_600_000L))
                .signWith(key)
                .compact();
    }

    /** Returns the email if the token is a valid reset token, else null. */
    public String validateResetToken(String token) {
        try {
            Claims claims = parse(token);
            if (!"reset".equals(String.valueOf(claims.getOrDefault("purpose", "")))) return null;
            if (claims.getExpiration() != null && claims.getExpiration().before(new Date())) return null;
            return claims.getSubject();
        } catch (Exception ex) {
            return null;
        }
    }
}
