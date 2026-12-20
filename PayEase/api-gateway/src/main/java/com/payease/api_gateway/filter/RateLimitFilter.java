package com.payease.api_gateway.filter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimitFilter implements GlobalFilter, Ordered {

    @Value("${gateway.rate-limit.auth-per-minute:30}")
    private int authPerMinute;

    @Value("${gateway.rate-limit.txn-per-minute:40}")
    private int txnPerMinute;

    @Value("${gateway.rate-limit.general-per-minute:180}")
    private int generalPerMinute;

    @Value("${gateway.rate-limit.trust-proxy:false}")
    private boolean trustProxy;

    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    @Override
    public int getOrder() {
        return -200;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        if (exchange.getRequest().getMethod() == HttpMethod.OPTIONS) {
            return chain.filter(exchange);
        }

        String path = exchange.getRequest().getURI().getPath();
        String clientIp = extractClientIp(exchange);
        String bucket = resolveBucket(path);
        int limit = resolveLimit(bucket);

        long currentMinute = System.currentTimeMillis() / 60_000L;
        String key = clientIp + ":" + bucket + ":" + currentMinute;

        if (counters.size() > 5000) {
            counters.entrySet().removeIf(e -> !e.getKey().endsWith(":" + currentMinute));
        }

        WindowCounter counter = counters.computeIfAbsent(key, k -> new WindowCounter());
        if (counter.count.incrementAndGet() > limit) {
            exchange.getResponse().setStatusCode(HttpStatus.TOO_MANY_REQUESTS);
            exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
            exchange.getResponse().getHeaders().add("Retry-After", "60");
            String body = "{\"status\":\"ERROR\",\"message\":\"Too many requests. Please slow down and try again shortly.\",\"data\":null}";
            DataBuffer buf = exchange.getResponse().bufferFactory().wrap(body.getBytes(StandardCharsets.UTF_8));
            return exchange.getResponse().writeWith(Mono.just(buf));
        }

        return chain.filter(exchange);
    }

    private String resolveBucket(String path) {
        if (path.startsWith("/auth/login") || path.startsWith("/auth/otp/send") || path.startsWith("/auth/otp/verify")) {
            return "AUTH";
        }
        if (path.startsWith("/transaction/send") || path.startsWith("/transaction/wallet/topup")) {
            return "TXN";
        }
        return "GEN";
    }

    private int resolveLimit(String bucket) {
        return switch (bucket) {
            case "AUTH" -> authPerMinute;
            case "TXN" -> txnPerMinute;
            default -> generalPerMinute;
        };
    }

    private String extractClientIp(ServerWebExchange exchange) {
        if (trustProxy) {
            String fwd = exchange.getRequest().getHeaders().getFirst("X-Forwarded-For");
            if (fwd != null && !fwd.isBlank()) {
                return fwd.split(",")[0].trim();
            }
        }
        var addr = exchange.getRequest().getRemoteAddress();
        return addr != null && addr.getAddress() != null ? addr.getAddress().getHostAddress() : "unknown";
    }

    private static class WindowCounter {
        final AtomicInteger count = new AtomicInteger(0);
    }
}
