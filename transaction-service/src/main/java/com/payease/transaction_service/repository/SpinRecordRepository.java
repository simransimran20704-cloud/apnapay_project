package com.payease.transaction_service.repository;

import com.payease.transaction_service.entity.SpinRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface SpinRecordRepository extends JpaRepository<SpinRecord, String> {
    Optional<SpinRecord> findByCustomerIdAndSpinDate(String customerId, LocalDate spinDate);
    List<SpinRecord> findTop30ByCustomerIdOrderByCreatedAtDesc(String customerId);
}
