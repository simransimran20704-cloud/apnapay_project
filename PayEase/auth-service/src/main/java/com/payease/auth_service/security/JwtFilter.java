package com.payease.auth_service.security;

import com.payease.auth_service.entity.User;
import com.payease.auth_service.entity.UserSession;
import com.payease.auth_service.repository.UserRepository;
import com.payease.auth_service.repository.UserSessionRepository;
import com.payease.auth_service.service.JwtService;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Component
public class JwtFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtFilter.class);

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final UserSessionRepository sessionRepository;

    public JwtFilter(
            JwtService jwtService,
            UserRepository userRepository,
            UserSessionRepository sessionRepository) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.sessionRepository = sessionRepository;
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
                Claims claims = jwtService.parseClaims(token);
                String subject = claims.getSubject();
                String scope = claims.get("scope", String.class);
                String sid = claims.get("sid", String.class);
                Integer ver = claims.get("ver", Integer.class);
                String path = request.getRequestURI();

                if (subject == null || subject.isBlank()) {
                    SecurityContextHolder.clearContext();
                    filterChain.doFilter(request, response);
                    return;
                }

                // Restrict MPIN_SETUP tokens strictly to /auth/mpin/set
                if ("MPIN_SETUP".equals(scope)) {
                    if (!"/auth/mpin/set".equals(path)) {
                        SecurityContextHolder.clearContext();
                        filterChain.doFilter(request, response);
                        return;
                    }
                    UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                            subject,
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_MPIN_SETUP"))
                    );
                    auth.setDetails(claims);
                    SecurityContextHolder.getContext().setAuthentication(auth);
                    filterChain.doFilter(request, response);
                    return;
                }

                Optional<User> userOpt = userRepository.findByMobileNumber(subject);
                if (userOpt.isEmpty() && subject.contains("@")) {
                    userOpt = userRepository.findByEmailIgnoreCase(subject);
                }

                if (userOpt.isPresent()) {
                    User user = userOpt.get();
                    if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                        SecurityContextHolder.clearContext();
                        filterChain.doFilter(request, response);
                        return;
                    }
                    if (ver != null && ver != user.getTokenVersion()) {
                        SecurityContextHolder.clearContext();
                        filterChain.doFilter(request, response);
                        return;
                    }
                    if (sid != null && !sid.isBlank()) {
                        Optional<UserSession> sess = sessionRepository.findById(sid);
                        if (sess.isEmpty()
                                || !sess.get().isActive()
                                || sess.get().getExpiresAt().isBefore(LocalDateTime.now())) {
                            SecurityContextHolder.clearContext();
                            filterChain.doFilter(request, response);
                            return;
                        }
                        String sessionOwner = sess.get().getMobileNumber();
                        boolean matchesMobile = user.getMobileNumber() != null
                                && !user.getMobileNumber().isBlank()
                                && user.getMobileNumber().equals(sessionOwner);
                        boolean matchesEmail = user.getEmail() != null
                                && !user.getEmail().isBlank()
                                && user.getEmail().equalsIgnoreCase(sessionOwner);
                        if (!matchesMobile && !matchesEmail) {
                            SecurityContextHolder.clearContext();
                            filterChain.doFilter(request, response);
                            return;
                        }
                    }

                    String role = user.getRole();
                    UsernamePasswordAuthenticationToken authentication =
                            new UsernamePasswordAuthenticationToken(
                                    user.getMobileNumber() != null ? user.getMobileNumber() : subject,
                                    null,
                                    List.of(new SimpleGrantedAuthority("ROLE_" + role))
                            );
                    authentication.setDetails(claims);
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            } catch (Exception ex) {
                log.debug("Rejected invalid/expired JWT on {}: {}", request.getRequestURI(), ex.getMessage());
                SecurityContextHolder.clearContext();
            }
        }

        filterChain.doFilter(request, response);
    }
}
