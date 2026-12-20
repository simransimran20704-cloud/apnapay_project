package com.payease.auth_service.mail;

import jakarta.annotation.PostConstruct;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Email OTP delivery service supporting:
 * - Resend HTTPS API (MAIL_PROVIDER=resend, recommended for cloud hosts that block outbound SMTP port 587)
 * - Spring Boot JavaMailSender + SMTP (MAIL_PROVIDER=smtp)
 * - Local development mock logger (MAIL_PROVIDER=mock; strictly blocked when APP_ENV=production/prod)
 * All credentials come strictly from environment variables (RESEND_API_KEY / MAIL_PASSWORD / MAIL_FROM).
 */
@Service
public class EmailOtpService {

    private static final Logger log = LoggerFactory.getLogger(EmailOtpService.class);
    private static final String DEFAULT_RESEND_API_URL = "https://api.resend.com/emails";
    private static final Duration RESEND_CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration RESEND_REQUEST_TIMEOUT = Duration.ofSeconds(10);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(RESEND_CONNECT_TIMEOUT)
            .build();

    @Value("${app.environment:local}")
    private String appEnvironment;

    @Value("${mail.provider:mock}")
    private String mailProvider;

    @Value("${resend.api.key:}")
    private String resendApiKey;

    @Value("${resend.api.url:" + DEFAULT_RESEND_API_URL + "}")
    private String resendApiUrl;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${spring.mail.password:}")
    private String mailPassword;

    @Value("${mail.from:}")
    private String mailFrom;

    public EmailOtpService(ObjectProvider<JavaMailSender> mailSenderProvider) {
        this.mailSenderProvider = mailSenderProvider;
    }

    @PostConstruct
    void initSmtpConfig() {
        resendApiKey = cleanQuoted(resendApiKey);
        resendApiUrl = cleanQuoted(resendApiUrl);
        mailHost = cleanQuoted(mailHost);
        mailUsername = cleanQuoted(mailUsername);
        mailFrom = cleanQuoted(mailFrom);
        mailPassword = cleanAppPassword(mailPassword, mailHost);

        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (sender instanceof JavaMailSenderImpl impl) {
            if (!isBlank(mailUsername)) {
                impl.setUsername(mailUsername);
            }
            if (!isBlank(mailPassword)) {
                impl.setPassword(mailPassword);
            }
        }

        String mode = getProviderMode();
        if ("RESEND".equals(mode)) {
            log.info("EmailOtpService initialized | mode=RESEND | from={} | resendApiKeyConfigured={}",
                    isBlank(mailFrom) ? "<unset>" : mailFrom,
                    !isBlank(resendApiKey));
        } else {
            int pwdLen = mailPassword == null ? 0 : mailPassword.length();
            log.info("EmailOtpService initialized | mode={} | host={} | username={} | passwordLength={}",
                    mode,
                    isBlank(mailHost) ? "<unset>" : mailHost,
                    isBlank(mailUsername) ? "<unset>" : mailUsername,
                    pwdLen);
        }
    }

    private static String cleanQuoted(String value) {
        if (value == null) return "";
        String trimmed = value.trim();
        if ((trimmed.startsWith("\"") && trimmed.endsWith("\""))
                || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
            if (trimmed.length() >= 2) {
                trimmed = trimmed.substring(1, trimmed.length() - 1).trim();
            }
        }
        return trimmed;
    }

    private static String cleanAppPassword(String value, String host) {
        String cleaned = cleanQuoted(value);
        if (host != null && host.toLowerCase().contains("gmail")) {
            cleaned = cleaned.replaceAll("\\s+", "");
        }
        return cleaned;
    }

    public boolean isResendConfigured() {
        return !isBlank(cleanQuoted(resendApiKey)) && !isBlank(cleanQuoted(mailFrom));
    }

    public boolean isSmtpConfigured() {
        return !isBlank(mailHost)
                && !isBlank(mailUsername)
                && !isBlank(mailPassword)
                && mailSenderProvider.getIfAvailable() != null;
    }

    private boolean isProductionEnvironment() {
        return "production".equalsIgnoreCase(appEnvironment) || "prod".equalsIgnoreCase(appEnvironment);
    }

    public String getProviderMode() {
        String provider = mailProvider == null ? "" : mailProvider.trim().toLowerCase();
        if ("mock".equals(provider) && !isProductionEnvironment()) {
            return "MOCK_DEV";
        }
        if ("resend".equals(provider)) {
            return "RESEND";
        }
        if ("smtp".equals(provider)) {
            return "SMTP";
        }
        if (isResendConfigured()) {
            return "RESEND";
        }
        if (isSmtpConfigured() || isProductionEnvironment()) {
            return "SMTP";
        }
        return "MOCK_DEV";
    }

