package com.payease.auth_service.service;

import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;

import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Cryptographically verifies Google OAuth2 / OIDC ID Tokens (RS256) against Google's official JWKS certs.
 * Checks signature, key ID (kid), issuer, audience (configured Client IDs), expiration, and email_verified.
 */
@Service
public class GoogleTokenVerifierService {

    private static final Set<String> VALID_ISSUERS = Set.of(
            "https://accounts.google.com",
            "accounts.google.com"
    );

    private final JsonParser jsonParser = JsonParserFactory.getJsonParser();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    @Value("${google.oauth.web-client-id:}")
    private String webClientId;

    @Value("${google.oauth.android-client-id:}")
    private String androidClientId;

    @Value("${google.oauth.ios-client-id:}")
    private String iosClientId;

    @Value("${google.oauth.allowed-client-ids:}")
    private String allowedClientIdsCsv;

    @Value("${google.oauth.certs-url:https://www.googleapis.com/oauth2/v3/certs}")
    private String certsUrl;

    private volatile Map<String, RSAPublicKey> cachedKeys = Collections.emptyMap();
    private volatile Instant cacheExpiresAt = Instant.EPOCH;
    private volatile Instant lastForcedRefreshAt = Instant.EPOCH;
    private final Object cacheLock = new Object();

    public record GoogleUserClaims(String sub, String email, String fullName, String picture) {}

    public Map<String, Object> getPublicClientConfig() {
        Set<String> allowed = getAllowedAudiences();
        Map<String, Object> cfg = new LinkedHashMap<>();
        cfg.put("enabled", !allowed.isEmpty());
        cfg.put("webClientId", webClientId != null ? webClientId.trim() : "");
        cfg.put("androidClientId", androidClientId != null ? androidClientId.trim() : "");
        cfg.put("iosClientId", iosClientId != null ? iosClientId.trim() : "");
        return cfg;
    }

    public Set<String> getAllowedAudiences() {
        Set<String> audiences = new LinkedHashSet<>();
        addIfPresent(audiences, webClientId);
        addIfPresent(audiences, androidClientId);
        addIfPresent(audiences, iosClientId);
        if (allowedClientIdsCsv != null && !allowedClientIdsCsv.isBlank()) {
            for (String item : allowedClientIdsCsv.split(",")) {
                addIfPresent(audiences, item);
            }
        }
        return audiences;
    }

    public GoogleUserClaims verifyIdToken(String rawIdToken) {
        if (rawIdToken == null || rawIdToken.isBlank()) {
            throw new IllegalArgumentException("Google ID token is required.");
        }
        String idToken = rawIdToken.trim();

        Set<String> allowedAudiences = getAllowedAudiences();
        if (allowedAudiences.isEmpty()) {
            throw new IllegalStateException(
                    "Google Sign-In is not configured on auth-service. Set GOOGLE_WEB_CLIENT_ID / GOOGLE_ANDROID_CLIENT_ID."
            );
        }

        String[] parts = idToken.split("\\.");
        if (parts.length != 3) {
            throw new BadCredentialsException("Malformed Google ID token.");
        }

        String alg;
        String kid;
        try {
            byte[] headerBytes = Base64.getUrlDecoder().decode(parts[0]);
            Map<String, Object> header = jsonParser.parseMap(new String(headerBytes, StandardCharsets.UTF_8));
            alg = String.valueOf(header.getOrDefault("alg", ""));
            kid = String.valueOf(header.getOrDefault("kid", ""));
        } catch (Exception ex) {
            throw new BadCredentialsException("Invalid Google ID token header.");
        }

        if (!"RS256".equals(alg) || kid.isBlank()) {
            throw new BadCredentialsException("Unsupported Google ID token algorithm or missing key ID.");
        }

        RSAPublicKey publicKey = resolvePublicKey(kid);
        if (publicKey == null) {
            throw new BadCredentialsException("Unable to match Google signing key.");
        }

        Claims claims;
        try {
            claims = Jwts.parser()
                    .verifyWith(publicKey)
                    .clockSkewSeconds(60)
                    .build()
                    .parseSignedClaims(idToken)
                    .getPayload();
        } catch (JwtException ex) {
            throw new BadCredentialsException("Invalid or expired Google ID token.");
        }

        String issuer = claims.getIssuer();
        if (issuer == null || !VALID_ISSUERS.contains(issuer)) {
            throw new BadCredentialsException("Untrusted Google token issuer.");
        }

        Set<String> tokenAudiences = claims.getAudience();
        boolean audienceMatched = tokenAudiences != null
                && tokenAudiences.stream().anyMatch(allowedAudiences::contains);
        if (!audienceMatched) {
            String azp = claims.get("azp", String.class);
            if (azp == null || !allowedAudiences.contains(azp)) {
                throw new BadCredentialsException("Google token audience does not match ApnyPay client ID.");
            }
        }

        String sub = claims.getSubject();
        String email = claims.get("email", String.class);
        Object verifiedRaw = claims.get("email_verified");
        boolean emailVerified = Boolean.TRUE.equals(verifiedRaw)
                || "true".equalsIgnoreCase(String.valueOf(verifiedRaw));

        if (sub == null || sub.isBlank() || email == null || email.isBlank()) {
            throw new BadCredentialsException("Google account email or subject is missing.");
        }
        if (!emailVerified) {
            throw new BadCredentialsException("Google account email is not verified.");
        }

        String name = claims.get("name", String.class);
        if (name == null || name.isBlank()) {
            name = email.substring(0, email.indexOf('@'));
        }
        String picture = claims.get("picture", String.class);

        return new GoogleUserClaims(sub.trim(), email.trim().toLowerCase(), name.trim(), picture);
    }

