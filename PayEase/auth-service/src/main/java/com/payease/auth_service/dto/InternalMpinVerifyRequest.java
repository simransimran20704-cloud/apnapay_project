package com.payease.auth_service.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public class InternalMpinVerifyRequest {
    @NotBlank(message = "Mobile number is required.")
    @Pattern(regexp = "^[6-9]\\d{9}$", message = "Invalid mobile number.")
    private String mobileNumber;

    @NotBlank(message = "MPIN is required.")
    @Pattern(regexp = "^\\d{4}$", message = "MPIN must be 4 numeric digits.")
    private String mpin;

    public String getMobileNumber() { return mobileNumber; }
    public void setMobileNumber(String mobileNumber) { this.mobileNumber = mobileNumber; }

    public String getMpin() { return mpin; }
    public void setMpin(String mpin) { this.mpin = mpin; }
}
