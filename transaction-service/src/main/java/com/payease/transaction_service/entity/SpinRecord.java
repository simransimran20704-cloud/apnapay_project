package com.payease.transaction_service.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "spin_records",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_spin_customer_date", columnNames = {"customer_id", "spin_date"})
    }
)
public class SpinRecord {

    @Id
    @Column(length = 40)
    private String id;

    @Column(name = "customer_id", nullable = false, length = 120)
    private String customerId;

    @Column(name = "spin_date", nullable = false)
    private LocalDate spinDate;

    @Column(nullable = false, length = 24)
    private String rewardType; // POINTS | COUPON | CASHBACK_DEMO

    @Column(nullable = false, length = 120)
    private String rewardTitle;

    @Column(nullable = false)
    private int rewardValue;

    @Column(length = 40)
    private String couponCode;

    @Column(nullable = false)
    private int sliceIndex;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }

    public LocalDate getSpinDate() { return spinDate; }
    public void setSpinDate(LocalDate spinDate) { this.spinDate = spinDate; }

    public String getRewardType() { return rewardType; }
    public void setRewardType(String rewardType) { this.rewardType = rewardType; }

    public String getRewardTitle() { return rewardTitle; }
    public void setRewardTitle(String rewardTitle) { this.rewardTitle = rewardTitle; }

    public int getRewardValue() { return rewardValue; }
    public void setRewardValue(int rewardValue) { this.rewardValue = rewardValue; }

    public String getCouponCode() { return couponCode; }
    public void setCouponCode(String couponCode) { this.couponCode = couponCode; }

    public int getSliceIndex() { return sliceIndex; }
    public void setSliceIndex(int sliceIndex) { this.sliceIndex = sliceIndex; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
