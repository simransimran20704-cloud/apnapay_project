package com.payease.transaction_service.controller;

import com.payease.transaction_service.service.RewardService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/transaction/rewards")
public class RewardController {

    private final RewardService rewardService;

    public RewardController(RewardService rewardService) {
        this.rewardService = rewardService;
    }

    @GetMapping("/spin/status")
    public ResponseEntity<?> getSpinStatus(Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Spin status fetched",
                "data", rewardService.getSpinStatus(authentication.getName())
        ));
    }

    @PostMapping("/spin")
    public ResponseEntity<?> spinWheel(Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Spin completed!",
                "data", rewardService.spinDailyWheel(authentication.getName())
        ));
    }

    @GetMapping("/scratch")
    public ResponseEntity<?> getScratchCards(Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Scratch cards fetched",
                "data", rewardService.getScratchCards(authentication.getName())
        ));
    }

    @PostMapping("/scratch/{cardId}/reveal")
    public ResponseEntity<?> revealScratchCard(
            @PathVariable String cardId,
            Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Scratch card revealed!",
                "data", rewardService.revealScratchCard(authentication.getName(), cardId)
        ));
    }
}
