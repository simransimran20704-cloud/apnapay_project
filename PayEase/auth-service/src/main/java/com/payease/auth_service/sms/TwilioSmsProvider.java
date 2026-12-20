package com.payease.auth_service.sms;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;

/**
 * Production-ready Twilio Programmable SMS integration.
 * Credentials are read strictly from environment variables (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER).
 */
@Component("twilioSmsProvider")
public class TwilioSmsProvider implements SmsGatewayService {

    @Value("${sms.twilio.account-sid:}")
    private String accountSid;

    @Value("${sms.twilio.auth-token:}")
    private String authToken;

    @Value("${sms.twilio.from-number:}")
    private String fromNumber;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    @Override
    public void sendOtpSms(String mobileNumber, String otp, int expiryMinutes) {
        if (isBlank(accountSid) || isBlank(authToken) || isBlank(fromNumber)) {
            throw new SmsDeliveryException(
                "Twilio SMS gateway credentials are missing. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER environment variables.",
                true
            );
        }

        try {
            String messageBody = String.format(
                "Your ApnyPay verification OTP is %s. It is valid for %d minutes. Do not share it with anyone.",
                otp, expiryMinutes
            );

            String form = "To=" + URLEncoder.encode("+91" + mobileNumber, StandardCharsets.UTF_8)
                    + "&From=" + URLEncoder.encode(fromNumber, StandardCharsets.UTF_8)
                    + "&Body=" + URLEncoder.encode(messageBody, StandardCharsets.UTF_8);

            String credentials = Base64.getEncoder()
                    .encodeToString((accountSid + ":" + authToken).getBytes(StandardCharsets.UTF_8));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Messages.json"))
                    .timeout(Duration.ofSeconds(8))
                    .header("Authorization", "Basic " + credentials)
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new SmsDeliveryException(
                    "Twilio API returned HTTP " + response.statusCode(),
                    false
                );
            }
        } catch (SmsDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new SmsDeliveryException("Failed to deliver OTP via Twilio", false, ex);
        }
    }

    @Override
    public String getProviderMode() {
        return "TWILIO";
    }

    private boolean isBlank(String val) {
        return val == null || val.trim().isEmpty();
    }
}
