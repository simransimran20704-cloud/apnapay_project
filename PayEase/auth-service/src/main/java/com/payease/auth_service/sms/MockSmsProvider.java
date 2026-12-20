package com.payease.auth_service.sms;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Clearly labelled MOCK SMS provider strictly for local development & testing.
 * Never active when app.environment is production.
 */
@Component("mockSmsProvider")
public class MockSmsProvider implements SmsGatewayService {

    private static final Logger log = LoggerFactory.getLogger(MockSmsProvider.class);

    @Value("${app.environment:local}")
    private String appEnvironment;

    @Override
    public void sendOtpSms(String mobileNumber, String otp, int expiryMinutes) {
        if ("production".equalsIgnoreCase(appEnvironment) || "prod".equalsIgnoreCase(appEnvironment)) {
            throw new SmsDeliveryException(
                "Mock SMS provider cannot be used in production. Configure SMS_PROVIDER=msg91 or twilio with live credentials.",
                true
            );
        }

        // Local development server log ONLY (never exposed in HTTP API responses or frontend)
        log.info("[MOCK SMS PROVIDER - LOCAL DEV ONLY] To: +91{} | ApnyPay OTP: {} | Valid for {} minute(s)",
                mobileNumber, otp, expiryMinutes);
    }

    @Override
    public String getProviderMode() {
        return "MOCK_DEV";
    }
}
