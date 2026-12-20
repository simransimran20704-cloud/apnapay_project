package com.payease.auth_service.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "audit_logs")
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 120)
    private String actorMobile;

    @Column(length = 120)
    private String targetMobile;

    @Column(nullable = false, length = 80)
    private String action;

    @Column(nullable = false, length = 24)
    private String outcome; // SUCCESS | FAILURE | BLOCKED

    @Column(length = 64)
    private String ipAddress;

    @Column(length = 500)
    private String details;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public AuditLog() {}

    public AuditLog(String actorMobile, String targetMobile, String action, String outcome, String ipAddress, String details) {
        this.actorMobile = actorMobile;
        this.targetMobile = targetMobile;
        this.action = action;
        this.outcome = outcome;
        this.ipAddress = ipAddress;
        this.details = details;
        this.createdAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public String getActorMobile() { return actorMobile; }
    public String getTargetMobile() { return targetMobile; }
    public String getAction() { return action; }
    public String getOutcome() { return outcome; }
    public String getIpAddress() { return ipAddress; }
    public String getDetails() { return details; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
