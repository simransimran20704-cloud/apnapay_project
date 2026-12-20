package com.payease.transaction_service.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class ResolveDisputeRequest {
    @NotBlank(message = "Resolution status is required.")
    @Pattern(regexp = "^(IN_REVIEW|RESOLVED|REJECTED)$", message = "Status must be IN_REVIEW, RESOLVED, or REJECTED.")
    private String status;

    @Size(max = 300, message = "Resolution note must be 300 characters or fewer.")
    private String resolutionNote;

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getResolutionNote() { return resolutionNote; }
    public void setResolutionNote(String resolutionNote) { this.resolutionNote = resolutionNote; }
}
