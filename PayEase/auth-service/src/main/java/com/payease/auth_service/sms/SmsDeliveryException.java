package com.payease.auth_service.sms;

public class SmsDeliveryException extends RuntimeException {
    private final boolean configurationError;

    public SmsDeliveryException(String message, boolean configurationError) {
        super(message);
        this.configurationError = configurationError;
    }

    public SmsDeliveryException(String message, boolean configurationError, Throwable cause) {
        super(message, cause);
        this.configurationError = configurationError;
    }

    public boolean isConfigurationError() {
        return configurationError;
    }
}
