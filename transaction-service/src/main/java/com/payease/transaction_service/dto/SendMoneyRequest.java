package com.payease.transaction_service.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;

public class SendMoneyRequest {
    @NotBlank(message = "Recipient identifier is required.")
    private String toMobile;

    @NotNull(message = "Transfer amount is required.")
    @DecimalMin(value = "1.00", message = "Minimum transfer amount is INR 1.00.")
    @DecimalMax(value = "100000.00", message = "Maximum transfer amount is INR 100,000.00.")
    private BigDecimal amount;

    private String remarks;

    @NotBlank(message = "4-digit security MPIN is required.")
    @Pattern(regexp = "^\\d{4}$", message = "MPIN must be exactly 4 numeric digits.")
    private String mpin;

    private String transferType; // P2P | BILL_SIM | BANK_SIM

    public String getToMobile() { return toMobile; }
    public void setToMobile(String toMobile) { this.toMobile = toMobile; }

    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }

    public String getRemarks() { return remarks; }
    public void setRemarks(String remarks) { this.remarks = remarks; }

    public String getMpin() { return mpin; }
    public void setMpin(String mpin) { this.mpin = mpin; }

    public String getTransferType() { return transferType; }
    public void setTransferType(String transferType) { this.transferType = transferType; }
}
