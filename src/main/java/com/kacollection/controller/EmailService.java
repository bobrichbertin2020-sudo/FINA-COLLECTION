package com.kacollection.controller;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import jakarta.mail.internet.MimeMessage;

/**
 * Styled HTML order/customer emails (inline CSS, table layout for inbox
 * compatibility). Order emails are sent asynchronously so checkout never waits
 * on mail delivery. Three transports, first available wins:
 * 1. Gmail HTTPS API (GMAIL_CLIENT_ID/SECRET/REFRESH_TOKEN) — same Gmail
 *    account, port 443, works where SMTP ports are blocked (Render).
 * 2. SendGrid HTTPS API (SENDGRID_API_KEY) — automatic fallback.
 * 3. Gmail SMTP (MAIL_USERNAME + app password) — local dev default.
 * When none is configured, messages are logged only and orders still
 * succeed — never throws.
 */
@Service
public class EmailService {
    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final String SENDGRID_URL = "https://api.sendgrid.com/v3/mail/send";

    private static final String BRAND = "#b8860b";
    private static final String DARK = "#1a1a1a";

    private final JavaMailSender mailSender;
    private final org.springframework.web.client.RestTemplate apiHttp =
            new org.springframework.web.client.RestTemplate();

    @Value("${app.email.from:}")
    private String from;
    @Value("${app.admin.email:admin@finatreasures.com}")
    private String adminEmail;
    @Value("${spring.mail.username:}")
    private String mailUsername;
    @Value("${app.email.sendgrid-key:}")
    private String sendgridKey;
    @Value("${app.email.sender-name:FINA Treasures}")
    private String senderName;
    // Gmail API (OAuth2, port 443): one-time consent in Google Cloud, then the
    // refresh token lives in env. Access tokens refresh automatically.
    @Value("${app.email.gmail-client-id:}")
    private String gmailClientId;
    @Value("${app.email.gmail-client-secret:}")
    private String gmailClientSecret;
    @Value("${app.email.gmail-refresh-token:}")
    private String gmailRefreshToken;

