package com.payease.auth_service.repository;

import com.payease.auth_service.entity.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserSessionRepository extends JpaRepository<UserSession, String> {
    Optional<UserSession> findByRefreshTokenHash(String refreshTokenHash);
    List<UserSession> findByMobileNumberAndActiveTrueOrderByLastActiveAtDesc(String mobileNumber);
    List<UserSession> findByMobileNumber(String mobileNumber);
    List<UserSession> findByTokenFamilyAndActiveTrue(String tokenFamily);
}
