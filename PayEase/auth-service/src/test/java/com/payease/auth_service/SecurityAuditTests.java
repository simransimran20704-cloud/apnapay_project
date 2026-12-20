package com.payease.auth_service;

import com.payease.auth_service.entity.Otp;
import com.payease.auth_service.entity.User;
import com.payease.auth_service.repository.MpinRepository;
import com.payease.auth_service.repository.OtpRepository;
import com.payease.auth_service.repository.UserRepository;
import com.payease.auth_service.repository.UserSessionRepository;
import com.payease.auth_service.service.JwtService;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.time.LocalDateTime;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class SecurityAuditTests {

    @Autowired private WebApplicationContext context;
    @Autowired private Filter springSecurityFilterChain;
    @Autowired private OtpRepository otpRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private MpinRepository mpinRepository;
    @Autowired private UserSessionRepository sessionRepository;
    @Autowired private JwtService jwtService;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(springSecurityFilterChain)
                .build();
        sessionRepository.deleteAll();
        mpinRepository.deleteAll();
        otpRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void mpinSetRequiresVerifiedOtpTokenAndRejectsUnauthenticatedAccess() throws Exception {
        mockMvc.perform(post("/auth/mpin/set")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876543210\",\"mpin\":\"1234\",\"confirmMpin\":\"1234\"}"))
                .andExpect(status().isUnauthorized());

        // Trigger signup OTP -> verify OTP -> obtain setupToken -> set MPIN once -> second reuse blocked
        mockMvc.perform(post("/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"alice@example.com\",\"mobileNumber\":\"9876543210\",\"fullName\":\"Alice\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk());

        Otp savedOtp = otpRepository.findByEmailIgnoreCase("alice@example.com").orElseThrow();
        // Verify raw 6-digit OTP is NOT stored in plaintext
        assertNotEquals(6, savedOtp.getOtp().length());
        assertFalse(savedOtp.getOtp().matches("^\\d{6}$"));

        // Inject known OTP hash for verification test
        savedOtp.setOtp(jwtService.hashSecretValue("654321"));
        otpRepository.save(savedOtp);

        MvcResult verifyRes = mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"alice@example.com\",\"mobileNumber\":\"9876543210\",\"otp\":\"654321\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk())
                .andReturn();

        String setupToken = extractField(verifyRes.getResponse().getContentAsString(), "setupToken");
        assertNotNull(setupToken);

        // Setup token works on /auth/mpin/set
        mockMvc.perform(post("/auth/mpin/set")
                        .header("Authorization", "Bearer " + setupToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876543210\",\"email\":\"alice@example.com\",\"mpin\":\"4321\",\"confirmMpin\":\"4321\"}"))
                .andExpect(status().isOk());

        // Same setup token/OTP cannot overwrite MPIN a second time
        mockMvc.perform(post("/auth/mpin/set")
                        .header("Authorization", "Bearer " + setupToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876543210\",\"email\":\"alice@example.com\",\"mpin\":\"9999\",\"confirmMpin\":\"9999\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void otpVerifyRejectsExpiredAndLocksAfterFiveInvalidAttempts() throws Exception {
        Otp otp = new Otp();
        otp.setEmail("bob@example.com");
        otp.setMobileNumber("9123456789");
        otp.setOtp(jwtService.hashSecretValue("112233"));
        otp.setCreatedAt(LocalDateTime.now());
        otp.setLastSentAt(LocalDateTime.now());
        otp.setExpiresAt(LocalDateTime.now().plusMinutes(5));
        otpRepository.save(otp);

        for (int i = 0; i < 4; i++) {
            mockMvc.perform(post("/auth/otp/verify")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"email\":\"bob@example.com\",\"otp\":\"000000\"}"))
                    .andExpect(status().isBadRequest());
        }

        // 5th wrong attempt triggers 429 lockout
        mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"bob@example.com\",\"otp\":\"000000\"}"))
                .andExpect(status().isTooManyRequests());

        // Even correct OTP is rejected while locked
        mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"bob@example.com\",\"otp\":\"112233\"}"))
                .andExpect(status().isTooManyRequests());

        // Test expired OTP directly
        Otp expired = otpRepository.findByEmailIgnoreCase("bob@example.com").orElseThrow();
        expired.setLockedUntil(null);
        expired.setExpiresAt(LocalDateTime.now().minusMinutes(1));
        otpRepository.save(expired);

        mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"bob@example.com\",\"otp\":\"112233\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void repeatedMpinFailuresLockAccountAndRefreshRotationDetectsReuse() throws Exception {
        createRegisteredUser("9876500001", "carol@example.com", "2468", "USER");

        for (int i = 0; i < 4; i++) {
            mockMvc.perform(post("/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"mobileNumber\":\"9876500001\",\"mpin\":\"0000\"}"))
                    .andExpect(status().isUnauthorized());
        }

        // 5th wrong MPIN locks account (429)
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876500001\",\"mpin\":\"0000\"}"))
                .andExpect(status().isTooManyRequests());

        // Reset lockout and test valid login -> refresh -> replay detection -> logout
        var mpin = mpinRepository.findByMobileNumber("9876500001").orElseThrow();
        mpin.setLockedUntil(null);
        mpin.setFailedAttempts(0);
        mpinRepository.save(mpin);

        MvcResult loginRes = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876500001\",\"mpin\":\"2468\"}"))
                .andExpect(status().isOk())
                .andReturn();

        String access1 = extractField(loginRes.getResponse().getContentAsString(), "token");
        String refresh1 = extractField(loginRes.getResponse().getContentAsString(), "refreshToken");
        assertNotNull(access1);
        assertNotNull(refresh1);

        // Rotate refresh token
        MvcResult refreshRes = mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh1 + "\"}"))
                .andExpect(status().isOk())
                .andReturn();

        String refresh2 = extractField(refreshRes.getResponse().getContentAsString(), "refreshToken");
        assertNotEquals(refresh1, refresh2);

        // Replaying already-rotated refresh1 triggers theft detection and revokes family!
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh1 + "\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refresh2 + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void rbacProtectsAdminRoutesAndLogoutRevokesAccessToken() throws Exception {
        createRegisteredUser("9876500002", "user@example.com", "1357", "USER");
        createRegisteredUser("9876500003", "admin@example.com", "9753", "ADMIN");

        MvcResult userLogin = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876500002\",\"mpin\":\"1357\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String userToken = extractField(userLogin.getResponse().getContentAsString(), "token");

        // Regular USER denied on /auth/admin/users
        mockMvc.perform(get("/auth/admin/users")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());

        // Logout revokes current access session
        mockMvc.perform(post("/auth/logout")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk());

        mockMvc.perform(get("/auth/sessions")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isUnauthorized());

        // Admin user can access admin route
        MvcResult adminLogin = mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876500003\",\"mpin\":\"9753\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String adminToken = extractField(adminLogin.getResponse().getContentAsString(), "token");

        mockMvc.perform(get("/auth/admin/users")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    @Test
    void emailOtpLoginIssuesValidSessionTokensAndHandlesIncompleteSignupMobileUpdate() throws Exception {
        // 1. User starts signup with email + initial mobile, verifies OTP, abandons before MPIN
        mockMvc.perform(post("/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"retry@example.com\",\"mobileNumber\":\"9876500010\",\"fullName\":\"Retry User\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk());

        Otp firstOtp = otpRepository.findByEmailIgnoreCase("retry@example.com").orElseThrow();
        firstOtp.setOtp(jwtService.hashSecretValue("111222"));
        otpRepository.save(firstOtp);

        mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"retry@example.com\",\"mobileNumber\":\"9876500010\",\"otp\":\"111222\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk());

        // 2. User retries signup with SAME email and a NEW mobile, then completes MPIN setup (must not 500!)
        Otp retryOtp = otpRepository.findByEmailIgnoreCase("retry@example.com").orElseThrow();
        retryOtp.setLastSentAt(LocalDateTime.now().minusMinutes(2));
        retryOtp.setVerified(false);
        otpRepository.save(retryOtp);

        mockMvc.perform(post("/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"retry@example.com\",\"mobileNumber\":\"9876500011\",\"fullName\":\"Retry User\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk());

        Otp secondOtp = otpRepository.findByEmailIgnoreCase("retry@example.com").orElseThrow();
        secondOtp.setOtp(jwtService.hashSecretValue("333444"));
        otpRepository.save(secondOtp);

        MvcResult verifySignupRes = mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"retry@example.com\",\"mobileNumber\":\"9876500011\",\"otp\":\"333444\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk())
                .andReturn();

        String setupToken = extractField(verifySignupRes.getResponse().getContentAsString(), "setupToken");
        assertNotNull(setupToken);

        mockMvc.perform(post("/auth/mpin/set")
                        .header("Authorization", "Bearer " + setupToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"9876500011\",\"email\":\"retry@example.com\",\"mpin\":\"2580\",\"confirmMpin\":\"2580\"}"))
                .andExpect(status().isOk());

        // 3. User logs in via Email OTP -> verifyOtp MUST issue valid ACCESS token, refreshToken, and active session
        Otp resetCooldown = otpRepository.findByEmailIgnoreCase("retry@example.com").orElseThrow();
        resetCooldown.setLastSentAt(LocalDateTime.now().minusMinutes(2));
        otpRepository.save(resetCooldown);

        mockMvc.perform(post("/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"retry@example.com\",\"purpose\":\"LOGIN\"}"))
                .andExpect(status().isOk());

        Otp loginOtp = otpRepository.findByEmailIgnoreCase("retry@example.com").orElseThrow();
        loginOtp.setOtp(jwtService.hashSecretValue("777888"));
        otpRepository.save(loginOtp);

        MvcResult verifyLoginRes = mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"retry@example.com\",\"otp\":\"777888\",\"purpose\":\"LOGIN\"}"))
                .andExpect(status().isOk())
                .andReturn();

        String body = verifyLoginRes.getResponse().getContentAsString();
        String accessToken = extractField(body, "token");
        String refreshToken = extractField(body, "refreshToken");
        assertNotNull(accessToken);
        assertNotNull(refreshToken);

        // 4. Token works immediately on authenticated endpoints (/auth/sessions)
        mockMvc.perform(get("/auth/sessions")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk());

        // 5. Incomplete signup user (no MPIN set) cannot obtain a LOGIN session via OTP
        mockMvc.perform(post("/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"incomplete@example.com\",\"mobileNumber\":\"9876500022\",\"fullName\":\"Incomplete User\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk());
        Otp incOtp = otpRepository.findByEmailIgnoreCase("incomplete@example.com").orElseThrow();
        incOtp.setOtp(jwtService.hashSecretValue("445566"));
        otpRepository.save(incOtp);
        mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"incomplete@example.com\",\"mobileNumber\":\"9876500022\",\"otp\":\"445566\",\"purpose\":\"SIGNUP\"}"))
                .andExpect(status().isOk());

        Otp incLoginSend = otpRepository.findByEmailIgnoreCase("incomplete@example.com").orElseThrow();
        incLoginSend.setLastSentAt(LocalDateTime.now().minusMinutes(2));
        otpRepository.save(incLoginSend);
        mockMvc.perform(post("/auth/otp/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"incomplete@example.com\",\"purpose\":\"LOGIN\"}"))
                .andExpect(status().isOk());
        Otp incLoginOtp = otpRepository.findByEmailIgnoreCase("incomplete@example.com").orElseThrow();
        incLoginOtp.setOtp(jwtService.hashSecretValue("998877"));
        otpRepository.save(incLoginOtp);
        mockMvc.perform(post("/auth/otp/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"incomplete@example.com\",\"otp\":\"998877\",\"purpose\":\"LOGIN\"}"))
                .andExpect(status().isBadRequest());
    }

    private void createRegisteredUser(String mobile, String email, String mpin, String role) throws Exception {
        User user = new User(mobile, email, "Test User");
        user.setRole(role);
        user.setStatus("ACTIVE");
        userRepository.save(user);

        Otp otp = new Otp();
        otp.setEmail(email);
        otp.setMobileNumber(mobile);
        otp.setOtp(jwtService.hashSecretValue("123456"));
        otp.setVerified(true);
        otp.setVerifiedAt(LocalDateTime.now());
        otp.setCreatedAt(LocalDateTime.now());
        otp.setLastSentAt(LocalDateTime.now());
        otp.setExpiresAt(LocalDateTime.now().plusMinutes(5));
        otpRepository.save(otp);

        String setupToken = jwtService.generateMpinSetupToken(mobile, email);
        mockMvc.perform(post("/auth/mpin/set")
                        .header("Authorization", "Bearer " + setupToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mobileNumber\":\"" + mobile + "\",\"email\":\"" + email + "\",\"mpin\":\"" + mpin + "\",\"confirmMpin\":\"" + mpin + "\"}"))
                .andExpect(status().isOk());
    }

    private String extractField(String json, String field) {
        Matcher m = Pattern.compile("\"" + field + "\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        return m.find() ? m.group(1) : null;
    }
}
