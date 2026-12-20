package com.payease.api_gateway;

import com.payease.api_gateway.filter.JwtAuthFilter;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class GatewaySecurityTests {

    private static final String SECRET = "TestAuthServiceJwtSecretKey2026ForAutomatedSecurityTests!";

    @Test
    void blocksUnauthenticatedAndInternalRoutesAndStripsSpoofedHeaders() {
        JwtAuthFilter filter = new JwtAuthFilter(SECRET);

        // 1. Unauthenticated protected route -> 401
        MockServerWebExchange unauth = MockServerWebExchange.from(
                MockServerHttpRequest.get("/transaction/balance").build()
        );
        filter.filter(unauth, exchange -> Mono.empty()).block();
        assertEquals(HttpStatus.UNAUTHORIZED, unauth.getResponse().getStatusCode());

        // 2. Internal endpoints blocked -> 403
        MockServerWebExchange internalEx = MockServerWebExchange.from(
                MockServerHttpRequest.post("/auth/internal/verify-mpin").build()
        );
        filter.filter(internalEx, exchange -> Mono.empty()).block();
        assertEquals(HttpStatus.FORBIDDEN, internalEx.getResponse().getStatusCode());

        MockServerWebExchange internalCustEx = MockServerWebExchange.from(
                MockServerHttpRequest.post("/customer/internal/sync-google").build()
        );
        filter.filter(internalCustEx, exchange -> Mono.empty()).block();
        assertEquals(HttpStatus.FORBIDDEN, internalCustEx.getResponse().getStatusCode());

        MockServerWebExchange byEmailEx = MockServerWebExchange.from(
                MockServerHttpRequest.get("/customer/by-email?email=a@example.com").build()
        );
        filter.filter(byEmailEx, exchange -> Mono.empty()).block();
        assertEquals(HttpStatus.FORBIDDEN, byEmailEx.getResponse().getStatusCode());

        // 3. Valid JWT overrides spoofed X-Customer-Id with verified subject
        SecretKey key = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
        String jwt = Jwts.builder()
                .subject("9876543210")
                .claim("role", "USER")
                .claim("scope", "ACCESS")
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + 600_000))
                .signWith(key, Jwts.SIG.HS256)
                .compact();

        MockServerWebExchange spoofed = MockServerWebExchange.from(
                MockServerHttpRequest.get("/transaction/balance")
                        .header("Authorization", "Bearer " + jwt)
                        .header("X-Customer-Id", "9999999999")
                        .header("X-User-Role", "ADMIN")
                        .build()
        );
        AtomicReference<String> forwardedCustomerId = new AtomicReference<>();
        AtomicReference<String> forwardedRole = new AtomicReference<>();
        GatewayFilterChain chain = ex -> {
            forwardedCustomerId.set(ex.getRequest().getHeaders().getFirst("X-Customer-Id"));
            forwardedRole.set(ex.getRequest().getHeaders().getFirst("X-User-Role"));
            return Mono.empty();
        };

        filter.filter(spoofed, chain).block();
        assertEquals("9876543210", forwardedCustomerId.get());
        assertEquals("USER", forwardedRole.get());

        // 4. Open Google auth routes pass through without prior JWT
        AtomicReference<Boolean> googleAllowed = new AtomicReference<>(false);
        MockServerWebExchange googleEx = MockServerWebExchange.from(
                MockServerHttpRequest.post("/auth/google").build()
        );
        filter.filter(googleEx, ex -> {
            googleAllowed.set(true);
            return Mono.empty();
        }).block();
        assertTrue(googleAllowed.get());
    }
}
