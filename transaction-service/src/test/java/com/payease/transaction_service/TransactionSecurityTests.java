package com.payease.transaction_service;

import com.payease.transaction_service.entity.Wallet;
import com.payease.transaction_service.repository.DisputeTicketRepository;
import com.payease.transaction_service.repository.IdempotencyRepository;
import com.payease.transaction_service.repository.ScratchCardRepository;
import com.payease.transaction_service.repository.SpinRecordRepository;
import com.payease.transaction_service.repository.TransactionRepository;
import com.payease.transaction_service.repository.WalletRepository;
import com.payease.transaction_service.service.AuthVerificationClient;
import jakarta.servlet.Filter;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import javax.crypto.SecretKey;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class TransactionSecurityTests {

    @Autowired private WebApplicationContext context;
    @Autowired private Filter springSecurityFilterChain;
    @Autowired private WalletRepository walletRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private IdempotencyRepository idempotencyRepository;
    @Autowired private DisputeTicketRepository disputeTicketRepository;
    @Autowired private SpinRecordRepository spinRecordRepository;
    @Autowired private ScratchCardRepository scratchCardRepository;

    @MockitoBean private AuthVerificationClient authVerificationClient;

    @Value("${jwt.secret}")
    private String jwtSecret;

    private MockMvc mockMvc;
    private String tokenA;
    private String tokenB;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(springSecurityFilterChain)
                .build();
        idempotencyRepository.deleteAll();
        scratchCardRepository.deleteAll();
        spinRecordRepository.deleteAll();
        disputeTicketRepository.deleteAll();
        transactionRepository.deleteAll();
        walletRepository.deleteAll();

        Wallet wA = new Wallet();
        wA.setCustomerId("9876543210");
        wA.setBalance(new BigDecimal("10000.00"));
        walletRepository.save(wA);

        Wallet wB = new Wallet();
        wB.setCustomerId("9123456789");
        wB.setBalance(new BigDecimal("5000.00"));
        walletRepository.save(wB);

        doNothing().when(authVerificationClient).verifyMpinOrThrow(anyString(), anyString());
        doNothing().when(authVerificationClient).ensureActiveReceiverOrThrow(anyString());

        tokenA = signJwt("9876543210", "USER", "ACCESS");
        tokenB = signJwt("9123456789", "USER", "ACCESS");
    }

    @Test
    void rejectsUnauthorizedCallsAndIgnoresSpoofedCustomerHeader() throws Exception {
        mockMvc.perform(get("/transaction/balance"))
                .andExpect(status().isUnauthorized());

        String setupToken = signJwt("9876543210", "USER", "MPIN_SETUP");
        mockMvc.perform(get("/transaction/balance")
                        .header("Authorization", "Bearer " + setupToken))
                .andExpect(status().isUnauthorized());

        // Even with X-Customer-Id: 9123456789, JWT sub (9876543210) is enforced
        mockMvc.perform(get("/transaction/balance")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Customer-Id", "9123456789"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.customerId").value("9876543210"))
                .andExpect(jsonPath("$.data.balance").value(10000.0));
    }

    @Test
    void preventsDuplicatePaymentWithIdempotencyKeyAndRejectsPayloadMismatch() throws Exception {
        String body = "{\"toMobile\":\"9123456789\",\"amount\":1500,\"mpin\":\"1234\",\"remarks\":\"Lunch\"}";

        MvcResult first = mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Idempotency-Key", "idemp-fixed-001")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andReturn();
        String txn1 = extractField(first.getResponse().getContentAsString(), "transactionId");

        // Same key + same payload returns original transaction without second debit
        MvcResult retry = mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Idempotency-Key", "idemp-fixed-001")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andReturn();
        String txn2 = extractField(retry.getResponse().getContentAsString(), "transactionId");
        assertEquals(txn1, txn2);
        assertEquals(0, new BigDecimal("8500.00").compareTo(walletRepository.findByCustomerId("9876543210").orElseThrow().getBalance()));

        // Same key + different amount rejected with 409 Conflict
        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .header("X-Idempotency-Key", "idemp-fixed-001")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9123456789\",\"amount\":2500,\"mpin\":\"1234\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void concurrentBidirectionalTransfersPreserveTotalBalanceWithoutDeadlockOrNegative() throws Exception {
        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch latch = new CountDownLatch(1);
        List<Future<Integer>> results = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final boolean aToB = (i % 2 == 0);
            final String jwt = aToB ? tokenA : tokenB;
            final String target = aToB ? "9123456789" : "9876543210";
            results.add(pool.submit(() -> {
                latch.await();
                return mockMvc.perform(post("/transaction/send")
                                .header("Authorization", "Bearer " + jwt)
                                .header("X-Idempotency-Key", UUID.randomUUID().toString())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"toMobile\":\"" + target + "\",\"amount\":500,\"mpin\":\"1234\"}"))
                        .andReturn().getResponse().getStatus();
            }));
        }

        latch.countDown();
        for (Future<Integer> f : results) {
            assertEquals(200, f.get(15, TimeUnit.SECONDS));
        }
        pool.shutdown();

        BigDecimal balA = walletRepository.findByCustomerId("9876543210").orElseThrow().getBalance();
        BigDecimal balB = walletRepository.findByCustomerId("9123456789").orElseThrow().getBalance();
        assertTrue(balA.compareTo(BigDecimal.ZERO) >= 0);
        assertTrue(balB.compareTo(BigDecimal.ZERO) >= 0);
        assertEquals(0, new BigDecimal("15000.00").compareTo(balA.add(balB)));
    }

    @Test
    void enforcesInsufficientBalanceLimitsSelfTransferReceiverStatusAndMpin() throws Exception {
        // Insufficient balance
        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9123456789\",\"amount\":50000,\"mpin\":\"1234\"}"))
                .andExpect(status().isBadRequest());

        // Over per-transaction limit (> 100,000)
        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9123456789\",\"amount\":150000,\"mpin\":\"1234\"}"))
                .andExpect(status().isBadRequest());

        // Self transfer blocked
        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9876543210\",\"amount\":100,\"mpin\":\"1234\"}"))
                .andExpect(status().isBadRequest());

        // Invalid MPIN returns 401
        doThrow(new BadCredentialsException("Invalid MPIN"))
                .when(authVerificationClient).verifyMpinOrThrow("9876543210", "9999");
        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9123456789\",\"amount\":100,\"mpin\":\"9999\"}"))
                .andExpect(status().isUnauthorized());

        // Inactive receiver returns 403
        doThrow(new AccessDeniedException("Receiver inactive"))
                .when(authVerificationClient).ensureActiveReceiverOrThrow("9000000000");
        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9000000000\",\"amount\":100,\"mpin\":\"1234\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void refundsTransferAtomicallyAndPreventsDoubleRefund() throws Exception {
        MvcResult sendRes = mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9123456789\",\"amount\":1000,\"mpin\":\"1234\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String txnId = extractField(sendRes.getResponse().getContentAsString(), "transactionId");

        // Receiver refunds sender
        mockMvc.perform(post("/transaction/refund/" + txnId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk());

        assertEquals(0, new BigDecimal("10000.00").compareTo(walletRepository.findByCustomerId("9876543210").orElseThrow().getBalance()));
        assertEquals(0, new BigDecimal("5000.00").compareTo(walletRepository.findByCustomerId("9123456789").orElseThrow().getBalance()));

        // Double refund rejected with 409
        mockMvc.perform(post("/transaction/refund/" + txnId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isConflict());
    }

    @Test
    void enforcesRevokedSessionsDisputesAndCustomLimits() throws Exception {
        // 1. Revoked session id rejected with 401
        when(authVerificationClient.isSessionValid("9876543210", "revoked-sid", null)).thenReturn(false);
        SecretKey key = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        String revokedJwt = Jwts.builder()
                .subject("9876543210")
                .claim("role", "USER")
                .claim("scope", "ACCESS")
                .claim("sid", "revoked-sid")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 600_000))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
        mockMvc.perform(get("/transaction/balance")
                        .header("Authorization", "Bearer " + revokedJwt))
                .andExpect(status().isUnauthorized());

        // 2. Custom daily limit & monthly budget enforced
        mockMvc.perform(put("/transaction/limits")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":500.00,\"monthlyBudget\":8000.00}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.dailyLimit").value(500.0));

        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9123456789\",\"amount\":600,\"mpin\":\"1234\"}"))
                .andExpect(status().isBadRequest());

        // 3. Dispute creation and RBAC resolution
        MvcResult createDisputeRes = mockMvc.perform(post("/transaction/disputes")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"category\":\"Debited but not received\",\"description\":\"Test complaint details here\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String ticketId = extractField(createDisputeRes.getResponse().getContentAsString(), "id");

        mockMvc.perform(get("/transaction/disputes")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].id").value(ticketId));

        // Regular user cannot resolve admin disputes -> 403
        mockMvc.perform(post("/transaction/admin/disputes/" + ticketId + "/resolve")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"RESOLVED\",\"resolutionNote\":\"Done\"}"))
                .andExpect(status().isForbidden());

        // Admin can resolve dispute -> 200
        String adminToken = signJwt("9876500003", "ADMIN", "ACCESS");
        mockMvc.perform(post("/transaction/admin/disputes/" + ticketId + "/resolve")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"RESOLVED\",\"resolutionNote\":\"Verified and resolved\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("RESOLVED"));
    }

    @Test
    void enforcesDailySpinLimitAndScratchCardOwnershipAndDoubleReveal() throws Exception {
        // 1. Check initial spin status -> canSpinToday = true
        mockMvc.perform(get("/transaction/rewards/spin/status")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canSpinToday").value(true));

        // 2. First spin succeeds
        mockMvc.perform(post("/transaction/rewards/spin")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.record.id").exists());

        // 3. Second spin same day rejected with 409 Conflict
        mockMvc.perform(post("/transaction/rewards/spin")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isConflict());

        // 4. Eligible transfer (>= INR 50) mints an unscratched card whose prize is hidden until revealed
        mockMvc.perform(post("/transaction/send")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toMobile\":\"9123456789\",\"amount\":200,\"mpin\":\"1234\"}"))
                .andExpect(status().isOk());

        MvcResult listRes = mockMvc.perform(get("/transaction/rewards/scratch")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unscratchedCount").value(1))
                .andExpect(jsonPath("$.data.cards[0].rewardType").value("LOCKED"))
                .andReturn();
        String cardId = extractField(listRes.getResponse().getContentAsString(), "id");

        // Another user cannot reveal A's scratch card -> 403
        mockMvc.perform(post("/transaction/rewards/scratch/" + cardId + "/reveal")
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isForbidden());

        // Owner reveals card -> 200
        mockMvc.perform(post("/transaction/rewards/scratch/" + cardId + "/reveal")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.scratched").value(true));

        // Double reveal rejected -> 409
        mockMvc.perform(post("/transaction/rewards/scratch/" + cardId + "/reveal")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isConflict());
    }

    private String signJwt(String subject, String role, String scope) {
        SecretKey key = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
                .subject(subject)
                .claim("role", role)
                .claim("scope", scope)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 600_000))
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    private String extractField(String json, String field) {
        Matcher m = Pattern.compile("\"" + field + "\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        return m.find() ? m.group(1) : null;
    }
}
