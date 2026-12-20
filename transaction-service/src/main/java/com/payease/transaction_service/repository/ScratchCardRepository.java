package com.payease.transaction_service.repository;

import com.payease.transaction_service.entity.ScratchCard;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ScratchCardRepository extends JpaRepository<ScratchCard, String> {
    List<ScratchCard> findTop50ByCustomerIdOrderByScratchedAscCreatedAtDesc(String customerId);
    Optional<ScratchCard> findByCustomerIdAndSourceTxnId(String customerId, String sourceTxnId);
    boolean existsByCustomerIdAndSourceTxnId(String customerId, String sourceTxnId);
}
