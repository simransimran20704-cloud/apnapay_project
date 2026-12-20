package com.payease.auth_service.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "otp")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class Otp {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String mobileNumber;

    @Column(unique = true)
    private String email;

    private String otp;

    private boolean verified;

    // Time when OTP was generated
    private LocalDateTime createdAt;

    // OTP expiry time
    private LocalDateTime expiresAt;

    // Last SMS dispatch timestamp (for resend cooldown)
    private LocalDateTime lastSentAt;

    // Failed verification attempts counter
    private int failedAttempts;

    // Temporary lock expiration after exceeding max incorrect attempts
    private LocalDateTime lockedUntil;

    // Timestamp when OTP was verified (limits MPIN setup/reset window)
    private LocalDateTime verifiedAt;

    // Ensures each verified OTP can authorize MPIN setup/reset only once
    private boolean mpinSetupConsumed;
}
