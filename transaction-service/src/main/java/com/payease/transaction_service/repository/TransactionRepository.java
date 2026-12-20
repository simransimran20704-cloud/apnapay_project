package com.payease.transaction_service.repository;

import com.payease.transaction_service.entity.Transaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface TransactionRepository extends JpaRepository<Transaction, String> {
    List<Transaction> findBySenderIdOrReceiverIdOrderByCreatedAtDesc(String senderId, String receiverId);

    @Query("SELECT COALESCE(SUM(t.amount), 0) FROM Transaction t WHERE t.senderId = :senderId AND t.type = 'DEBIT' AND t.status = 'SUCCESS' AND t.createdAt >= :since")
    BigDecimal sumSuccessfulDebitsSince(@Param("senderId") String senderId, @Param("since") LocalDateTime since);

    @Query("SELECT COALESCE(SUM(t.amount), 0) FROM Transaction t WHERE t.receiverId = :customerId AND t.channel = 'DEMO_TOPUP' AND t.status = 'SUCCESS' AND t.createdAt >= :since")
    BigDecimal sumSuccessfulTopUpsSince(@Param("customerId") String customerId, @Param("since") LocalDateTime since);

    long countBySenderIdAndCreatedAtAfter(String senderId, LocalDateTime since);

    List<Transaction> findTop50ByRiskScoreGreaterThanEqualOrderByCreatedAtDesc(int minRiskScore);
}
