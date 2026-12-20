package com.payease.auth_service.sms;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;

/**
 * Routes OTP SMS requests to the configured provider (mock, msg91, or twilio).
 */
@Service
@Primary
public class SmsGatewayRouter implements SmsGatewayService {

    @Value("${sms.provider:mock}")
    private String configuredProvider;

    private final SmsGatewayService mockProvider;
    private final SmsGatewayService msg91Provider;
    private final SmsGatewayService twilioProvider;

    public SmsGatewayRouter(
            @Qualifier("mockSmsProvider") SmsGatewayService mockProvider,
            @Qualifier("msg91SmsProvider") SmsGatewayService msg91Provider,
            @Qualifier("twilioSmsProvider") SmsGatewayService twilioProvider) {
        this.mockProvider = mockProvider;
        this.msg91Provider = msg91Provider;
        this.twilioProvider = twilioProvider;
    }

    private SmsGatewayService resolveProvider() {
        String provider = configuredProvider == null ? "" : configuredProvider.trim().toLowerCase();
        return switch (provider) {
            case "msg91" -> msg91Provider;
            case "twilio" -> twilioProvider;
            case "mock" -> mockProvider;
            default -> throw new SmsDeliveryException(
                "Unknown SMS_PROVIDER '" + configuredProvider + "'. Supported providers: mock, msg91, twilio.",
                true
            );
        };
    }

    @Override
    public void sendOtpSms(String mobileNumber, String otp, int expiryMinutes) {
        resolveProvider().sendOtpSms(mobileNumber, otp, expiryMinutes);
    }

    @Override
    public String getProviderMode() {
        return resolveProvider().getProviderMode();
    }
}
