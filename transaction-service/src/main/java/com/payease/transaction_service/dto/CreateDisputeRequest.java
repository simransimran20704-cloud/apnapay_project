package com.payease.transaction_service.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class CreateDisputeRequest {
    @Size(max = 40, message = "Transaction ID is too long.")
    private String transactionId;

    @NotBlank(message = "Issue category is required.")
    @Size(max = 100, message = "Category is too long.")
    private String category;

    @NotBlank(message = "Please describe your issue.")
    @Size(min = 8, max = 500, message = "Description must be between 8 and 500 characters.")
    private String description;

    public String getTransactionId() { return transactionId; }
    public void setTransactionId(String transactionId) { this.transactionId = transactionId; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
}
