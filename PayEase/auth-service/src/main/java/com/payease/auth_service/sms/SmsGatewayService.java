package com.payease.auth_service.sms;

/**
 * Provider-agnostic SMS Gateway interface for ApnyPay OTP delivery.
 */
public interface SmsGatewayService {

    /**
     * Send an OTP SMS to the given 10-digit Indian mobile number.
     *
     * @param mobileNumber 10-digit Indian mobile number
     * @param otp          6-digit verification OTP
     * @param expiryMinutes validity duration in minutes
     */
    void sendOtpSms(String mobileNumber, String otp, int expiryMinutes);

    /**
     * @return human-readable provider identifier (e.g. "MOCK_DEV", "MSG91", "TWILIO")
     */
    String getProviderMode();
}