    public void sendOtpEmail(String recipientEmail, String recipientName, String otp, int expiryMinutes) {
        String provider = mailProvider == null ? "" : mailProvider.trim().toLowerCase();
        boolean isProd = isProductionEnvironment();
        boolean explicitMock = "mock".equals(provider);

        if (explicitMock) {
            if (isProd) {
                throw new EmailDeliveryException(
                    "MAIL_PROVIDER=mock is disabled in production. Set MAIL_PROVIDER=resend (with RESEND_API_KEY and MAIL_FROM) or MAIL_PROVIDER=smtp.",
                    true
                );
            }
            // Local development mock logger ONLY (never returned in API JSON or sent to frontend)
            log.info("[MOCK EMAIL - LOCAL DEV ONLY] To: {} | Subject: Your ApnyPay Verification OTP | OTP: {} | Expires in {} minute(s)",
                    recipientEmail, otp, expiryMinutes);
            return;
        }

        if ("resend".equals(provider)) {
            sendViaResend(recipientEmail, recipientName, otp, expiryMinutes, isProd);
            return;
        }

        if ("smtp".equals(provider)) {
            sendViaSmtp(recipientEmail, recipientName, otp, expiryMinutes);
            return;
        }

        if (isResendConfigured()) {
            sendViaResend(recipientEmail, recipientName, otp, expiryMinutes, isProd);
            return;
        }

        if (isSmtpConfigured() || isProd) {
            sendViaSmtp(recipientEmail, recipientName, otp, expiryMinutes);
            return;
        }

        // Local development mock logger ONLY (never returned in API JSON or sent to frontend)
        log.info("[MOCK EMAIL - LOCAL DEV ONLY] To: {} | Subject: Your ApnyPay Verification OTP | OTP: {} | Expires in {} minute(s)",
                recipientEmail, otp, expiryMinutes);
    }

