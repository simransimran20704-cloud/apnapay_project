package com.payease.transaction_service;

import com.payease.transaction_service.dto.SendMoneyRequest;
import com.payease.transaction_service.entity.Transaction;
import com.payease.transaction_service.entity.Wallet;
import com.payease.transaction_service.repository.IdempotencyRepository;
import com.payease.transaction_service.repository.TransactionRepository;
import com.payease.transaction_service.repository.WalletRepository;
import com.payease.transaction_service.service.AuthVerificationClient;
import com.payease.transaction_service.service.TransactionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@SpringBootTest
class IdempotencyAndFailClosedTests {

    @Autowired private TransactionService transactionService;
    @Autowired private WalletRepository walletRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private IdempotencyRepository idempotencyRepository;

    @MockitoBean private AuthVerificationClient authVerificationClient;

    @BeforeEach
    void setup() {
        idempotencyRepository.deleteAll();
        transactionRepository.deleteAll();
        walletRepository.deleteAll();

        Wallet wA = new Wallet();
        wA.setCustomerId("9876543210");
        wA.setBalance(new BigDecimal("1000.00"));
        walletRepository.save(wA);

        Wallet wB = new Wallet();
        wB.setCustomerId("9123456789");
        wB.setBalance(BigDecimal.ZERO);
        walletRepository.save(wB);

        doNothing().when(authVerificationClient).verifyMpinOrThrow(anyString(), anyString());
        doNothing().when(authVerificationClient).ensureActiveReceiverOrThrow(anyString());
    }

    @Test
    void sessionValidationFailsClosedWhenInternalKeyIsBlank() {
        AuthVerificationClient realClient = new AuthVerificationClient();
        ReflectionTestUtils.setField(realClient, "internalServiceKey", "");
        assertFalse(realClient.isSessionValid("9876543210", "sid-123", 0));
    }

    @Test
    void completedIdempotencyReplaySkipsAuthMpinVerification() {
        SendMoneyRequest req = new SendMoneyRequest();
        req.setToMobile("9123456789");
        req.setAmount(new BigDecimal("100.00"));
        req.setMpin("1234");
        req.setRemarks("Idemp Check");

        Transaction first = transactionService.sendMoney("9876543210", req, "replay-key-01");
        Transaction replay = transactionService.sendMoney("9876543210", req, "replay-key-01");

        assertEquals(first.getId(), replay.getId());
        verify(authVerificationClient, times(1)).verifyMpinOrThrow("9876543210", "1234");
        verify(authVerificationClient, times(1)).ensureActiveReceiverOrThrow("9123456789");
    }
}
