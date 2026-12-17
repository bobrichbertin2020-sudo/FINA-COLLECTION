package com.kacollection.service;

import java.util.regex.Pattern;

import com.kacollection.controller.EmailService;
import com.kacollection.model.AppUser;
import com.kacollection.repository.OrderRepository;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Website contact form. Authenticated buyers are identified from the JWT
 * security context (name/email not required from them); anonymous visitors
 * must supply name + email. The submission is emailed to the shop admin with
 * reply-to set to the submitter so the admin can answer directly.
 */
@Service
public class ContactService {
    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");

    private final OrderRepository users;
    private final EmailService mailer;
    private final String adminEmail;

    public ContactService(OrderRepository users, EmailService mailer,
            @Value("${app.admin.email:admin@finatreasures.com}") @Nullable String adminEmail) {
        this.users = users;
        this.mailer = mailer;
        this.adminEmail = adminEmail == null ? "" : adminEmail;
    }

    public record ContactResult(String fromName, String fromEmail, boolean emailed, String detail) {
    }

    public ContactResult submit(@Nullable String name, @Nullable String email, @Nullable String message) {
        String fromName = name == null ? "" : name.trim();
        String fromEmail = email == null ? "" : email.toLowerCase().trim();

        String contextEmail = currentUserEmail();
        if (contextEmail != null) {
            // Signed in: trust the JWT identity, ignore (or fill) form fields.
            fromEmail = contextEmail;
            String username = users.findUserByEmail(contextEmail).map(AppUser::username).orElse("");
            fromName = username.isBlank() ? fromName : username;
            if (fromName.isBlank()) fromName = contextEmail.split("@")[0];
        } else {
            if (fromName.length() < 2 || fromName.length() > 100)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "name is required (2-100 characters).");
            if (fromEmail.length() > 255 || !EMAIL_PATTERN.matcher(fromEmail).matches())
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "email is invalid.");
        }

        String body = message == null ? "" : message.trim();
        if (body.length() < 5 || body.length() > 2000)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "message must be 5-2000 characters.");

        EmailService.SendResult sent = mailer.contactSubmission(shopRecipients(),
                "Website message from " + fromName, fromName, fromEmail, body);
        return new ContactResult(fromName, fromEmail, sent.sent(), sent.detail());
    }

    /** ADMIN_EMAIL plus all active admin (seller) accounts. */
    private java.util.List<String> shopRecipients() {
        java.util.LinkedHashSet<String> all = new java.util.LinkedHashSet<>();
        if (adminEmail != null && !adminEmail.isBlank()) all.add(adminEmail.toLowerCase().trim());
        for (String seller : users.findEmailsByRole("seller")) {
            if (seller != null && !seller.isBlank()) all.add(seller.toLowerCase().trim());
        }
        return java.util.List.copyOf(all);
    }

    /** Email from the JWT principal ("email|uid"), or null when anonymous. */
    @Nullable
    private static String currentUserEmail() {
        try {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || !auth.isAuthenticated()) return null;
            String principal = String.valueOf(auth.getPrincipal());
            if ("anonymousUser".equals(principal)) return null;
            int sep = principal.lastIndexOf('|');
            if (sep <= 0) return null;
            String email = principal.substring(0, sep).toLowerCase().trim();
            return EMAIL_PATTERN.matcher(email).matches() ? email : null;
        } catch (Exception ex) {
            return null;
        }
    }
}
