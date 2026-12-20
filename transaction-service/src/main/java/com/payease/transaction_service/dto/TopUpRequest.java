package com.payease.transaction_service.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public class TopUpRequest {
    @NotNull(message = "Top-up amount is required.")
    @DecimalMin(value = "1.00", message = "Minimum top-up amount is INR 1.00.")
    @DecimalMax(value = "50000.00", message = "Maximum top-up amount per transaction is INR 50,000.00.")
    private BigDecimal amount;

    private String source;

    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }

    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
}
