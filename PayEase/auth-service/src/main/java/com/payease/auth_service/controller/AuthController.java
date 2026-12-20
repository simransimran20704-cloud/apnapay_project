package com.payease.auth_service.controller;

import com.payease.auth_service.dto.GoogleLoginRequest;
import com.payease.auth_service.dto.InternalMpinVerifyRequest;
import com.payease.auth_service.dto.LoginRequest;
import com.payease.auth_service.dto.OtpRequest;
import com.payease.auth_service.dto.OtpVerifyRequest;
import com.payease.auth_service.dto.RefreshRequest;
import com.payease.auth_service.dto.SetMpinRequest;
import com.payease.auth_service.mail.EmailDeliveryException;
import com.payease.auth_service.service.GoogleTokenVerifierService;
import com.payease.auth_service.service.OtpService;
import com.payease.auth_service.sms.SmsDeliveryException;
import io.jsonwebtoken.Claims;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private static final Logger log = LoggerFactory.getLogger(AuthController.class);

    @Autowired
    private OtpService otpService;

    @Autowired
    private GoogleTokenVerifierService googleTokenVerifierService;

    @Value("${internal.service.key:}")
    private String internalServiceKey;

    @GetMapping("/check-mobile")
    public ResponseEntity<?> checkMobile(@RequestParam("mobileNumber") String mobileNumber) {
        try {
            Map<String, Object> status = otpService.checkMobileStatus(mobileNumber);
            return successResponse("Mobile status checked", status);
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @GetMapping("/check-account")
    public ResponseEntity<?> checkAccount(
            @RequestParam(value = "email", required = false) String email,
            @RequestParam(value = "mobileNumber", required = false) String mobileNumber) {
        try {
            Map<String, Object> status = otpService.checkAccountStatus(email, mobileNumber);
            return successResponse("Account status checked", status);
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @PostMapping("/otp/send")
    public ResponseEntity<?> sendOtp(@RequestBody OtpRequest request, HttpServletRequest httpReq) {
        try {
            Map<String, Object> data = otpService.sendOtp(request, extractClientIp(httpReq));
            String providerMode = String.valueOf(data.getOrDefault("providerMode", "MOCK_DEV"));
            String target = (request.getEmail() != null && !request.getEmail().isBlank())
                    ? request.getEmail().trim().toLowerCase()
                    : "+91 " + request.getMobileNumber().trim();

            String message = "MOCK_DEV".equals(providerMode)
                    ? "Mock Email (Local Dev): OTP generated in auth-service logs for " + target + " (real SMTP email not configured)"
                    : "OTP sent to " + target;

            return successResponse(message, data);
        } catch (NoSuchElementException ex) {
            return errorResponse(HttpStatus.NOT_FOUND, ex.getMessage());
        } catch (IllegalStateException ex) {
            return errorResponse(HttpStatus.CONFLICT, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (SecurityException ex) {
            return errorResponse(HttpStatus.TOO_MANY_REQUESTS, ex.getMessage());
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        } catch (EmailDeliveryException ex) {
            log.error("Email OTP delivery error: {}", ex.getMessage());
            String userMessage = ex.isConfigurationError()
                    ? "Email SMTP service is not configured. " + ex.getMessage()
                    : "Unable to send OTP email. Please try again.";
            return errorResponse(HttpStatus.SERVICE_UNAVAILABLE, userMessage);
        } catch (SmsDeliveryException ex) {
            log.error("OTP SMS delivery error: {}", ex.getMessage());
            return errorResponse(HttpStatus.SERVICE_UNAVAILABLE, "Unable to send OTP. Please try again.");
        } catch (DataIntegrityViolationException ex) {
            log.warn("Concurrent OTP record conflict handled safely: {}", ex.getMostSpecificCause().getMessage());
            return errorResponse(HttpStatus.CONFLICT, "An OTP request is already being processed for this email. Please wait a moment and retry.");
        } catch (Exception ex) {
            log.error("Unexpected error while sending OTP", ex);
            return errorResponse(HttpStatus.INTERNAL_SERVER_ERROR, "Unable to send OTP. Please try again.");
        }
    }

    @PostMapping("/otp/verify")
    public ResponseEntity<?> verifyOtp(@RequestBody OtpVerifyRequest request, HttpServletRequest httpReq) {
        try {
            Map<String, Object> data = otpService.verifyOtp(
                    request,
                    extractDeviceInfo(httpReq),
                    extractClientIp(httpReq)
            );
            return successResponse("OTP Verified Successfully", data);
        } catch (SecurityException ex) {
            return errorResponse(HttpStatus.TOO_MANY_REQUESTS, ex.getMessage());
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        } catch (IllegalStateException | IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @PostMapping("/mpin/set")
    public ResponseEntity<?> setMpin(
            @RequestBody SetMpinRequest request,
            Authentication authentication,
            HttpServletRequest httpReq) {
        try {
            String subject = authentication != null ? authentication.getName() : null;
            String result = otpService.setMpin(request, subject, extractClientIp(httpReq));

            Map<String, Object> data = new HashMap<>();
            data.put("mobileNumber", request.getMobileNumber().trim());
            data.put("accountStatus", "ACTIVE");
            return successResponse(result, data);
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        } catch (IllegalStateException ex) {
            return errorResponse(HttpStatus.CONFLICT, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request, HttpServletRequest httpReq) {
        try {
            Map<String, Object> data = otpService.login(
                    request.getMobileNumber(),
                    request.getMpin(),
                    extractDeviceInfo(httpReq),
                    extractClientIp(httpReq)
            );
            return successResponse("Login successful", data);
        } catch (SecurityException ex) {
            return errorResponse(HttpStatus.TOO_MANY_REQUESTS, ex.getMessage());
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        } catch (BadCredentialsException ex) {
            return errorResponse(HttpStatus.UNAUTHORIZED, ex.getMessage());
        } catch (IllegalStateException | IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @GetMapping("/google/config")
    public ResponseEntity<?> getGoogleConfig() {
        return successResponse("Google Sign-In configuration fetched", googleTokenVerifierService.getPublicClientConfig());
    }

    @PostMapping("/google")
    public ResponseEntity<?> googleLogin(
            @Valid @RequestBody GoogleLoginRequest request,
            HttpServletRequest httpReq) {
        try {
            Map<String, Object> data = otpService.authenticateWithGoogle(
                    request.getIdToken(),
                    extractDeviceInfo(httpReq),
                    extractClientIp(httpReq)
            );
            return successResponse("Google sign-in successful", data);
        } catch (IllegalStateException ex) {
            return errorResponse(HttpStatus.SERVICE_UNAVAILABLE, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        } catch (BadCredentialsException ex) {
            return errorResponse(HttpStatus.UNAUTHORIZED, ex.getMessage());
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        }
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@Valid @RequestBody RefreshRequest request, HttpServletRequest httpReq) {
        try {
            Map<String, Object> data = otpService.refreshSession(
                    request.getRefreshToken(),
                    extractDeviceInfo(httpReq),
                    extractClientIp(httpReq)
            );
            return successResponse("Token refreshed successfully", data);
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        } catch (BadCredentialsException ex) {
            return errorResponse(HttpStatus.UNAUTHORIZED, ex.getMessage());
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(Authentication authentication, HttpServletRequest httpReq) {
        String sessionId = null;
        if (authentication != null && authentication.getDetails() instanceof Claims claims) {
            sessionId = claims.get("sid", String.class);
        }
        if (authentication != null) {
            otpService.logoutSession(authentication.getName(), sessionId, extractClientIp(httpReq));
        }
        return successResponse("Logged out successfully", null);
    }

    @PostMapping("/logout-all")
    public ResponseEntity<?> logoutAll(Authentication authentication, HttpServletRequest httpReq) {
        otpService.logoutAllSessions(authentication.getName(), extractClientIp(httpReq));
        return successResponse("All active sessions revoked", null);
    }

    @GetMapping("/sessions")
    public ResponseEntity<?> getSessions(Authentication authentication) {
        return successResponse("Active sessions retrieved", otpService.getActiveSessions(authentication.getName()));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<?> revokeSession(
            @PathVariable String sessionId,
            Authentication authentication,
            HttpServletRequest httpReq) {
        try {
            otpService.revokeSession(authentication.getName(), sessionId, extractClientIp(httpReq));
            return successResponse("Session revoked", null);
        } catch (NoSuchElementException ex) {
            return errorResponse(HttpStatus.NOT_FOUND, ex.getMessage());
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        }
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<?> getMyAuditLogs(Authentication authentication) {
        boolean elevated = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_SUPPORT".equals(a.getAuthority()));
        return successResponse("Audit logs retrieved", otpService.getAuditLogs(authentication.getName(), elevated));
    }

    @GetMapping("/admin/users")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPPORT')")
    public ResponseEntity<?> listUsers() {
        return successResponse("Users fetched", otpService.listUsersAdmin());
    }

    @PostMapping("/admin/users/{mobileNumber}/freeze")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> freezeUser(
            @PathVariable String mobileNumber,
            @RequestParam(value = "freeze", defaultValue = "true") boolean freeze,
            @RequestParam(value = "reason", required = false) String reason,
            Authentication authentication,
            HttpServletRequest httpReq) {
        Map<String, Object> res = otpService.setUserFreezeStatus(
                authentication.getName(), mobileNumber, freeze, reason, extractClientIp(httpReq));
        return successResponse(freeze ? "Account frozen" : "Account unfrozen", res);
    }

    @PostMapping("/internal/verify-mpin")
    public ResponseEntity<?> verifyMpinInternal(
            @RequestHeader(value = "X-Internal-Service-Key", required = false) String serviceKey,
            @Valid @RequestBody InternalMpinVerifyRequest request,
            HttpServletRequest httpReq) {
        if (!isValidInternalKey(serviceKey)) {
            return errorResponse(HttpStatus.FORBIDDEN, "Invalid internal service credential.");
        }
        try {
            Map<String, Object> data = otpService.verifyMpinInternal(
                    request.getMobileNumber(),
                    request.getMpin(),
                    extractClientIp(httpReq)
            );
            return successResponse("MPIN verified", data);
        } catch (SecurityException ex) {
            return errorResponse(HttpStatus.TOO_MANY_REQUESTS, ex.getMessage());
        } catch (AccessDeniedException ex) {
            return errorResponse(HttpStatus.FORBIDDEN, ex.getMessage());
        } catch (BadCredentialsException ex) {
            return errorResponse(HttpStatus.UNAUTHORIZED, ex.getMessage());
        } catch (IllegalStateException | IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @GetMapping("/internal/user-status")
    public ResponseEntity<?> getUserStatusInternal(
            @RequestHeader(value = "X-Internal-Service-Key", required = false) String serviceKey,
            @RequestParam("mobileNumber") String mobileNumber) {
        if (!isValidInternalKey(serviceKey)) {
            return errorResponse(HttpStatus.FORBIDDEN, "Invalid internal service credential.");
        }
        try {
            return successResponse("User status fetched", otpService.getUserStatusInternal(mobileNumber));
        } catch (NoSuchElementException ex) {
            return errorResponse(HttpStatus.NOT_FOUND, ex.getMessage());
        } catch (IllegalArgumentException ex) {
            return errorResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @GetMapping("/internal/session-valid")
    public ResponseEntity<?> isSessionValidInternal(
            @RequestHeader(value = "X-Internal-Service-Key", required = false) String serviceKey,
            @RequestParam("mobileNumber") String mobileNumber,
            @RequestParam(value = "sid", required = false) String sid,
            @RequestParam(value = "ver", required = false) Integer ver) {
        if (!isValidInternalKey(serviceKey)) {
            return errorResponse(HttpStatus.FORBIDDEN, "Invalid internal service credential.");
        }
        boolean valid = otpService.isSessionValidInternal(mobileNumber, sid, ver);
        return successResponse("Session checked", Map.of("valid", valid));
    }

    @GetMapping("/otp/test")
    public ResponseEntity<?> test() {
        return successResponse("Auth Service is running!", null);
    }

    private boolean isValidInternalKey(String supplied) {
        if (internalServiceKey == null || internalServiceKey.isBlank() || supplied == null) {
            return false;
        }
        return MessageDigest.isEqual(
                internalServiceKey.trim().getBytes(StandardCharsets.UTF_8),
                supplied.trim().getBytes(StandardCharsets.UTF_8)
        );
    }

    private String extractClientIp(HttpServletRequest req) {
        String fwd = req.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank()) {
            return fwd.split(",")[0].trim();
        }
        return req.getRemoteAddr();
    }

    private String extractDeviceInfo(HttpServletRequest req) {
        String ua = req.getHeader("User-Agent");
        if (ua == null || ua.isBlank()) return "Unknown Client";
        return ua.length() > 180 ? ua.substring(0, 180) : ua;
    }

    private ResponseEntity<Map<String, Object>> successResponse(String message, Object data) {
        Map<String, Object> response = new HashMap<>();
        response.put("status", "SUCCESS");
        response.put("message", message);
        response.put("data", data);
        return ResponseEntity.ok(response);
    }

    private ResponseEntity<Map<String, Object>> errorResponse(HttpStatus status, String message) {
        Map<String, Object> response = new HashMap<>();
        response.put("status", "ERROR");
        response.put("message", message);
        response.put("data", null);
        return ResponseEntity.status(status).body(response);
    }
}
