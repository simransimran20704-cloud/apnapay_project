package com.payease.auth_service.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private String mobileNumber;

    @Column(unique = true)
    private String email;

    @Column(unique = true)
    private String googleSub;

    private String fullName;

    @Column(nullable = false)
    private String role = "USER"; // USER | SUPPORT | ADMIN

    @Column(nullable = false)
    private String status = "ACTIVE"; // ACTIVE | FROZEN | LOCKED

    @Column(nullable = false)
    private int tokenVersion = 0;

    public User() {
    }

    public User(String mobileNumber) {
        this.mobileNumber = mobileNumber;
    }

    public User(String mobileNumber, String email, String fullName) {
        this.mobileNumber = mobileNumber;
        this.email = email;
        this.fullName = fullName;
    }

    public Long getId() {
        return id;
    }

    public String getMobileNumber() {
        return mobileNumber;
    }

    public void setMobileNumber(String mobileNumber) {
        this.mobileNumber = mobileNumber;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getGoogleSub() {
        return googleSub;
    }

    public void setGoogleSub(String googleSub) {
        this.googleSub = googleSub;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getRole() {
        return (role == null || role.isBlank()) ? "USER" : role;
    }

    public void setRole(String role) {
        this.role = (role == null || role.isBlank()) ? "USER" : role.trim().toUpperCase();
    }

    public String getStatus() {
        return (status == null || status.isBlank()) ? "ACTIVE" : status;
    }

    public void setStatus(String status) {
        this.status = (status == null || status.isBlank()) ? "ACTIVE" : status.trim().toUpperCase();
    }

    public int getTokenVersion() {
        return tokenVersion;
    }

    public void setTokenVersion(int tokenVersion) {
        this.tokenVersion = tokenVersion;
    }
}
