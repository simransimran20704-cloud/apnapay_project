package com.payease.auth_service.repository;

import com.payease.auth_service.entity.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findTop100ByOrderByCreatedAtDesc();
    List<AuditLog> findTop50ByActorMobileOrTargetMobileOrderByCreatedAtDesc(String actorMobile, String targetMobile);
}