    /** Lazily built Gmail client (thread-safe, tokens refresh themselves). */
    private volatile com.google.api.services.gmail.Gmail gmailClient;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = Objects.requireNonNull(mailSender, "mailSender must not be null.");
    }

    public record SendResult(boolean sent, String detail) {
    }

    /** One line in an order email (item name, size/color detail, qty, total). */
    public record OrderLine(String name, String detail, int quantity, String lineTotal) {
    }

    public boolean isConfigured() {
        return useGmailApi() || useApi() || (mailUsername != null && !mailUsername.isBlank()
                && from != null && !from.isBlank());
    }

    private boolean useApi() {
        return sendgridKey != null && !sendgridKey.isBlank()
                && from != null && !from.isBlank();
    }

    private boolean useGmailApi() {
        return gmailClientId != null && !gmailClientId.isBlank()
                && gmailClientSecret != null && !gmailClientSecret.isBlank()
                && gmailRefreshToken != null && !gmailRefreshToken.isBlank()
                && from != null && !from.isBlank();
    }

    public Map<String, Object> status() {
        return Map.of(
                "configured", isConfigured(),
                "via", useGmailApi() ? "gmail-api" : (useApi() ? "sendgrid-api" : "smtp"),
                "fromSet", from != null && !from.isBlank(),
                "adminSet", adminEmail != null && !adminEmail.isBlank());
    }

    /** Notify the shop admin about a new order (async, fire-and-forget). */
    @Async("mailExecutor")
    public CompletableFuture<SendResult> notifyAdminOrder(String subject, String customerName,
            String phone, String email, String delivery, List<OrderLine> lines, String total) {
        List<String> recipients = adminEmail == null ? List.of() : List.of(adminEmail);
        return notifyAdminOrder(recipients, subject, customerName, phone, email,
                delivery, lines, total);
    }

    /** Notify every shop recipient (all admins + ADMIN_EMAIL). */
    @Async("mailExecutor")
    public CompletableFuture<SendResult> notifyAdminOrder(@Nullable List<String> recipients, String subject,
            String customerName, String phone, String email, String delivery, @Nullable List<OrderLine> lines,
            String total) {
        String rows = orderRows(lines);
        String meta = metaRow("Customer", escape(customerName))
                + metaRow("Phone", escape(phone))
                + metaRow("Email", escape(email))
                + metaRow("Delivery", escape(delivery));
        String html = layout(subject, "New order received",
                meta + table("Item", "Qty", "Total", rows, escape(total) + " RWF"),
                "Status: Pending — update it in the admin portal.");
        return sendHtml(recipients, subject, html, null, "admin notification");
    }

    /** Confirm the order to the customer (async, fire-and-forget). */
    @Async("mailExecutor")
    public CompletableFuture<SendResult> confirmCustomerOrder(@Nullable String to, String subject,
            String customerName, @Nullable List<OrderLine> lines, String total, String delivery) {
        if (to == null || to.isBlank()) return CompletableFuture.completedFuture(
                new SendResult(false, "No customer email."));
        String rows = orderRows(lines);
        String html = layout(subject, "Thank you, " + escape(customerName) + "!",
                "<p style=\"margin:0 0 12px;\">Thank you for shopping with FINA Treasures. "
                        + "Here is your order summary:</p>"
                        + table("Item", "Qty", "Total", rows, escape(total) + " RWF")
                        + metaRow("Delivery", escape(delivery)),
                "We will contact you shortly to confirm delivery.");
        return sendHtml(to.trim(), subject, html, null, "customer confirmation");
    }

    /** Website contact-form submission to the shop, replyable to the submitter. */
    public SendResult contactSubmission(@Nullable String to, String subject, String name,
            @Nullable String replyTo, String message) {
        return contactSubmission(to == null ? List.of() : List.of(to), subject, name, replyTo, message);
    }

    /** Website contact-form submission to every shop recipient. */
    public SendResult contactSubmission(@Nullable List<String> recipients, String subject, String name,
            @Nullable String replyTo, String message) {
        if (recipients == null || recipients.isEmpty()) return new SendResult(false, "No shop email.");
        String html = layout(subject, "New website message",
                metaRow("Name", escape(name)) + metaRow("Email", escape(replyTo))
                        + "<div style=\"background:#f7f5f0;border-left:3px solid " + BRAND
                        + ";padding:12px 14px;margin-top:8px;\">" + escape(message)
                                .replace("\n", "<br/>") + "</div>",
                "Hit reply to answer " + escape(name) + " directly.");
        return sendHtml(recipients, subject, html,
                replyTo == null ? null : replyTo.trim(), "contact submission").join();
    }

    /** Account approval code for new signups (async, fire-and-forget). */
    @Async("mailExecutor")
    public CompletableFuture<SendResult> sendVerificationCode(@Nullable String to, String name,
            @Nullable String code) {
        if (code == null || code.isBlank()) return CompletableFuture.completedFuture(
                new SendResult(false, "Verification code is required."));
        String digits = code.chars()
                .mapToObj(c -> "<span style=\"display:inline-block;background:#f7f5f0;border:1px solid #e5e0d5;"
                        + "border-radius:8px;padding:10px 0;width:44px;margin:0 3px;font-size:24px;font-weight:bold;"
                        + "text-align:center;\">" + ((char) c) + "</span>")
                .reduce("", String::concat);
        String html = layout("Verify your email", "One more step, " + escape(name) + "!",
                "<p style=\"margin:0 0 12px;\">Enter this approval code in the app to activate your "
                        + "account (valid 15 minutes):</p>"
                        + "<div style=\"text-align:center;margin:16px 0;\">" + digits + "</div>",
                "If you did not create this account, just ignore this email.");
        return sendHtml(to, "Your FINA Treasures approval code: " + code, html, null, "verification code");
    }

    /** Password reset email with a styled button (async, fire-and-forget). */    @Async("mailExecutor")
    public CompletableFuture<SendResult> sendResetLink(String to, String name, String link) {
        String html = layout("Reset your password", "Reset your password",
                "<p style=\"margin:0 0 12px;\">Hello " + escape(name) + ", use the button below "
                        + "to choose a new password. It is valid for 30 minutes.</p>"
                        + "<a href=\"" + escape(link) + "\" style=\"display:inline-block;background:"
                        + BRAND + ";color:#fff;text-decoration:none;padding:12px 28px;border-radius:6px;"
                        + "font-weight:bold;\">Reset password</a>"
                        + "<p style=\"color:#888;font-size:12px;margin:14px 0 0;\">If the button does not "
                        + "work, paste this link in your browser:<br/>" + escape(link) + "</p>",
                "If you did not request this, just ignore this email.");
        return sendHtml(to, "Reset your FINA Treasures password", html, null, "password reset");
    }

    private CompletableFuture<SendResult> sendHtml(@Nullable String to, String subject, String html,
            @Nullable String replyTo, String kind) {
        return sendHtml(to == null ? java.util.List.of() : java.util.List.of(to),
                subject, html, replyTo, kind);
    }

    private CompletableFuture<SendResult> sendHtml(@Nullable List<String> recipients, String subject, String html,
            @Nullable String replyTo, String kind) {
        List<String> to = recipients == null ? java.util.List.of()
                : recipients.stream().filter(r -> r != null && !r.isBlank())
                        .map(String::trim).distinct().toList();
        if (to.isEmpty()) {
            log.info("[email:log] {} to=(none) subject={}", kind, subject);
            return CompletableFuture.completedFuture(new SendResult(false, "No recipients."));
        }
        if (useGmailApi()) return sendViaGmailApi(to, subject, html, replyTo, kind);
        if (useApi()) return sendViaSendgrid(to, subject, html, replyTo, kind);
        if (!smtpConfigured()) {
            log.info("[email:log] {} to={} subject={}", kind, to, subject);
            return CompletableFuture.completedFuture(
                    new SendResult(false, "Mail sender not configured; logged only."));
        }
        try {
            mailSender.send(buildMime(to, subject, html, replyTo));
            log.info("[email] {} sent to={} subject={}", kind, to, subject);
            return CompletableFuture.completedFuture(new SendResult(true, "Sent."));
        } catch (Exception ex) {
            log.warn("[email] {} to={} failed: {}", kind, to, ex.getMessage());
            return CompletableFuture.completedFuture(new SendResult(false, "Send failed: " + ex.getMessage()));
        }
    }

    private boolean smtpConfigured() {
        return mailUsername != null && !mailUsername.isBlank()
                && from != null && !from.isBlank();
    }

    /** Shared MIME message (plain-text + HTML) for SMTP and Gmail API. */
    private MimeMessage buildMime(List<String> to, String subject, String html, @Nullable String replyTo)
            throws Exception {
        MimeMessage mime = mailSender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
        helper.setFrom(from);
        helper.setTo(to.toArray(new String[0]));
        helper.setSubject(subject);
        helper.setText(plainText(html), html);
        if (replyTo != null && !replyTo.isBlank()) helper.setReplyTo(replyTo);
        return mime;
    }

    /** Gmail HTTPS API transport (port 443 — same account, no SMTP ports). */
    private CompletableFuture<SendResult> sendViaGmailApi(List<String> to, String subject, String html,
            @Nullable String replyTo, String kind) {
        try {
            var gmail = gmailClient();
            var out = new java.io.ByteArrayOutputStream();
            buildMime(to, subject, html, replyTo).writeTo(out);
            String raw = java.util.Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(out.toByteArray());
            var message = new com.google.api.services.gmail.model.Message();
            message.setRaw(raw);
            gmail.users().messages().send("me", message).execute();
            log.info("[email:gmail-api] {} sent to={} subject={}", kind, to, subject);
            return CompletableFuture.completedFuture(new SendResult(true, "Sent."));
        } catch (com.google.api.client.googleapis.json.GoogleJsonResponseException gex) {
            String detail = gex.getDetails() != null ? gex.getDetails().getMessage() : gex.getMessage();
            log.warn("[email:gmail-api] {} to={} failed: {} {}", kind, to, gex.getStatusCode(), detail);
            return CompletableFuture.completedFuture(
                    new SendResult(false, "Send failed: " + gex.getStatusCode()));
        } catch (Exception ex) {
            log.warn("[email:gmail-api] {} to={} failed: {}", kind, to, ex.getMessage());
            return CompletableFuture.completedFuture(new SendResult(false, "Send failed: " + ex.getMessage()));
        }
    }

    /** Lazily built Gmail client; the credential refreshes access tokens itself. */
    private synchronized com.google.api.services.gmail.Gmail gmailClient() throws Exception {
        if (gmailClient == null) {
            var transport = com.google.api.client.googleapis.javanet.GoogleNetHttpTransport
                    .newTrustedTransport();
            var jsonFactory = com.google.api.client.json.gson.GsonFactory.getDefaultInstance();
            var credential = new com.google.api.client.auth.oauth2.Credential.Builder(
                    com.google.api.client.auth.oauth2.BearerToken.authorizationHeaderAccessMethod())
                    .setTransport(transport)
                    .setJsonFactory(jsonFactory)
                    .setTokenServerEncodedUrl("https://oauth2.googleapis.com/token")
                    .setClientAuthentication(
                            new com.google.api.client.auth.oauth2.ClientParametersAuthentication(
                                    gmailClientId, gmailClientSecret))
                    .build();
            credential.setRefreshToken(gmailRefreshToken);
            gmailClient = new com.google.api.services.gmail.Gmail.Builder(transport, jsonFactory, credential)
                    .setApplicationName("FINA Treasures")
                    .build();
        }
        return gmailClient;
    }

    /** SendGrid HTTPS API transport (port 443 — no SMTP ports involved). */
    private CompletableFuture<SendResult> sendViaSendgrid(List<String> to, String subject, String html,
            @Nullable String replyTo, String kind) {
        try {
            var toList = to.stream()
                    .map(address -> Map.of("email", address)).toList();
            var payload = new java.util.LinkedHashMap<String, Object>();
            payload.put("personalizations", java.util.List.of(Map.of("to", toList)));
            payload.put("from", Map.of("name", senderName, "email", from));
            payload.put("subject", subject);
            payload.put("content", java.util.List.of(
                    Map.of("type", "text/plain", "value", plainText(html)),
                    Map.of("type", "text/html", "value", html)));
            if (replyTo != null && !replyTo.isBlank())
                payload.put("reply_to", Map.of("email", replyTo));
            var headers = new org.springframework.http.HttpHeaders();
            headers.setBearerAuth(sendgridKey);
            headers.setContentType(org.springframework.http.MediaType.APPLICATION_JSON);
            var entity = new org.springframework.http.HttpEntity<>(payload, headers);
            apiHttp.postForEntity(SENDGRID_URL, entity, String.class);
            log.info("[email:sendgrid] {} sent to={} subject={}", kind, to, subject);
            return CompletableFuture.completedFuture(new SendResult(true, "Sent."));
        } catch (org.springframework.web.client.HttpStatusCodeException httpEx) {
            // SendGrid returns JSON errors (bad key, unverified sender, daily quota).
            log.warn("[email:sendgrid] {} to={} failed: {} {}", kind, to,
                    httpEx.getStatusCode(), httpEx.getResponseBodyAsString());
            return CompletableFuture.completedFuture(new SendResult(false,
                    "Send failed: " + httpEx.getStatusCode()));
        } catch (Exception ex) {
            log.warn("[email:sendgrid] {} to={} failed: {}", kind, to, ex.getMessage());
            return CompletableFuture.completedFuture(new SendResult(false, "Send failed: " + ex.getMessage()));
        }
    }

    private static String layout(String title, String heading, String bodyHtml, String footer) {
        return "<!DOCTYPE html><html><body style=\"margin:0;padding:0;background:#f3f1ec;"
                + "font-family:Arial,Helvetica,sans-serif;color:" + DARK + ";\">"
                + "<div style=\"max-width:600px;margin:0 auto;padding:24px 12px;\">"
                + "<div style=\"background:" + DARK + ";color:#fff;text-align:center;padding:20px;"
                + "border-radius:8px 8px 0 0;\">"
                + "<div style=\"font-size:22px;font-weight:bold;letter-spacing:2px;\">FINA TREASURES</div>"
                + "<div style=\"color:" + BRAND + ";font-size:12px;letter-spacing:1px;\">" + title + "</div>"
                + "</div>"
                + "<div style=\"background:#fff;padding:24px;border-radius:0 0 8px 8px;\">"
                + "<h2 style=\"margin:0 0 16px;font-size:18px;\">" + heading + "</h2>"
                + bodyHtml
                + "<p style=\"color:#888;font-size:12px;margin:18px 0 0;border-top:1px solid #eee;"
                + "padding-top:12px;\">" + footer + "</p>"
                + "</div>"
                + "<p style=\"text-align:center;color:#aaa;font-size:11px;\">FINA Treasures · Kigali, Rwanda</p>"
                + "</div></body></html>";
    }

    private static String metaRow(String label, String value) {
        return "<p style=\"margin:4px 0;font-size:14px;\"><strong>" + label + ":</strong> " + value + "</p>";
    }

    private static String table(String h1, String h2, String h3, String rows, String total) {
        return "<table style=\"width:100%;border-collapse:collapse;margin:12px 0;font-size:14px;\">"
                + "<tr style=\"background:#f7f5f0;\"><th style=\"text-align:left;padding:8px;border:1px solid #e5e0d5;\">"
                + h1 + "</th><th style=\"padding:8px;border:1px solid #e5e0d5;\">" + h2
                + "</th><th style=\"text-align:right;padding:8px;border:1px solid #e5e0d5;\">" + h3 + "</th></tr>"
                + rows
                + "<tr><td colspan=\"2\" style=\"text-align:right;padding:8px;border:1px solid #e5e0d5;\">"
                + "<strong>Total</strong></td><td style=\"text-align:right;padding:8px;"
                + "border:1px solid #e5e0d5;\"><strong>" + total + "</strong></td></tr></table>";
    }

    private static String row(String item, String qty, String total) {
        return "<tr><td style=\"padding:8px;border:1px solid #e5e0d5;\">" + item + "</td>"
                + "<td style=\"text-align:center;padding:8px;border:1px solid #e5e0d5;\">" + qty + "</td>"
                + "<td style=\"text-align:right;padding:8px;border:1px solid #e5e0d5;\">" + total + "</td></tr>";
    }

    private static String escape(@Nullable String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    /** Plain-text fallback for spam filters: strip tags, unescape, tidy up. */
    private static String plainText(@Nullable String html) {
        if (html == null) return "";
        String text = html.replaceAll("(?s)<(script|style)[^>]*>.*?</\\1>", " ")
                .replaceAll("<br\\s*/?>", "\n")
                .replaceAll("</(p|div|tr|h1|h2|h3|li)>", "\n")
                .replaceAll("<[^>]+>", " ")
                .replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
                .replace("&quot;", "\"").replace("&nbsp;", " ");
        return text.replaceAll("[ \\t\\x0B\\f\\r]+", " ").replaceAll("\n{3,}", "\n\n").trim();
    }

    private static String orderRows(@Nullable List<OrderLine> lines) {
        if (lines == null) return "";
        return lines.stream()
                .filter(Objects::nonNull)
                .map(line -> {
                    String detail = escape(line.detail());
                    String detailHtml = detail.isBlank() ? ""
                            : "<div style=\"color:#888;font-size:12px;\">" + detail + "</div>";
                    return row(escape(line.name()) + detailHtml, "x" + line.quantity(),
                            escape(line.lineTotal()) + " RWF");
                })
                .reduce("", String::concat);
    }
}
