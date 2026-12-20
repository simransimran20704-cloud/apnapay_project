package com.payease.transaction_service.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "scratch_cards",
    uniqueConstraints = {
        @UniqueConstraint(name = "uk_scratch_customer_txn", columnNames = {"customer_id", "source_txn_id"})
    }
)
public class ScratchCard {

    @Id
    @Column(length = 40)
    private String id;

    @Column(name = "customer_id", nullable = false, length = 120)
    private String customerId;

    @Column(name = "source_txn_id", nullable = false, length = 48)
    private String sourceTxnId;

    @Column(nullable = false, length = 24)
    private String rewardType; // POINTS | COUPON | CASHBACK_DEMO | BETTER_LUCK

    @Column(nullable = false, length = 120)
    private String rewardTitle;

    @Column(nullable = false)
    private int rewardValue;

    @Column(length = 40)
    private String couponCode;

    @Column(nullable = false)
    private boolean scratched = false;

    private LocalDateTime scratchedAt;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }

    public String getSourceTxnId() { return sourceTxnId; }
    public void setSourceTxnId(String sourceTxnId) { this.sourceTxnId = sourceTxnId; }

    public String getRewardType() { return rewardType; }
    public void setRewardType(String rewardType) { this.rewardType = rewardType; }

    public String getRewardTitle() { return rewardTitle; }
    public void setRewardTitle(String rewardTitle) { this.rewardTitle = rewardTitle; }

    public int getRewardValue() { return rewardValue; }
    public void setRewardValue(int rewardValue) { this.rewardValue = rewardValue; }

    public String getCouponCode() { return couponCode; }
    public void setCouponCode(String couponCode) { this.couponCode = couponCode; }

    public boolean isScratched() { return scratched; }
    public void setScratched(boolean scratched) { this.scratched = scratched; }

    public LocalDateTime getScratchedAt() { return scratchedAt; }
    public void setScratchedAt(LocalDateTime scratchedAt) { this.scratchedAt = scratchedAt; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
