package com.payease.transaction_service.service;

import com.payease.transaction_service.dto.CreateDisputeRequest;
import com.payease.transaction_service.dto.ResolveDisputeRequest;
import com.payease.transaction_service.dto.SendMoneyRequest;
import com.payease.transaction_service.dto.TopUpRequest;
import com.payease.transaction_service.dto.TransactionResponse;
import com.payease.transaction_service.dto.WalletLimitsRequest;
import com.payease.transaction_service.entity.DisputeTicket;
import com.payease.transaction_service.entity.IdempotencyRecord;
import com.payease.transaction_service.entity.Transaction;
import com.payease.transaction_service.entity.Wallet;
import com.payease.transaction_service.exception.ConflictException;
import com.payease.transaction_service.repository.DisputeTicketRepository;
import com.payease.transaction_service.repository.IdempotencyRepository;
import com.payease.transaction_service.repository.TransactionRepository;
import com.payease.transaction_service.repository.WalletRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class TransactionService {

    private static final Pattern INDIAN_MOBILE_PATTERN = Pattern.compile("^[6-9]\\d{9}$");

    @Autowired private WalletRepository walletRepository;
    @Autowired private TransactionRepository transactionRepository;
    @Autowired private IdempotencyRepository idempotencyRepository;
    @Autowired private DisputeTicketRepository disputeTicketRepository;
    @Autowired private AuthVerificationClient authVerificationClient;
    @Autowired private RewardService rewardService;

    @Value("${wallet.transfer.min-amount:1.00}")
    private BigDecimal minTransferAmount;

    @Value("${wallet.transfer.max-amount:100000.00}")
    private BigDecimal maxTransferAmount;

    @Value("${wallet.transfer.daily-limit:200000.00}")
    private BigDecimal dailyTransferLimit;

    @Value("${wallet.topup.max-amount:50000.00}")
    private BigDecimal maxTopUpAmount;

    @Value("${wallet.topup.daily-limit:200000.00}")
    private BigDecimal dailyTopUpLimit;

    public BigDecimal getBalance(String customerId) {
        Wallet wallet = walletRepository.findByCustomerId(customerId)
                .orElseGet(() -> createWallet(customerId));
        return wallet.getBalance();
    }

    @Transactional(rollbackFor = Exception.class)
    public Transaction sendMoney(String fromCustomerId, SendMoneyRequest request, String idempotencyKey) {
        if (fromCustomerId == null || fromCustomerId.isBlank()) {
            throw new AccessDeniedException("Authenticated sender identity is required.");
        }
        if (request == null || request.getAmount() == null) {
            throw new IllegalArgumentException("Transfer amount is required.");
        }

        BigDecimal amount = request.getAmount();
        if (amount.compareTo(minTransferAmount) < 0) {
            throw new IllegalArgumentException("Minimum transfer amount is INR " + minTransferAmount + ".");
        }
        if (amount.compareTo(maxTransferAmount) > 0) {
            throw new IllegalArgumentException("Maximum transfer amount per transaction is INR " + maxTransferAmount + ".");
        }

        String toTarget = request.getToMobile() == null ? "" : request.getToMobile().trim();
        if (toTarget.isEmpty()) {
            throw new IllegalArgumentException("Recipient is required.");
        }

        String channel = resolveChannel(toTarget, request.getTransferType());
        if ("P2P".equals(channel)) {
            if (!INDIAN_MOBILE_PATTERN.matcher(toTarget).matches()) {
                throw new IllegalArgumentException("Recipient mobile number must be a valid 10-digit Indian mobile number.");
            }
            if (fromCustomerId.equals(toTarget)) {
                throw new IllegalArgumentException("Cannot transfer funds to your own account.");
            }
        }

        // 1. Check existing idempotency record BEFORE hitting auth-service (avoids wasted MPIN checks on retries)
        String scopedKey = null;
        IdempotencyRecord idempRecord = null;
        String requestHash = sha256(fromCustomerId + "|" + toTarget + "|" + amount.stripTrailingZeros().toPlainString() + "|" + channel);

        if (idempotencyKey != null && !idempotencyKey.trim().isEmpty()) {
            scopedKey = fromCustomerId + ":" + idempotencyKey.trim();
            Optional<IdempotencyRecord> existingOpt = idempotencyRepository.findById(scopedKey);
            if (existingOpt.isPresent()) {
                IdempotencyRecord existing = existingOpt.get();
                if (existing.getRequestHash() != null && !existing.getRequestHash().equals(requestHash)) {
                    throw new ConflictException("Idempotency key was already used for a different payment request.");
                }
                if ("IN_PROGRESS".equals(existing.getStatus())) {
                    throw new ConflictException("A transfer with this idempotency key is already in progress.");
                }
                if ("COMPLETED".equals(existing.getStatus()) && existing.getTransactionId() != null) {
                    return transactionRepository.findById(existing.getTransactionId())
                            .orElseThrow(() -> new ConflictException("Previous transaction record not found."));
                }
            }
        }

        // 2. Server-side MPIN & sender status verification via auth-service
        authVerificationClient.verifyMpinOrThrow(fromCustomerId, request.getMpin());

        // 3. For P2P, confirm receiver exists and is active
        if ("P2P".equals(channel)) {
            authVerificationClient.ensureActiveReceiverOrThrow(toTarget);
        }

        // 4. Reserve idempotency slot before touching balances
        if (scopedKey != null) {
            try {
                idempRecord = idempotencyRepository.saveAndFlush(
                        new IdempotencyRecord(scopedKey, fromCustomerId, null, "IN_PROGRESS", requestHash, null)
                );
            } catch (DataIntegrityViolationException ex) {
                throw new ConflictException("Duplicate concurrent payment request rejected.");
            }
        }

        // 4. Enforce cumulative daily transfer limit
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        BigDecimal spentToday = transactionRepository.sumSuccessfulDebitsSince(fromCustomerId, startOfDay);
        if (spentToday.add(amount).compareTo(dailyTransferLimit) > 0) {
            throw new IllegalStateException("Daily transfer limit of INR " + dailyTransferLimit + " exceeded.");
        }

        // 5. Acquire pessimistic locks in deterministic order to prevent MySQL deadlocks
        Wallet senderWallet;
        Wallet receiverWallet = null;
        if ("P2P".equals(channel)) {
            boolean senderFirst = fromCustomerId.compareTo(toTarget) <= 0;
            String firstId = senderFirst ? fromCustomerId : toTarget;
            String secondId = senderFirst ? toTarget : fromCustomerId;

            Wallet firstWallet = getOrCreateForUpdate(firstId);
            Wallet secondWallet = getOrCreateForUpdate(secondId);

            senderWallet = senderFirst ? firstWallet : secondWallet;
            receiverWallet = senderFirst ? secondWallet : firstWallet;
        } else {
            senderWallet = getOrCreateForUpdate(fromCustomerId);
        }

        // Enforce user-configured daily limit if lower than platform ceiling
        BigDecimal effectiveDailyLimit = senderWallet.getDailyLimit() != null
                ? senderWallet.getDailyLimit().min(dailyTransferLimit)
                : dailyTransferLimit;
        if (spentToday.add(amount).compareTo(effectiveDailyLimit) > 0) {
            throw new IllegalStateException("Your daily transfer limit of INR " + effectiveDailyLimit + " is exceeded.");
        }

        if (senderWallet.isFrozen()) {
            throw new AccessDeniedException("Your wallet is frozen. Outgoing transfers are blocked.");
        }
        if (receiverWallet != null && receiverWallet.isFrozen()) {
            throw new AccessDeniedException("Receiver wallet is frozen and cannot accept funds.");
        }
        if (senderWallet.getBalance().compareTo(amount) < 0) {
            throw new IllegalStateException("Insufficient wallet balance. Please add money first.");
        }

        // 6. Atomically debit sender & credit receiver (for P2P)
        BigDecimal newSenderBalance = senderWallet.getBalance().subtract(amount);
        senderWallet.setBalance(newSenderBalance);
        senderWallet.setUpdatedAt(LocalDateTime.now());
        walletRepository.save(senderWallet);

        if (receiverWallet != null) {
            receiverWallet.setBalance(receiverWallet.getBalance().add(amount));
            receiverWallet.setUpdatedAt(LocalDateTime.now());
            walletRepository.save(receiverWallet);
        }

        // 7. Compute explainable velocity / anomaly risk score
        RiskAssessment risk = evaluateRisk(fromCustomerId, amount);

        // 8. Persist immutable ledger entry
        Transaction transaction = new Transaction();
        transaction.setId("TXN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        transaction.setSenderId(fromCustomerId);
        transaction.setReceiverId(toTarget);
        transaction.setAmount(amount);
        transaction.setType("DEBIT");
        transaction.setStatus("SUCCESS");
        transaction.setChannel(channel);
        transaction.setBalanceAfter(newSenderBalance);
        transaction.setRiskScore(risk.score());
        transaction.setRiskFlags(risk.flags());
        transaction.setRemarks(request.getRemarks() != null && !request.getRemarks().isBlank()
                ? request.getRemarks().trim()
                : "ApnyPay Transfer");

        Transaction savedTx = transactionRepository.save(transaction);

        if (idempRecord != null) {
            idempRecord.setTransactionId(savedTx.getId());
            idempRecord.setStatus("COMPLETED");
            idempRecord.setResponseBody("SUCCESS");
            idempotencyRepository.save(idempRecord);
        }

        rewardService.mintScratchCardIfEligible(fromCustomerId, savedTx);

        return savedTx;
    }

    public Transaction sendMoney(String fromCustomerId, SendMoneyRequest request) {
        return sendMoney(fromCustomerId, request, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public Transaction topUp(String customerId, TopUpRequest request, String idempotencyKey) {
        if (customerId == null || customerId.isBlank()) {
            throw new AccessDeniedException("Authenticated user identity is required.");
        }
        if (request == null || request.getAmount() == null) {
            throw new IllegalArgumentException("Top-up amount is required.");
        }
        BigDecimal amount = request.getAmount();
        if (amount.compareTo(minTransferAmount) < 0) {
            throw new IllegalArgumentException("Minimum top-up amount is INR " + minTransferAmount + ".");
        }
        if (amount.compareTo(maxTopUpAmount) > 0) {
            throw new IllegalArgumentException("Maximum top-up per transaction is INR " + maxTopUpAmount + ".");
        }

        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        BigDecimal toppedToday = transactionRepository.sumSuccessfulTopUpsSince(customerId, startOfDay);
        if (toppedToday.add(amount).compareTo(dailyTopUpLimit) > 0) {
            throw new IllegalStateException("Daily top-up limit of INR " + dailyTopUpLimit + " exceeded.");
        }

        IdempotencyRecord idempRecord = null;
        String requestHash = sha256("TOPUP|" + customerId + "|" + amount.stripTrailingZeros().toPlainString());
        if (idempotencyKey != null && !idempotencyKey.trim().isEmpty()) {
            String scopedKey = customerId + ":TOPUP:" + idempotencyKey.trim();
            Optional<IdempotencyRecord> existingOpt = idempotencyRepository.findById(scopedKey);
            if (existingOpt.isPresent()) {
                IdempotencyRecord existing = existingOpt.get();
                if (existing.getRequestHash() != null && !existing.getRequestHash().equals(requestHash)) {
                    throw new ConflictException("Idempotency key already used for a different top-up amount.");
                }
                if ("COMPLETED".equals(existing.getStatus()) && existing.getTransactionId() != null) {
                    return transactionRepository.findById(existing.getTransactionId())
                            .orElseThrow(() -> new ConflictException("Previous top-up record not found."));
                }
                throw new ConflictException("Top-up request already in progress.");
            }
            try {
                idempRecord = idempotencyRepository.saveAndFlush(
                        new IdempotencyRecord(scopedKey, customerId, null, "IN_PROGRESS", requestHash, null)
                );
            } catch (DataIntegrityViolationException ex) {
                throw new ConflictException("Duplicate top-up request rejected.");
            }
        }

        Wallet wallet = getOrCreateForUpdate(customerId);
        if (wallet.isFrozen()) {
            throw new AccessDeniedException("Wallet is frozen.");
        }

        BigDecimal newBalance = wallet.getBalance().add(amount);
        wallet.setBalance(newBalance);
        wallet.setUpdatedAt(LocalDateTime.now());
        walletRepository.save(wallet);

        String sourceLabel = (request.getSource() != null && !request.getSource().isBlank())
                ? request.getSource().trim()
                : "Demo Sandbox Bank";

        Transaction transaction = new Transaction();
        transaction.setId("TXN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        transaction.setSenderId("DEMO_BANK_SANDBOX");
        transaction.setReceiverId(customerId);
        transaction.setAmount(amount);
        transaction.setType("CREDIT");
        transaction.setStatus("SUCCESS");
        transaction.setChannel("DEMO_TOPUP");
        transaction.setBalanceAfter(newBalance);
        transaction.setRiskScore(0);
        transaction.setRiskFlags("DEMO_SANDBOX_TOPUP");
        transaction.setRemarks("Simulated Demo Top-up via " + sourceLabel);

        Transaction saved = transactionRepository.save(transaction);
        if (idempRecord != null) {
            idempRecord.setTransactionId(saved.getId());
            idempRecord.setStatus("COMPLETED");
            idempRecord.setResponseBody("SUCCESS");
            idempotencyRepository.save(idempRecord);
        }
        rewardService.mintScratchCardIfEligible(customerId, saved);
        return saved;
    }

    @Transactional(rollbackFor = Exception.class)
    public Transaction refundTransaction(String actorCustomerId, boolean isElevatedRole, String txnId) {
        Transaction orig = transactionRepository.findById(txnId)
                .orElseThrow(() -> new NoSuchElementException("Transaction not found."));

        if (!isElevatedRole && !actorCustomerId.equals(orig.getReceiverId())) {
            throw new AccessDeniedException("Only the receiving user or an admin/support officer can refund this transfer.");
        }
        if (!"P2P".equalsIgnoreCase(orig.getChannel()) || !"SUCCESS".equalsIgnoreCase(orig.getStatus())) {
            throw new IllegalStateException("Only successful P2P wallet transfers can be refunded.");
        }
        if (orig.isRefunded()) {
            throw new ConflictException("This transaction has already been refunded.");
        }

        String senderId = orig.getSenderId();
        String receiverId = orig.getReceiverId();
        boolean firstIsSender = senderId.compareTo(receiverId) <= 0;
        Wallet first = getOrCreateForUpdate(firstIsSender ? senderId : receiverId);
        Wallet second = getOrCreateForUpdate(firstIsSender ? receiverId : senderId);

        Wallet senderWallet = firstIsSender ? first : second;
        Wallet receiverWallet = firstIsSender ? second : first;

        if (receiverWallet.getBalance().compareTo(orig.getAmount()) < 0) {
            throw new IllegalStateException("Receiver wallet has insufficient funds to execute refund.");
        }

        receiverWallet.setBalance(receiverWallet.getBalance().subtract(orig.getAmount()));
        receiverWallet.setUpdatedAt(LocalDateTime.now());
        senderWallet.setBalance(senderWallet.getBalance().add(orig.getAmount()));
        senderWallet.setUpdatedAt(LocalDateTime.now());

        walletRepository.save(receiverWallet);
        walletRepository.save(senderWallet);

        orig.setRefunded(true);
        transactionRepository.save(orig);

        Transaction refundTx = new Transaction();
        refundTx.setId("REF-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        refundTx.setSenderId(receiverId);
        refundTx.setReceiverId(senderId);
        refundTx.setAmount(orig.getAmount());
        refundTx.setType("CREDIT");
        refundTx.setStatus("SUCCESS");
        refundTx.setChannel("REFUND");
        refundTx.setParentTransactionId(orig.getId());
        refundTx.setBalanceAfter(senderWallet.getBalance());
        refundTx.setRemarks("Refund for " + orig.getId());
        return transactionRepository.save(refundTx);
    }

    @Transactional
    public Wallet setWalletFrozen(String targetCustomerId, boolean frozen) {
        Wallet w = getOrCreateForUpdate(targetCustomerId);
        w.setFrozen(frozen);
        w.setUpdatedAt(LocalDateTime.now());
        return walletRepository.save(w);
    }

    public List<Transaction> getFlaggedTransactions(int minRiskScore) {
        return transactionRepository.findTop50ByRiskScoreGreaterThanEqualOrderByCreatedAtDesc(minRiskScore);
    }

    public Map<String, Object> getWalletLimits(String customerId) {
        Wallet w = walletRepository.findByCustomerId(customerId).orElseGet(() -> createWallet(customerId));
        BigDecimal effectiveDaily = w.getDailyLimit() != null
                ? w.getDailyLimit().min(dailyTransferLimit)
                : dailyTransferLimit;
        BigDecimal monthlyBudget = w.getMonthlyBudget() != null
                ? w.getMonthlyBudget()
                : new BigDecimal("15000.00");
        BigDecimal spentToday = transactionRepository.sumSuccessfulDebitsSince(
                customerId, LocalDate.now().atStartOfDay());

        Map<String, Object> data = new HashMap<>();
        data.put("dailyLimit", effectiveDaily);
        data.put("platformMaxDailyLimit", dailyTransferLimit);
        data.put("monthlyBudget", monthlyBudget);
        data.put("spentToday", spentToday);
        return data;
    }

    @Transactional
    public Map<String, Object> updateWalletLimits(String customerId, WalletLimitsRequest req) {
        Wallet w = getOrCreateForUpdate(customerId);
        if (req.getDailyLimit() != null) {
            if (req.getDailyLimit().compareTo(dailyTransferLimit) > 0) {
                throw new IllegalArgumentException("Daily limit cannot exceed platform cap of INR " + dailyTransferLimit + ".");
            }
            w.setDailyLimit(req.getDailyLimit());
        }
        if (req.getMonthlyBudget() != null) {
            w.setMonthlyBudget(req.getMonthlyBudget());
        }
        w.setUpdatedAt(LocalDateTime.now());
        walletRepository.save(w);
        return getWalletLimits(customerId);
    }

    @Transactional
    public DisputeTicket createDispute(String customerId, CreateDisputeRequest req) {
        String txnId = req.getTransactionId() != null ? req.getTransactionId().trim() : "";
        if (!txnId.isEmpty()) {
            Transaction tx = transactionRepository.findById(txnId)
                    .orElseThrow(() -> new NoSuchElementException("Transaction ID " + txnId + " not found."));
            if (!customerId.equals(tx.getSenderId()) && !customerId.equals(tx.getReceiverId())) {
                throw new AccessDeniedException("You can only raise disputes for your own transactions.");
            }
        }
        DisputeTicket ticket = new DisputeTicket();
        ticket.setId("TKT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        ticket.setCustomerId(customerId);
        ticket.setTransactionId(txnId.isEmpty() ? null : txnId);
        ticket.setCategory(req.getCategory().trim());
        ticket.setDescription(req.getDescription().trim());
        ticket.setStatus("OPEN");
        ticket.setCreatedAt(LocalDateTime.now());
        ticket.setUpdatedAt(LocalDateTime.now());
        return disputeTicketRepository.save(ticket);
    }

    public List<DisputeTicket> getCustomerDisputes(String customerId) {
        return disputeTicketRepository.findByCustomerIdOrderByCreatedAtDesc(customerId);
    }

    public List<DisputeTicket> getAllDisputesAdmin() {
        return disputeTicketRepository.findTop50ByOrderByCreatedAtDesc();
    }

    @Transactional
    public DisputeTicket resolveDisputeAdmin(String actorId, String ticketId, ResolveDisputeRequest req) {
        DisputeTicket ticket = disputeTicketRepository.findById(ticketId)
                .orElseThrow(() -> new NoSuchElementException("Dispute ticket not found."));
        ticket.setStatus(req.getStatus().trim().toUpperCase());
        if (req.getResolutionNote() != null && !req.getResolutionNote().isBlank()) {
            ticket.setResolutionNote(req.getResolutionNote().trim());
        }
        ticket.setResolvedBy(actorId);
        ticket.setUpdatedAt(LocalDateTime.now());
        return disputeTicketRepository.save(ticket);
    }

    public List<TransactionResponse> getTransactionHistory(String customerId) {
        List<Transaction> transactions = transactionRepository
                .findBySenderIdOrReceiverIdOrderByCreatedAtDesc(customerId, customerId);

        return transactions.stream().map(t -> {
            TransactionResponse res = new TransactionResponse();
            res.setTransactionId(t.getId());
            res.setAmount(t.getAmount());
            res.setStatus(t.getStatus());
            res.setChannel(t.getChannel());
            res.setRiskScore(t.getRiskScore());
            res.setRefunded(t.isRefunded());
            res.setRemarks(t.getRemarks());
            res.setTimestamp(t.getCreatedAt());

            if (t.getSenderId().equals(customerId)) {
                res.setType("DEBIT");
                res.setWith(t.getReceiverId());
            } else {
                res.setType("CREDIT");
                res.setWith(t.getSenderId());
            }

            return res;
        }).collect(Collectors.toList());
    }

    private Wallet getOrCreateForUpdate(String customerId) {
        Optional<Wallet> existing = walletRepository.findByCustomerIdForUpdate(customerId);
        if (existing.isPresent()) {
            return existing.get();
        }
        try {
            walletRepository.saveAndFlush(createWallet(customerId));
        } catch (DataIntegrityViolationException ignored) {
            // Concurrent insert created the wallet row; lock it below
        }
        return walletRepository.findByCustomerIdForUpdate(customerId)
                .orElseThrow(() -> new IllegalStateException("Unable to lock wallet for " + customerId));
    }

    private Wallet createWallet(String customerId) {
        Wallet w = new Wallet();
        w.setCustomerId(customerId);
        w.setBalance(BigDecimal.ZERO);
        w.setFrozen(false);
        w.setUpdatedAt(LocalDateTime.now());
        return w;
    }

    private String resolveChannel(String toTarget, String requestedType) {
        if ("BILL_SIM".equalsIgnoreCase(requestedType) || toTarget.startsWith("BILL-")) {
            if (!toTarget.startsWith("BILL-")) {
                throw new IllegalArgumentException("Invalid simulated biller target.");
            }
            return "BILL_SIM";
        }
        if ("BANK_SIM".equalsIgnoreCase(requestedType) || toTarget.startsWith("BANK-")) {
            if (!toTarget.startsWith("BANK-")) {
                throw new IllegalArgumentException("Invalid simulated bank transfer target.");
            }
            return "BANK_SIM";
        }
        return "P2P";
    }

    private RiskAssessment evaluateRisk(String senderId, BigDecimal amount) {
        int score = 0;
        List<String> flags = new ArrayList<>();
        if (amount.compareTo(new BigDecimal("25000")) >= 0) {
            score += 35;
            flags.add("HIGH_VALUE");
        }
        long recentCount = transactionRepository.countBySenderIdAndCreatedAtAfter(
                senderId, LocalDateTime.now().minusMinutes(5));
        if (recentCount >= 3) {
            score += 30;
            flags.add("RAPID_VELOCITY");
        }
        int hour = LocalDateTime.now().getHour();
        if (hour < 5) {
            score += 15;
            flags.add("LATE_NIGHT_WINDOW");
        }
        return new RiskAssessment(Math.min(100, score), flags.isEmpty() ? "NONE" : String.join(",", flags));
    }

    private String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Hash error", ex);
        }
    }

    private record RiskAssessment(int score, String flags) {}
}
