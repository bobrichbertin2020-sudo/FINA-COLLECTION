package com.kacollection.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.Base64;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

import com.kacollection.controller.EmailService;
import com.kacollection.repository.OrderRepository;
import com.kacollection.repository.PasswordResetRepository;
import org.mindrot.jbcrypt.BCrypt;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Token-table password reset flow (30-minute, single-use tokens).
 * <ul>
 * <li>Forgot endpoint always returns the same generic message (no email
 * enumeration), rate-limited per email and per IP.</li>
 * <li>Only the token SHA-256 hash is stored; the raw token is emailed once.</li>
 * <li>Reset validates (exists, unused, unexpired, linked user), BCrypt-hashes
 * the new password and invalidates the token.</li>
 * </ul>
 */
@Service
public class PasswordResetService {
    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final String GENERIC_MESSAGE =
            "If an account exists for this email, a reset link was sent.";
    private static final int EXPIRY_MINUTES = 30;
    private static final int MAX_PER_HOUR_PER_EMAIL = 5;
    private static final int MAX_PER_HOUR_PER_IP = 20;

    private final OrderRepository users;
    private final PasswordResetRepository tokens;
    private final EmailService mailer;
    private final String publicUrl;
    private final SecureRandom random = new SecureRandom();
    private final ConcurrentHashMap<String, Deque<LocalDateTime>> hits = new ConcurrentHashMap<>();

    public PasswordResetService(OrderRepository users, PasswordResetRepository tokens,
            EmailService mailer,
            @Value("${app.public-url:http://localhost:5173}") String publicUrl) {
        this.users = users;
        this.tokens = tokens;
        this.mailer = mailer;
        this.publicUrl = publicUrl.endsWith("/") ? publicUrl.substring(0, publicUrl.length() - 1) : publicUrl;
    }

    /** Always generic: callers cannot tell whether the email exists. */
    public Map<String, String> requestReset(String email, String ip) {
        String normalized = email == null ? "" : email.toLowerCase().trim();
        if (!throttle("email:" + normalized) || !throttle("ip:" + (ip == null ? "unknown" : ip)))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many requests. Please try again later.");
        if (normalized.length() > 255 || !EMAIL_PATTERN.matcher(normalized).matches())
            return Map.of("message", GENERIC_MESSAGE);

        var user = users.findUserByEmail(normalized);
        if (user.isEmpty()) return Map.of("message", GENERIC_MESSAGE);

        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.insert(sha256(token), user.get().id(), LocalDateTime.now().plusMinutes(EXPIRY_MINUTES));
        tokens.deleteExpired(LocalDateTime.now());

        String link = publicUrl + "/?resetToken=" + token;
        try {
            mailer.sendResetLink(normalized, user.get().username(), link);
        } catch (Exception ex) {
            log.warn("Reset email failed for user {}: {}", user.get().id(), ex.getMessage());
        }
        return Map.of("message", GENERIC_MESSAGE);
    }

    @Transactional
    public Map<String, String> reset(String token, String newPassword) {
        if (token == null || token.isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "token is required.");
        if (newPassword == null || newPassword.length() < 8 || newPassword.length() > 128)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "password must be 8-128 characters.");
        var row = tokens.findValid(sha256(token.trim()), LocalDateTime.now())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Reset link is invalid or expired."));
        users.setPasswordHash(row.emailAddress(), BCrypt.hashpw(newPassword, BCrypt.gensalt(12)));
        tokens.markUsed(row.tokenHash(), LocalDateTime.now());
        log.info("[auth] password reset completed for user {}", row.userId());
        return Map.of("message", "Password updated. You can now sign in.");
    }

    /** Sliding-window limiter (1 hour). Returns false when over the limit. */
    private boolean throttle(String key) {
        LocalDateTime now = LocalDateTime.now();
        Deque<LocalDateTime> dq = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (dq) {
            while (!dq.isEmpty() && dq.peekFirst().isBefore(now.minusHours(1))) dq.pollFirst();
            int max = key.startsWith("ip:") ? MAX_PER_HOUR_PER_IP : MAX_PER_HOUR_PER_EMAIL;
            if (dq.size() >= max) return false;
            dq.addLast(now);
            return true;
        }
    }

    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
