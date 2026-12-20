package com.payease.auth_service.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.UUID;

@Service
public class JwtService {

    private final SecretKey key;
    private final long accessExpirationMs;
    private final long refreshExpirationMs;
    private final SecureRandom secureRandom = new SecureRandom();

    public JwtService(
            @Value("${jwt.secret:}") String secret,
            @Value("${jwt.expiration-ms:900000}") long accessExpirationMs,
            @Value("${jwt.refresh-expiration-ms:604800000}") long refreshExpirationMs) {
        if (secret == null || secret.trim().length() < 32) {
            throw new IllegalStateException("JWT_SECRET must be configured and at least 32 characters long.");
        }
        this.key = Keys.hmacShaKeyFor(secret.trim().getBytes(StandardCharsets.UTF_8));
        this.accessExpirationMs = accessExpirationMs;
        this.refreshExpirationMs = refreshExpirationMs;
    }

    public String generateToken(String mobileNumber) {
        return generateAccessToken(mobileNumber, "USER", 0, null);
    }

    public String generateAccessToken(String subject, String role, int tokenVersion, String sessionId) {
        var builder = Jwts.builder()
                .id(UUID.randomUUID().toString())
                .subject(subject)
                .claim("role", role == null ? "USER" : role.toUpperCase())
                .claim("ver", tokenVersion)
                .claim("scope", "ACCESS")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + accessExpirationMs));
        if (sessionId != null && !sessionId.isBlank()) {
            builder.claim("sid", sessionId);
        }
        return builder.signWith(key, Jwts.SIG.HS256).compact();
    }

    public String generateMpinSetupToken(String subject, String email) {
        var builder = Jwts.builder()
                .id(UUID.randomUUID().toString())
                .subject(subject)
                .claim("scope", "MPIN_SETUP")
                .claim("role", "USER")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 600_000L)); // 10 minutes
        if (email != null && !email.isBlank()) {
            builder.claim("email", email);
        }
        return builder.signWith(key, Jwts.SIG.HS256).compact();
    }

    public Claims parseClaims(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public String extractMobileNumber(String token) {
        return parseClaims(token).getSubject();
    }

    public long getAccessExpirationSeconds() {
        return accessExpirationMs / 1000L;
    }

    public long getRefreshExpirationMs() {
        return refreshExpirationMs;
    }

    public String generateOpaqueRefreshToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String hashSecretValue(String raw) {
        if (raw == null) {
            return "";
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            byte[] digest = mac.doFinal(raw.trim().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to compute HMAC digest", ex);
        }
    }

    public boolean verifyHashedSecret(String raw, String expectedHexHash) {
        if (raw == null || expectedHexHash == null || expectedHexHash.isBlank()) {
            return false;
        }
        String computed = hashSecretValue(raw);
        return MessageDigest.isEqual(
                computed.getBytes(StandardCharsets.UTF_8),
                expectedHexHash.trim().getBytes(StandardCharsets.UTF_8)
        );
    }
}