    private void sendViaResend(String recipientEmail, String recipientName, String otp, int expiryMinutes, boolean isProd) {
        String apiKey = cleanQuoted(resendApiKey);
        String fromAddress = cleanQuoted(mailFrom);
        String rawApiUrl = cleanQuoted(resendApiUrl);
        String endpoint = isBlank(rawApiUrl) ? DEFAULT_RESEND_API_URL : rawApiUrl;

        if (isBlank(apiKey)) {
            throw new EmailDeliveryException(
                "RESEND_API_KEY is missing. Configure RESEND_API_KEY in backend environment variables.",
                true
            );
        }
        if (isBlank(fromAddress)) {
            throw new EmailDeliveryException(
                "MAIL_FROM is missing. Set MAIL_FROM to a verified sender address in Resend.",
                true
            );
        }

        URI targetUri;
        try {
            targetUri = URI.create(endpoint);
        } catch (IllegalArgumentException ex) {
            throw new EmailDeliveryException("RESEND_API_URL is invalid.", true, ex);
        }

        String scheme = targetUri.getScheme() == null ? "" : targetUri.getScheme().toLowerCase();
        String host = targetUri.getHost() == null ? "" : targetUri.getHost().toLowerCase();
        boolean isLocalLoopback = "localhost".equals(host) || "127.0.0.1".equals(host);
        if (!"https".equals(scheme) && !(!isProd && "http".equals(scheme) && isLocalLoopback)) {
            throw new EmailDeliveryException(
                "RESEND_API_URL must use HTTPS in production.",
                true
            );
        }

        String subject = "ApnyPay — Your One-Time Verification Code (OTP)";
        String html = buildPayEaseOtpHtmlTemplate(recipientName, otp, expiryMinutes);
        String payload = "{\"from\":\"" + escapeJson(fromAddress)
                + "\",\"to\":[\"" + escapeJson(recipientEmail)
                + "\"],\"subject\":\"" + escapeJson(subject)
                + "\",\"html\":\"" + escapeJson(html) + "\"}";

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(targetUri)
                    .timeout(RESEND_REQUEST_TIMEOUT)
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .header("User-Agent", "ApnyPay-AuthService/1.0")
                    .POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int status = response.statusCode();
            if (status >= 200 && status < 300) {
                log.info("ApnyPay OTP email dispatched via Resend HTTPS API to {}", recipientEmail);
                return;
            }

            String safeReason = sanitizeErrorSnippet(response.body(), apiKey, otp);
            log.error("Resend API email delivery failed | status={} | reason={}", status, safeReason);
            boolean configError = (status == 401 || status == 403 || status == 422);
            throw new EmailDeliveryException(
                configError
                    ? "Resend rejected the request (HTTP " + status + "). Verify RESEND_API_KEY and verified MAIL_FROM sender."
                    : "Unable to send OTP email via Resend. Please try again.",
                configError
            );
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            log.error("Resend API email request interrupted for {}", recipientEmail);
            throw new EmailDeliveryException("Unable to send OTP email via Resend. Please try again.", false, ex);
        } catch (EmailDeliveryException ex) {
            throw ex;
        } catch (IOException | RuntimeException ex) {
            String safeMessage = sanitizeErrorSnippet(ex.getMessage(), apiKey, otp);
            log.error("Resend API email delivery error for {}: {}", recipientEmail, safeMessage);
            throw new EmailDeliveryException("Unable to send OTP email via Resend. Please try again.", false, ex);
        }
    }

    private void sendViaSmtp(String recipientEmail, String recipientName, String otp, int expiryMinutes) {
        if (!isSmtpConfigured()) {
            throw new EmailDeliveryException(
                "Email credentials are missing. Set MAIL_PROVIDER=resend with RESEND_API_KEY and MAIL_FROM, or configure SMTP MAIL_USERNAME and MAIL_PASSWORD.",
                true
            );
        }

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            throw new EmailDeliveryException("JavaMailSender bean is unavailable. Check spring.mail.host configuration.", true);
        }

        String effectiveFrom = isBlank(mailFrom) ? mailUsername : mailFrom;

        try {
            MimeMessage mimeMessage = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(
                    mimeMessage,
                    MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED,
                    StandardCharsets.UTF_8.name()
            );

            helper.setFrom(effectiveFrom);
            helper.setTo(recipientEmail);
            helper.setSubject("ApnyPay — Your One-Time Verification Code (OTP)");
            helper.setText(buildPayEaseOtpHtmlTemplate(recipientName, otp, expiryMinutes), true);

            mailSender.send(mimeMessage);
            log.info("ApnyPay OTP email dispatched via Gmail SMTP ({}) to {}", mailHost, recipientEmail);
        } catch (MessagingException | RuntimeException ex) {
            log.error("Gmail SMTP email delivery failed for {}: {}", recipientEmail, ex.getMessage(), ex);
            throw new EmailDeliveryException("Unable to send OTP email via Gmail SMTP. Please verify MAIL_USERNAME and MAIL_PASSWORD.", false, ex);
        }
    }

    /**
     * ApnyPay-branded HTML email template styled in Brown (#756052), Olive Green (#B1C77A), and Beige (#F8F7F1).
     */
    public String buildPayEaseOtpHtmlTemplate(String recipientName, String otp, int expiryMinutes) {
        String safeName = (recipientName == null || recipientName.trim().isEmpty())
                ? "ApnyPay Member"
                : escapeHtml(recipientName.trim());

        return """
                <!DOCTYPE html>
                <html lang="en">
                <head><meta charset="UTF-8" /></head>
                <body style="margin:0;padding:24px;background-color:#F8F7F1;font-family:'Inter',Arial,sans-serif;color:#343126;">
                  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E5E0D5;overflow:hidden;">
                    <tr>
                      <td style="background:linear-gradient(135deg,#756052,#A9876D);padding:24px 28px;color:#FFFFFF;">
                        <div style="display:inline-block;background:#B1C77A;color:#343126;font-weight:800;font-size:15px;padding:6px 12px;border-radius:10px;margin-bottom:8px;">
                          ApnyPay
                        </div>
                        <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#FFFFFF;">
                          Verify Your ApnyPay Sign-In
                        </h1>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:28px;">
                        <p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#343126;">
                          Hello <strong>%s</strong>,
                        </p>
                        <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#82796D;">
                          Use the 6-digit One-Time Password (OTP) below to verify your ApnyPay account access:
                        </p>
                        <div style="background:#F8F7F1;border:2px solid #B1C77A;border-radius:14px;padding:18px;text-align:center;margin:0 0 20px;">
                          <div style="font-family:'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#343126;">
                            %s
                          </div>
                          <div style="margin-top:8px;font-size:12px;font-weight:600;color:#756052;">
                            Valid for %d minutes only
                          </div>
                        </div>
                        <div style="background:#E6E8C7;border-radius:12px;padding:14px 16px;font-size:12px;line-height:1.5;color:#343126;">
                          <strong>Security Warning:</strong> Never share this OTP with anyone — including ApnyPay support staff. ApnyPay will never call or ask you for your OTP or 4-digit MPIN. If you did not request this code, please secure your account immediately.
                        </div>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:16px 28px;border-top:1px solid #E5E0D5;font-size:11px;color:#82796D;text-align:center;">
                        ApnyPay Digital Wallet &amp; UPI Platform • Automated Security Notification
                      </td>
                    </tr>
                  </table>
                </body>
                </html>
                """.formatted(safeName, escapeHtml(otp), expiryMinutes);
    }

    private boolean isBlank(String val) {
        return val == null || val.trim().isEmpty();
    }

    private String escapeHtml(String input) {
        return input
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    private String escapeJson(String input) {
        if (input == null) return "";
        StringBuilder sb = new StringBuilder(input.length() + 16);
        for (int i = 0; i < input.length(); i++) {
            char c = input.charAt(i);
            switch (c) {
                case '\\' -> sb.append("\\\\");
                case '"' -> sb.append("\\\"");
                case '\b' -> sb.append("\\b");
                case '\f' -> sb.append("\\f");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                }
            }
        }
        return sb.toString();
    }

    private String sanitizeErrorSnippet(String raw, String apiKey, String otp) {
        if (isBlank(raw)) return "<empty>";
        String cleaned = raw.replace('\r', ' ').replace('\n', ' ').trim();
        if (!isBlank(apiKey)) {
            cleaned = cleaned.replace(apiKey, "[REDACTED]");
        }
        if (!isBlank(otp)) {
            cleaned = cleaned.replace(otp, "[OTP]");
        }
        return cleaned.length() > 200 ? cleaned.substring(0, 200) + "..." : cleaned;
    }
}
