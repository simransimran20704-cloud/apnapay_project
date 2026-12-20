package com.payease.transaction_service.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.NoSuchElementException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class AuthVerificationClient {

    @Value("${auth.service.url:http://127.0.0.1:8081}")
    private String authServiceUrl;

    @Value("${internal.service.key:}")
    private String internalServiceKey;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4))
            .build();

    public void verifyMpinOrThrow(String mobileNumber, String mpin) {
        if (internalServiceKey == null || internalServiceKey.isBlank()) {
            throw new IllegalStateException("INTERNAL_SERVICE_KEY is not configured.");
        }
        try {
            String json = String.format("{\"mobileNumber\":\"%s\",\"mpin\":\"%s\"}",
                    escapeJson(mobileNumber), escapeJson(mpin));

            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(authServiceUrl + "/auth/internal/verify-mpin"))
                    .timeout(Duration.ofSeconds(5))
                    .header("Content-Type", "application/json")
                    .header("X-Internal-Service-Key", internalServiceKey)
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            int status = resp.statusCode();
            String msg = extractMessage(resp.body(), "MPIN verification failed.");

            if (status == 200) {
                return;
            }
            if (status == 401) {
                throw new BadCredentialsException(msg);
            }
            if (status == 403) {
                throw new AccessDeniedException(msg);
            }
            if (status == 429) {
                throw new SecurityException(msg);
            }
            throw new IllegalArgumentException(msg);
        } catch (BadCredentialsException | AccessDeniedException | SecurityException | IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Authentication service is temporarily unavailable to verify MPIN.");
        }
    }

    public void ensureActiveReceiverOrThrow(String mobileNumber) {
        if (internalServiceKey == null || internalServiceKey.isBlank()) {
            throw new IllegalStateException("INTERNAL_SERVICE_KEY is not configured.");
        }
        try {
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(authServiceUrl + "/auth/internal/user-status?mobileNumber="
                            + URLEncoder.encode(mobileNumber, StandardCharsets.UTF_8)))
                    .timeout(Duration.ofSeconds(5))
                    .header("X-Internal-Service-Key", internalServiceKey)
                    .GET()
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            int status = resp.statusCode();
            String msg = extractMessage(resp.body(), "Receiver account verification failed.");

            if (status == 404) {
                throw new NoSuchElementException(msg);
            }
            if (status == 403) {
                throw new AccessDeniedException(msg);
            }
            if (status != 200) {
                throw new IllegalArgumentException(msg);
            }
            if (!resp.body().contains("\"active\":true")) {
                throw new AccessDeniedException("Receiver account is inactive, frozen, or has not completed MPIN setup.");
            }
        } catch (NoSuchElementException | AccessDeniedException | IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Authentication service is temporarily unavailable to verify receiver.");
        }
    }

    public boolean isSessionValid(String mobileNumber, String sessionId, Integer tokenVersion) {
        if (internalServiceKey == null || internalServiceKey.isBlank()) {
            return false;
        }
        try {
            StringBuilder url = new StringBuilder(authServiceUrl)
                    .append("/auth/internal/session-valid?mobileNumber=")
                    .append(URLEncoder.encode(mobileNumber, StandardCharsets.UTF_8));
            if (sessionId != null && !sessionId.isBlank()) {
                url.append("&sid=").append(URLEncoder.encode(sessionId, StandardCharsets.UTF_8));
            }
            if (tokenVersion != null) {
                url.append("&ver=").append(tokenVersion);
            }
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url.toString()))
                    .timeout(Duration.ofSeconds(3))
                    .header("X-Internal-Service-Key", internalServiceKey)
                    .GET()
                    .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            return resp.statusCode() == 200 && resp.body().contains("\"valid\":true");
        } catch (Exception ex) {
            return false;
        }
    }

    private String extractMessage(String body, String fallback) {
        if (body == null) return fallback;
        Matcher m = Pattern.compile("\"message\"\\s*:\\s*\"([^\"]*)\"").matcher(body);
        return m.find() && !m.group(1).isBlank() ? m.group(1) : fallback;
    }

    private String escapeJson(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
