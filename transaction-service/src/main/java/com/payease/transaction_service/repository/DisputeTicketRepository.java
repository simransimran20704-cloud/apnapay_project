package com.payease.transaction_service.repository;

import com.payease.transaction_service.entity.DisputeTicket;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DisputeTicketRepository extends JpaRepository<DisputeTicket, String> {
    List<DisputeTicket> findByCustomerIdOrderByCreatedAtDesc(String customerId);
    List<DisputeTicket> findTop50ByOrderByCreatedAtDesc();
}
