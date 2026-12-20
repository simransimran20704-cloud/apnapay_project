package com.payease.customer_service.controller;

import com.payease.customer_service.dto.CustomerRequest;
import com.payease.customer_service.dto.CustomerResponse;
import com.payease.customer_service.service.CustomerService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/customer")
public class CustomerController {

    @Autowired
    private CustomerService customerService;

    @Value("${internal.service.key:}")
    private String internalServiceKey;

    @PostMapping("/register")
    public ResponseEntity<?> registerCustomer(@RequestBody CustomerRequest request) {
        CustomerResponse customer = customerService.registerCustomer(request);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Customer registered successfully. Please verify OTP.",
                "data", customer
        ));
    }

    @GetMapping("/profile")
    public ResponseEntity<?> getProfile(
            @RequestHeader(value = "X-Customer-Id", required = false) String requestedId,
            Authentication authentication) {
        String authenticatedId = authentication.getName();
        boolean isElevated = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_SUPPORT".equals(a.getAuthority()));

        if (requestedId != null && !requestedId.isBlank() && !requestedId.trim().equalsIgnoreCase(authenticatedId) && !isElevated) {
            throw new AccessDeniedException("You cannot access another customer's profile.");
        }

        String targetMobile = (isElevated && requestedId != null && !requestedId.isBlank())
                ? requestedId.trim()
                : authenticatedId;

        CustomerResponse customer = customerService.getProfile(targetMobile);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Profile fetched",
                "data", customer
        ));
    }

    @GetMapping("/by-email")
    public ResponseEntity<?> getProfileByEmail(
            @RequestHeader(value = "X-Internal-Service-Key", required = false) String serviceKey,
            @RequestParam("email") String email,
            Authentication authentication) {
        boolean isInternal = isValidInternalKey(serviceKey);
        boolean isElevated = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_SUPPORT".equals(a.getAuthority()));

        if (!isInternal && !isElevated) {
            Map<String, Object> err = new HashMap<>();
            err.put("status", "ERROR");
            err.put("message", "Access denied. Internal service credential or Admin role required.");
            err.put("data", null);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(err);
        }

        CustomerResponse customer = customerService.getProfileByEmail(email);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Customer found",
                "data", customer
        ));
    }

    @PostMapping("/internal/sync-google")
    public ResponseEntity<?> syncGoogleProfile(
            @RequestHeader(value = "X-Internal-Service-Key", required = false) String serviceKey,
            @RequestBody Map<String, String> payload) {
        if (!isValidInternalKey(serviceKey)) {
            Map<String, Object> err = new HashMap<>();
            err.put("status", "ERROR");
            err.put("message", "Access denied. Internal service credential required.");
            err.put("data", null);
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(err);
        }
        String email = payload != null ? payload.get("email") : null;
        String name = payload != null ? payload.get("name") : null;
        String mobile = payload != null ? payload.get("mobile") : null;
        CustomerResponse customer = customerService.syncGoogleCustomer(email, name, mobile);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Google customer profile synced",
                "data", customer
        ));
    }

    @PostMapping("/admin/{mobile}/block")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> setBlocked(
            @PathVariable String mobile,
            @RequestParam(value = "blocked", defaultValue = "true") boolean blocked) {
        CustomerResponse updated = customerService.setBlockedStatus(mobile, blocked);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", blocked ? "Customer blocked" : "Customer unblocked",
                "data", updated
        ));
    }

    @GetMapping("/test")
    public ResponseEntity<?> test() {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Customer Service is running!"
        ));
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
}
