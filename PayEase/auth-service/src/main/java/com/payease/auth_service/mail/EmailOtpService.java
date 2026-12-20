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

import java.nio.charset.StandardCharsets;

/**
 * Email OTP delivery service using Spring Boot JavaMailSender + SMTP.
 * All credentials come strictly from environment variables (MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_FROM).
 */
@Service
public class EmailOtpService {

    private static final Logger log = LoggerFactory.getLogger(EmailOtpService.class);

    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${app.environment:local}")
    private String appEnvironment;

    @Value("${mail.provider:mock}")
    private String mailProvider;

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

        int pwdLen = mailPassword == null ? 0 : mailPassword.length();
        log.info("EmailOtpService initialized | mode={} | host={} | username={} | passwordLength={}",
                getProviderMode(),
                isBlank(mailHost) ? "<unset>" : mailHost,
                isBlank(mailUsername) ? "<unset>" : mailUsername,
                pwdLen);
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
        String provider = mailProvider == null ? "smtp" : mailProvider.trim().toLowerCase();
        if ("mock".equals(provider) && !isProductionEnvironment()) {
            return "MOCK_DEV";
        }
        if ("smtp".equals(provider) || isSmtpConfigured() || isProductionEnvironment()) {
            return "SMTP";
        }
        return "MOCK_DEV";
    }

    public void sendOtpEmail(String recipientEmail, String recipientName, String otp, int expiryMinutes) {
        String provider = mailProvider == null ? "smtp" : mailProvider.trim().toLowerCase();
        boolean isProd = isProductionEnvironment();
        boolean explicitMock = "mock".equals(provider);
        boolean useSmtp = isProd || (!explicitMock && ("smtp".equals(provider) || isSmtpConfigured()));

        if (!useSmtp) {
            if (isProd) {
                throw new EmailDeliveryException(
                    "Email SMTP service is not configured for production. Set MAIL_USERNAME and MAIL_PASSWORD environment variables.",
                    true
                );
            }
            // Local development mock logger ONLY (never returned in API JSON or sent to frontend)
            log.info("[MOCK EMAIL - LOCAL DEV ONLY] To: {} | Subject: Your ApnyPay Verification OTP | OTP: {} | Expires in {} minute(s)",
                    recipientEmail, otp, expiryMinutes);
            return;
        }

        if (isProd && explicitMock) {
            throw new EmailDeliveryException(
                "MAIL_PROVIDER=mock is disabled in production. Set MAIL_PROVIDER=smtp with valid MAIL_USERNAME and MAIL_PASSWORD.",
                true
            );
        }

        if (!isSmtpConfigured()) {
            throw new EmailDeliveryException(
                "Gmail SMTP credentials are missing. Set MAIL_USERNAME and MAIL_PASSWORD environment variables before sending OTP emails.",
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
}
