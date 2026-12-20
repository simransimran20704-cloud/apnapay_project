package com.payease.transaction_service.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import java.math.BigDecimal;

public class WalletLimitsRequest {
    @DecimalMin(value = "100.00", message = "Minimum daily transfer limit is INR 100.00.")
    @DecimalMax(value = "200000.00", message = "Maximum daily transfer limit is INR 200,000.00.")
    private BigDecimal dailyLimit;

    @DecimalMin(value = "500.00", message = "Minimum monthly budget is INR 500.00.")
    @DecimalMax(value = "500000.00", message = "Maximum monthly budget is INR 500,000.00.")
    private BigDecimal monthlyBudget;

    public BigDecimal getDailyLimit() { return dailyLimit; }
    public void setDailyLimit(BigDecimal dailyLimit) { this.dailyLimit = dailyLimit; }

    public BigDecimal getMonthlyBudget() { return monthlyBudget; }
    public void setMonthlyBudget(BigDecimal monthlyBudget) { this.monthlyBudget = monthlyBudget; }
}
