package com.payease.transaction_service.service;

import com.payease.transaction_service.entity.ScratchCard;
import com.payease.transaction_service.entity.SpinRecord;
import com.payease.transaction_service.entity.Transaction;
import com.payease.transaction_service.exception.ConflictException;
import com.payease.transaction_service.repository.ScratchCardRepository;
import com.payease.transaction_service.repository.SpinRecordRepository;
import com.payease.transaction_service.repository.TransactionRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class RewardService {

    private static final BigDecimal MIN_ELIGIBLE_AMOUNT = new BigDecimal("50.00");

    private static final List<SpinSlice> SPIN_WHEEL_SLICES = List.of(
            new SpinSlice(0, "POINTS", "50 ApnyCoins (Demo)", 50, null),
            new SpinSlice(1, "COUPON", "10% Off Recharge Coupon (Demo)", 10, "RECH10DEMO"),
            new SpinSlice(2, "POINTS", "100 ApnyCoins (Demo)", 100, null),
            new SpinSlice(3, "CASHBACK_DEMO", "₹15 Demo Cashback Voucher", 15, "CB15DEMO"),
            new SpinSlice(4, "POINTS", "25 ApnyCoins (Demo)", 25, null),
            new SpinSlice(5, "COUPON", "₹25 Bill Discount Coupon (Demo)", 25, "BILL25DEMO"),
            new SpinSlice(6, "POINTS", "200 ApnyCoins (Demo)", 200, null),
            new SpinSlice(7, "CASHBACK_DEMO", "₹5 Demo Cashback Voucher", 5, "CB5DEMO")
    );

    private final SpinRecordRepository spinRecordRepository;
    private final ScratchCardRepository scratchCardRepository;
    private final TransactionRepository transactionRepository;
    private final SecureRandom secureRandom = new SecureRandom();

    public RewardService(
            SpinRecordRepository spinRecordRepository,
            ScratchCardRepository scratchCardRepository,
            TransactionRepository transactionRepository) {
        this.spinRecordRepository = spinRecordRepository;
        this.scratchCardRepository = scratchCardRepository;
        this.transactionRepository = transactionRepository;
    }

    public Map<String, Object> getSpinStatus(String customerId) {
        LocalDate today = LocalDate.now();
        Optional<SpinRecord> todaySpin = spinRecordRepository.findByCustomerIdAndSpinDate(customerId, today);
        List<SpinRecord> history = spinRecordRepository.findTop30ByCustomerIdOrderByCreatedAtDesc(customerId);

        int totalSpinPoints = history.stream()
                .filter(s -> "POINTS".equals(s.getRewardType()))
                .mapToInt(SpinRecord::getRewardValue)
                .sum();

        Map<String, Object> res = new HashMap<>();
        res.put("canSpinToday", todaySpin.isEmpty());
        res.put("nextSpinDate", today.plusDays(1).toString());
        res.put("todaySpin", todaySpin.orElse(null));
        res.put("slices", SPIN_WHEEL_SLICES);
        res.put("history", history);
        res.put("totalSpinPoints", totalSpinPoints);
        return res;
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> spinDailyWheel(String customerId) {
        LocalDate today = LocalDate.now();
        if (spinRecordRepository.findByCustomerIdAndSpinDate(customerId, today).isPresent()) {
            throw new ConflictException("Daily free spin already used today. Come back tomorrow!");
        }

        int sliceIdx = secureRandom.nextInt(SPIN_WHEEL_SLICES.size());
        SpinSlice won = SPIN_WHEEL_SLICES.get(sliceIdx);

        SpinRecord record = new SpinRecord();
        record.setId("SPN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        record.setCustomerId(customerId);
        record.setSpinDate(today);
        record.setRewardType(won.rewardType());
        record.setRewardTitle(won.rewardTitle());
        record.setRewardValue(won.rewardValue());
        record.setCouponCode(won.couponCode());
        record.setSliceIndex(won.index());
        record.setCreatedAt(LocalDateTime.now());

        try {
            record = spinRecordRepository.saveAndFlush(record);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("Daily free spin already used today.");
        }

        return Map.of(
                "wonSliceIndex", won.index(),
                "record", record
        );
    }

    @Transactional
    public void mintScratchCardIfEligible(String customerId, Transaction txn) {
        if (customerId == null || customerId.isBlank() || txn == null) return;
        if (!"SUCCESS".equalsIgnoreCase(txn.getStatus())) return;
        if ("REFUND".equalsIgnoreCase(txn.getChannel())) return;
        if (txn.getAmount() == null || txn.getAmount().compareTo(MIN_ELIGIBLE_AMOUNT) < 0) return;
        if (scratchCardRepository.existsByCustomerIdAndSourceTxnId(customerId, txn.getId())) return;

        ScratchCard card = createServerScratchCard(customerId, txn.getId());
        try {
            scratchCardRepository.save(card);
        } catch (DataIntegrityViolationException ignored) {
            // Concurrent sync protection via unique constraint
        }
    }

    @Transactional
    public Map<String, Object> getScratchCards(String customerId) {
        // Backfill scratch cards for up to 10 recent eligible SUCCESS transactions without a card yet
        List<Transaction> txns = transactionRepository.findBySenderIdOrReceiverIdOrderByCreatedAtDesc(customerId, customerId);
        int minted = 0;
        for (Transaction t : txns) {
            if (minted >= 10) break;
            if (!customerId.equals(t.getSenderId()) && !"DEMO_TOPUP".equalsIgnoreCase(t.getChannel())) {
                continue;
            }
            if ("SUCCESS".equalsIgnoreCase(t.getStatus())
                    && !"REFUND".equalsIgnoreCase(t.getChannel())
                    && t.getAmount() != null
                    && t.getAmount().compareTo(MIN_ELIGIBLE_AMOUNT) >= 0
                    && !scratchCardRepository.existsByCustomerIdAndSourceTxnId(customerId, t.getId())) {
                try {
                    scratchCardRepository.save(createServerScratchCard(customerId, t.getId()));
                    minted++;
                } catch (DataIntegrityViolationException ignored) {
                }
            }
        }

        List<ScratchCard> all = scratchCardRepository.findTop50ByCustomerIdOrderByScratchedAscCreatedAtDesc(customerId);
        List<Map<String, Object>> sanitized = new ArrayList<>();
        int totalPoints = 0;
        int couponsCount = 0;
        int unscratchedCount = 0;

        for (ScratchCard c : all) {
            if (!c.isScratched()) {
                unscratchedCount++;
            } else {
                if ("POINTS".equals(c.getRewardType())) {
                    totalPoints += c.getRewardValue();
                } else if ("COUPON".equals(c.getRewardType()) || "CASHBACK_DEMO".equals(c.getRewardType())) {
                    couponsCount++;
                }
            }
            sanitized.add(toSafeCardDto(c));
        }

        Map<String, Object> data = new HashMap<>();
        data.put("cards", sanitized);
        data.put("unscratchedCount", unscratchedCount);
        data.put("totalScratchPoints", totalPoints);
        data.put("vouchersUnlocked", couponsCount);
        return data;
    }

    @Transactional
    public Map<String, Object> revealScratchCard(String customerId, String cardId) {
        ScratchCard card = scratchCardRepository.findById(cardId)
                .orElseThrow(() -> new NoSuchElementException("Scratch card not found."));
        if (!customerId.equals(card.getCustomerId())) {
            throw new AccessDeniedException("You cannot reveal another user's scratch card.");
        }
        if (card.isScratched()) {
            throw new ConflictException("This scratch card has already been revealed.");
        }

        card.setScratched(true);
        card.setScratchedAt(LocalDateTime.now());
        ScratchCard saved = scratchCardRepository.save(card);
        return toSafeCardDto(saved);
    }

    private ScratchCard createServerScratchCard(String customerId, String sourceTxnId) {
        ScratchCard card = new ScratchCard();
        card.setId("SCR-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        card.setCustomerId(customerId);
        card.setSourceTxnId(sourceTxnId);
        card.setScratched(false);
        card.setCreatedAt(LocalDateTime.now());

        int roll = secureRandom.nextInt(100);
        if (roll < 45) {
            int pts = (secureRandom.nextInt(4) + 1) * 25; // 25, 50, 75, or 100 ApnyCoins
            card.setRewardType("POINTS");
            card.setRewardTitle(pts + " ApnyCoins (Demo)");
            card.setRewardValue(pts);
        } else if (roll < 75) {
            card.setRewardType("COUPON");
            card.setRewardTitle("₹20 Demo Recharge Voucher");
            card.setRewardValue(20);
            card.setCouponCode("APNY20DEMO");
        } else if (roll < 90) {
            card.setRewardType("CASHBACK_DEMO");
            card.setRewardTitle("₹10 Demo Cashback Voucher");
            card.setRewardValue(10);
            card.setCouponCode("SAVE10DEMO");
        } else {
            card.setRewardType("BETTER_LUCK");
            card.setRewardTitle("Better Luck Next Time");
            card.setRewardValue(0);
        }
        return card;
    }

    private Map<String, Object> toSafeCardDto(ScratchCard c) {
        Map<String, Object> m = new HashMap<>();
        m.put("id", c.getId());
        m.put("sourceTxnId", c.getSourceTxnId());
        m.put("scratched", c.isScratched());
        m.put("createdAt", c.getCreatedAt());
        m.put("scratchedAt", c.getScratchedAt());
        if (c.isScratched()) {
            m.put("rewardType", c.getRewardType());
            m.put("rewardTitle", c.getRewardTitle());
            m.put("rewardValue", c.getRewardValue());
            m.put("couponCode", c.getCouponCode());
        } else {
            // Never leak unrevealed prizes in network responses before user scratches
            m.put("rewardType", "LOCKED");
            m.put("rewardTitle", "Scratch to reveal reward");
            m.put("rewardValue", 0);
            m.put("couponCode", null);
        }
        return m;
    }

    public record SpinSlice(int index, String rewardType, String rewardTitle, int rewardValue, String couponCode) {}
}
