package com.payease.api_gateway.filter;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Set;

@Component
public class JwtAuthFilter implements GlobalFilter, Ordered {

    private static final Set<String> OPEN_PATHS = Set.of(
            "/auth/otp/send",
            "/auth/otp/verify",
            "/auth/otp/test",
            "/auth/check-mobile",
            "/auth/check-account",
            "/auth/login",
            "/auth/google",
            "/auth/google/config",
            "/auth/refresh",
            "/customer/register",
            "/customer/test",
            "/transaction/test"
    );

    private final SecretKey key;

    public JwtAuthFilter(@Value("${jwt.secret:}") String secret) {
        if (secret == null || secret.trim().length() < 32) {
            throw new IllegalStateException("JWT_SECRET must be configured and at least 32 characters long.");
        }
        this.key = Keys.hmacShaKeyFor(secret.trim().getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public int getOrder() {
        return -100;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        String path = request.getURI().getPath();

        if (request.getMethod() == HttpMethod.OPTIONS) {
            return chain.filter(exchange);
        }

        // Never expose internal microservice endpoints publicly via API Gateway
        if (path.startsWith("/auth/internal/") || path.startsWith("/customer/internal/") || "/customer/by-email".equals(path)) {
            return writeJsonError(exchange, HttpStatus.FORBIDDEN, "Internal endpoint cannot be accessed through gateway.");
        }

        // Always strip client-supplied identity/role headers before forwarding
        ServerHttpRequest sanitized = request.mutate()
                .headers(headers -> {
                    headers.remove("X-Customer-Id");
                    headers.remove("X-User-Role");
                    headers.remove("X-Internal-Service-Key");
                })
                .build();

        if (OPEN_PATHS.contains(path)) {
            return chain.filter(exchange.mutate().request(sanitized).build());
        }

        String authHeader = sanitized.getHeaders().getFirst("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return writeJsonError(exchange, HttpStatus.UNAUTHORIZED, "Missing or invalid Authorization header.");
        }

        String token = authHeader.substring(7).trim();
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String subject = claims.getSubject();
            String scope = claims.get("scope", String.class);
            String role = claims.get("role", String.class);

            if (subject == null || subject.isBlank()) {
                return writeJsonError(exchange, HttpStatus.UNAUTHORIZED, "Invalid JWT token subject.");
            }
            if ("MPIN_SETUP".equals(scope) && !"/auth/mpin/set".equals(path)) {
                return writeJsonError(exchange, HttpStatus.FORBIDDEN, "OTP setup token is restricted to MPIN setup.");
            }

            ServerHttpRequest verifiedRequest = sanitized.mutate()
                    .header("X-Customer-Id", subject.trim())
                    .header("X-User-Role", role != null && !role.isBlank() ? role.trim().toUpperCase() : "USER")
                    .build();

            return chain.filter(exchange.mutate().request(verifiedRequest).build());
        } catch (Exception ex) {
            return writeJsonError(exchange, HttpStatus.UNAUTHORIZED, "Invalid or expired JWT token.");
        }
    }

    private Mono<Void> writeJsonError(ServerWebExchange exchange, HttpStatus status, String message) {
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        String body = "{\"status\":\"ERROR\",\"message\":\"" + message.replace("\"", "\\\"") + "\",\"data\":null}";
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }
}
