package com.payease.customer_service.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import javax.crypto.SecretKey;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;

@Component
public class JwtFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtFilter.class);
    private final SecretKey key;
    private final String authServiceUrl;
    private final String internalServiceKey;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3))
            .build();

    public JwtFilter(
            @Value("${jwt.secret:}") String secret,
            @Value("${auth.service.url:http://127.0.0.1:8081}") String authServiceUrl,
            @Value("${internal.service.key:}") String internalServiceKey) {
        if (secret == null || secret.trim().length() < 32) {
            throw new IllegalStateException("JWT_SECRET must be configured and at least 32 characters long.");
        }
        this.key = Keys.hmacShaKeyFor(secret.trim().getBytes(StandardCharsets.UTF_8));
        this.authServiceUrl = authServiceUrl;
        this.internalServiceKey = internalServiceKey;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        if (authHeader != null && authHeader.startsWith("Bearer ")) {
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
                String sid = claims.get("sid", String.class);
                Integer ver = claims.get("ver", Integer.class);

                if ("MPIN_SETUP".equals(scope)) {
                    SecurityContextHolder.clearContext();
                    filterChain.doFilter(request, response);
                    return;
                }

                if (subject != null && !subject.isBlank()) {
                    if (sid != null && !sid.isBlank()
                            && (internalServiceKey == null || internalServiceKey.isBlank()
                                || !isSessionValid(subject.trim(), sid, ver))) {
                        SecurityContextHolder.clearContext();
                        filterChain.doFilter(request, response);
                        return;
                    }
                    String effectiveRole = (role == null || role.isBlank()) ? "USER" : role.trim().toUpperCase();
                    UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                            subject.trim(),
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + effectiveRole))
                    );
                    authentication.setDetails(claims);
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            } catch (Exception ex) {
                log.debug("Rejected invalid/expired JWT in customer-service: {}", ex.getMessage());
                SecurityContextHolder.clearContext();
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isSessionValid(String mobileNumber, String sessionId, Integer tokenVersion) {
        try {
            StringBuilder url = new StringBuilder(authServiceUrl)
                    .append("/auth/internal/session-valid?mobileNumber=")
                    .append(URLEncoder.encode(mobileNumber, StandardCharsets.UTF_8))
                    .append("&sid=")
                    .append(URLEncoder.encode(sessionId, StandardCharsets.UTF_8));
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
}
