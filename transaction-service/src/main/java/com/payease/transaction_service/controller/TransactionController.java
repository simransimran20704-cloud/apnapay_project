package com.payease.transaction_service.controller;

import com.payease.transaction_service.dto.CreateDisputeRequest;
import com.payease.transaction_service.dto.ResolveDisputeRequest;
import com.payease.transaction_service.dto.SendMoneyRequest;
import com.payease.transaction_service.dto.TopUpRequest;
import com.payease.transaction_service.dto.TransactionResponse;
import com.payease.transaction_service.dto.WalletLimitsRequest;
import com.payease.transaction_service.entity.DisputeTicket;
import com.payease.transaction_service.entity.Transaction;
import com.payease.transaction_service.entity.Wallet;
import com.payease.transaction_service.service.TransactionService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/transaction")
public class TransactionController {

    @Autowired
    private TransactionService transactionService;

    @GetMapping("/balance")
    public ResponseEntity<?> getBalance(Authentication authentication) {
        String customerId = authentication.getName();
        BigDecimal balance = transactionService.getBalance(customerId);

        Map<String, Object> response = new HashMap<>();
        response.put("status", "SUCCESS");
        response.put("message", "Balance fetched");
        response.put("data", Map.of(
                "customerId", customerId,
                "balance", balance,
                "currency", "INR"
        ));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/send")
    public ResponseEntity<?> sendMoney(
            Authentication authentication,
            @RequestHeader(value = "X-Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody SendMoneyRequest request) {
        String customerId = authentication.getName();
        Transaction transaction = transactionService.sendMoney(customerId, request, idempotencyKey);

        Map<String, Object> data = new HashMap<>();
        data.put("transactionId", transaction.getId());
        data.put("amount", transaction.getAmount());
        data.put("status", transaction.getStatus());
        data.put("channel", transaction.getChannel());
        data.put("balanceAfter", transaction.getBalanceAfter());
        data.put("riskScore", transaction.getRiskScore());

        Map<String, Object> response = new HashMap<>();
        response.put("status", "SUCCESS");
        response.put("message", "Money sent successfully");
        response.put("data", data);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/wallet/topup")
    public ResponseEntity<?> topUp(
            Authentication authentication,
            @RequestHeader(value = "X-Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody TopUpRequest request) {
        String customerId = authentication.getName();
        Transaction transaction = transactionService.topUp(customerId, request, idempotencyKey);

        Map<String, Object> response = new HashMap<>();
        response.put("status", "SUCCESS");
        response.put("message", "Demo wallet topped up successfully");
        response.put("data", Map.of(
                "transactionId", transaction.getId(),
                "amount", transaction.getAmount(),
                "newBalance", transaction.getBalanceAfter(),
                "channel", transaction.getChannel()
        ));
        return ResponseEntity.ok(response);
    }

    @GetMapping("/history")
    public ResponseEntity<?> getHistory(Authentication authentication) {
        String customerId = authentication.getName();
        List<TransactionResponse> history = transactionService.getTransactionHistory(customerId);

        Map<String, Object> response = new HashMap<>();
        response.put("status", "SUCCESS");
        response.put("message", "Transaction history fetched");
        response.put("data", Map.of(
                "transactions", history,
                "totalTransactions", history.size()
        ));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/refund/{txnId}")
    public ResponseEntity<?> refundTransaction(
            @PathVariable String txnId,
            Authentication authentication) {
        boolean isElevated = authentication.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()) || "ROLE_SUPPORT".equals(a.getAuthority()));
        Transaction refund = transactionService.refundTransaction(authentication.getName(), isElevated, txnId);

        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Transaction refunded successfully",
                "data", Map.of(
                        "refundTransactionId", refund.getId(),
                        "parentTransactionId", refund.getParentTransactionId(),
                        "amount", refund.getAmount(),
                        "status", refund.getStatus()
                )
        ));
    }

    @PostMapping("/admin/wallet/{customerId}/freeze")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> freezeWallet(
            @PathVariable String customerId,
            @RequestParam(value = "freeze", defaultValue = "true") boolean freeze) {
        Wallet wallet = transactionService.setWalletFrozen(customerId, freeze);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", freeze ? "Wallet frozen" : "Wallet unfrozen",
                "data", Map.of("customerId", wallet.getCustomerId(), "frozen", wallet.isFrozen())
        ));
    }

    @GetMapping("/admin/flagged")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPPORT')")
    public ResponseEntity<?> getFlaggedTransactions(
            @RequestParam(value = "minRiskScore", defaultValue = "35") int minRiskScore) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Flagged transactions fetched",
                "data", transactionService.getFlaggedTransactions(minRiskScore)
        ));
    }

    @GetMapping("/limits")
    public ResponseEntity<?> getLimits(Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Wallet limits fetched",
                "data", transactionService.getWalletLimits(authentication.getName())
        ));
    }

    @PutMapping("/limits")
    public ResponseEntity<?> updateLimits(
            Authentication authentication,
            @Valid @RequestBody WalletLimitsRequest request) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Spending limits updated",
                "data", transactionService.updateWalletLimits(authentication.getName(), request)
        ));
    }

    @GetMapping("/disputes")
    public ResponseEntity<?> getMyDisputes(Authentication authentication) {
        List<DisputeTicket> tickets = transactionService.getCustomerDisputes(authentication.getName());
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Dispute tickets fetched",
                "data", tickets
        ));
    }

    @PostMapping("/disputes")
    public ResponseEntity<?> createDispute(
            Authentication authentication,
            @Valid @RequestBody CreateDisputeRequest request) {
        DisputeTicket saved = transactionService.createDispute(authentication.getName(), request);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Dispute ticket logged",
                "data", saved
        ));
    }

    @GetMapping("/admin/disputes")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPPORT')")
    public ResponseEntity<?> getAdminDisputes() {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "All dispute tickets fetched",
                "data", transactionService.getAllDisputesAdmin()
        ));
    }

    @PostMapping("/admin/disputes/{ticketId}/resolve")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPPORT')")
    public ResponseEntity<?> resolveDispute(
            @PathVariable String ticketId,
            @Valid @RequestBody ResolveDisputeRequest request,
            Authentication authentication) {
        DisputeTicket updated = transactionService.resolveDisputeAdmin(authentication.getName(), ticketId, request);
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Dispute ticket updated",
                "data", updated
        ));
    }

    @GetMapping("/test")
    public ResponseEntity<?> test() {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Transaction Service is running!"
        ));
    }
}