    protected String fetchJwksJson() throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(certsUrl))
                .timeout(Duration.ofSeconds(5))
                .GET()
                .build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (resp.statusCode() != 200) {
            throw new IllegalStateException("Google JWKS endpoint returned HTTP " + resp.statusCode());
        }
        return resp.body();
    }

    private RSAPublicKey resolvePublicKey(String kid) {
        Instant now = Instant.now();
        RSAPublicKey key = cachedKeys.get(kid);
        if (key != null && now.isBefore(cacheExpiresAt)) {
            return key;
        }
        synchronized (cacheLock) {
            key = cachedKeys.get(kid);
            if (key != null && Instant.now().isBefore(cacheExpiresAt)) {
                return key;
            }
            if (key == null && Duration.between(lastForcedRefreshAt, Instant.now()).getSeconds() < 10
                    && !cachedKeys.isEmpty() && Instant.now().isBefore(cacheExpiresAt)) {
                return null;
            }
            try {
                lastForcedRefreshAt = Instant.now();
                String jwksJson = fetchJwksJson();
                Map<String, RSAPublicKey> parsed = parseJwks(jwksJson);
                if (!parsed.isEmpty()) {
                    cachedKeys = parsed;
                    cacheExpiresAt = Instant.now().plus(Duration.ofHours(1));
                }
                return cachedKeys.get(kid);
            } catch (Exception ex) {
                throw new IllegalStateException("Failed to retrieve Google signing keys: " + ex.getMessage(), ex);
            }
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, RSAPublicKey> parseJwks(String jwksJson) throws Exception {
        Map<String, Object> root = jsonParser.parseMap(jwksJson);
        Object rawKeys = root.get("keys");
        if (!(rawKeys instanceof List<?> keysList)) {
            return Collections.emptyMap();
        }
        KeyFactory kf = KeyFactory.getInstance("RSA");
        Map<String, RSAPublicKey> map = new HashMap<>();
        for (Object obj : keysList) {
            if (!(obj instanceof Map<?, ?> item)) continue;
            String kty = String.valueOf(item.get("kty"));
            String kid = item.get("kid") != null ? String.valueOf(item.get("kid")) : "";
            String nStr = item.get("n") != null ? String.valueOf(item.get("n")) : "";
            String eStr = item.get("e") != null ? String.valueOf(item.get("e")) : "";
            if ("RSA".equals(kty) && !kid.isBlank() && !nStr.isBlank() && !eStr.isBlank()) {
                BigInteger n = new BigInteger(1, Base64.getUrlDecoder().decode(nStr));
                BigInteger e = new BigInteger(1, Base64.getUrlDecoder().decode(eStr));
                RSAPublicKeySpec spec = new RSAPublicKeySpec(n, e);
                map.put(kid, (RSAPublicKey) kf.generatePublic(spec));
            }
        }
        return Collections.unmodifiableMap(map);
    }

    private void addIfPresent(Set<String> target, String value) {
        if (value != null && !value.isBlank()) {
            target.add(value.trim());
        }
    }
}
