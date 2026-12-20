package com.payease.auth_service.sms;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Production-ready MSG91 Flow / OTP SMS integration.
 * Credentials are read strictly from environment variables (MSG91_AUTH_KEY, MSG91_TEMPLATE_ID, MSG91_SENDER_ID).
 */
@Component("msg91SmsProvider")
public class Msg91SmsProvider implements SmsGatewayService {

    @Value("${sms.msg91.auth-key:}")
    private String authKey;

    @Value("${sms.msg91.template-id:}")
    private String templateId;

    @Value("${sms.msg91.sender-id:PAYEAS}")
    private String senderId;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    @Override
    public void sendOtpSms(String mobileNumber, String otp, int expiryMinutes) {
        if (isBlank(authKey) || isBlank(templateId)) {
            throw new SmsDeliveryException(
                "MSG91 SMS gateway credentials are missing. Set MSG91_AUTH_KEY and MSG91_TEMPLATE_ID environment variables.",
                true
            );
        }

        try {
            String jsonBody = String.format(
                "{\"template_id\":\"%s\",\"sender\":\"%s\",\"short_url\":\"0\",\"mobiles\":\"91%s\",\"OTP\":\"%s\",\"EXPIRY\":\"%d\"}",
                escapeJson(templateId),
                escapeJson(senderId),
                mobileNumber,
                otp,
                expiryMinutes
            );

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://control.msg91.com/api/v5/flow/"))
                    .timeout(Duration.ofSeconds(8))
                    .header("authkey", authKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            String body = response.body() == null ? "" : response.body();
            if (response.statusCode() < 200 || response.statusCode() >= 300 || body.contains("\"type\":\"error\"")) {
                throw new SmsDeliveryException(
                    "MSG91 API error (HTTP " + response.statusCode() + "): " + body,
                    false
                );
            }
        } catch (SmsDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new SmsDeliveryException("Failed to deliver OTP via MSG91", false, ex);
        }
    }

    @Override
    public String getProviderMode() {
        return "MSG91";
    }

    private boolean isBlank(String val) {
        return val == null || val.trim().isEmpty();
    }

    private String escapeJson(String input) {
        return input == null ? "" : input.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
