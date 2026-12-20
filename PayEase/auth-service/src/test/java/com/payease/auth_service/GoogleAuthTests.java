package com.payease.auth_service;

import com.payease.auth_service.entity.Mpin;
import com.payease.auth_service.entity.User;
import com.payease.auth_service.repository.MpinRepository;
import com.payease.auth_service.repository.OtpRepository;
import com.payease.auth_service.repository.UserRepository;
import com.payease.auth_service.repository.UserSessionRepository;
import com.payease.auth_service.service.GoogleTokenVerifierService;
import com.payease.auth_service.service.JwtService;
import io.jsonwebtoken.Jwts;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.util.Base64;
import java.util.Date;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@TestPropertySource(properties = {
        "google.oauth.web-client-id=test-web-client-id.apps.googleusercontent.com",
        "google.oauth.android-client-id=test-android-client-id.apps.googleusercontent.com"
})
class GoogleAuthTests {

    private static final String TEST_KID = "test-google-kid-2026";
    private static final String WEB_CLIENT_ID = "test-web-client-id.apps.googleusercontent.com";
    private static final String ANDROID_CLIENT_ID = "test-android-client-id.apps.googleusercontent.com";

    private static KeyPair rsaKeyPair;
    private static String mockJwksJson;

    @TestConfiguration
    static class GoogleJwksTestConfig {
        @Bean
        @Primary
        GoogleTokenVerifierService googleTokenVerifierService() {
            return new GoogleTokenVerifierService() {
                @Override
                protected String fetchJwksJson() {
                    return mockJwksJson;
                }
            };
        }
    }

    @Autowired private WebApplicationContext context;
    @Autowired private Filter springSecurityFilterChain;
    @Autowired private UserRepository userRepository;
    @Autowired private MpinRepository mpinRepository;
    @Autowired private OtpRepository otpRepository;
    @Autowired private UserSessionRepository sessionRepository;
    @Autowired private BCryptPasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private GoogleTokenVerifierService googleTokenVerifierService;

    private MockMvc mockMvc;

    @BeforeAll
    static void generateTestRsaKeys() throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        rsaKeyPair = kpg.generateKeyPair();
        RSAPublicKey pub = (RSAPublicKey) rsaKeyPair.getPublic();
        String n = toBase64UrlUnsigned(pub.getModulus());
        String e = toBase64UrlUnsigned(pub.getPublicExponent());
        mockJwksJson = "{\"keys\":[{\"kty\":\"RSA\",\"alg\":\"RS256\",\"use\":\"sig\",\"kid\":\""
                + TEST_KID + "\",\"n\":\"" + n + "\",\"e\":\"" + e + "\"}]}";
    }

    private static String toBase64UrlUnsigned(BigInteger val) {
        byte[] bytes = val.toByteArray();
        if (bytes.length > 1 && bytes[0] == 0) {
            byte[] trimmed = new byte[bytes.length - 1];
            System.arraycopy(bytes, 1, trimmed, 0, trimmed.length);
            bytes = trimmed;
        }
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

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

    private String signGoogleToken(
            String sub,
            String email,
            boolean emailVerified,
            String name,
            String aud,
            String iss,
            long expOffsetMs) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .header().keyId(TEST_KID).and()
                .subject(sub)
                .issuer(iss)
                .claim("aud", aud)
                .claim("email", email)
                .claim("email_verified", emailVerified)
                .claim("name", name)
                .issuedAt(new Date(now - 5_000))
                .expiration(new Date(now + expOffsetMs))
                .signWith((RSAPrivateKey) rsaKeyPair.getPrivate(), Jwts.SIG.RS256)
                .compact();
    }

    @Test
    void existingEmailOtpUserSignsInDirectlyWithGoogleAndGetsApnyPayJwt() throws Exception {
        User existing = new User("9876543210", "simran.existing@gmail.com", "Simran Sharma");
        userRepository.save(existing);

        Mpin mpin = new Mpin();
        mpin.setMobileNumber("9876543210");
        mpin.setMpinHash(passwordEncoder.encode("1234"));
        mpinRepository.save(mpin);

        String idToken = signGoogleToken(
                "google-sub-existing-1",
                "simran.existing@gmail.com",
                true,
                "Simran Sharma",
                WEB_CLIENT_ID,
                "https://accounts.google.com",
                300_000L
        );

        MvcResult res = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + idToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.data.requiresMpinSetup").value(false))
                .andExpect(jsonPath("$.data.mobileNumber").value("9876543210"))
                .andExpect(jsonPath("$.data.email").value("simran.existing@gmail.com"))
                .andExpect(jsonPath("$.data.token").isNotEmpty())
                .andExpect(jsonPath("$.data.refreshToken").isNotEmpty())
                .andReturn();

        assertEquals(1, userRepository.count(), "Must link existing user without creating duplicates");
        User linked = userRepository.findByEmailIgnoreCase("simran.existing@gmail.com").orElseThrow();
        assertEquals("google-sub-existing-1", linked.getGoogleSub());

        String accessToken = extractJsonField(res.getResponse().getContentAsString(), "token");
        assertEquals("9876543210", jwtService.extractMobileNumber(accessToken));
    }

    @Test
    void firstTimeGoogleUserLogsInDirectlyWithJwtWithoutCreatingAccountOrMpin() throws Exception {
        String idToken = signGoogleToken(
                "google-sub-new-99",
                "newuser.google@gmail.com",
                true,
                "Aarav Patel",
                ANDROID_CLIENT_ID,
                "accounts.google.com",
                300_000L
        );

        MvcResult firstRes = mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + idToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.data.requiresMpinSetup").value(false))
                .andExpect(jsonPath("$.data.hasMpin").value(false))
                .andExpect(jsonPath("$.data.isNewUser").value(true))
                .andExpect(jsonPath("$.data.email").value("newuser.google@gmail.com"))
                .andExpect(jsonPath("$.data.fullName").value("Aarav Patel"))
                .andExpect(jsonPath("$.data.token").isNotEmpty())
                .andExpect(jsonPath("$.data.refreshToken").isNotEmpty())
                .andExpect(jsonPath("$.data.sessionId").isNotEmpty())
                .andReturn();

        String body = firstRes.getResponse().getContentAsString();
        String accessToken = extractJsonField(body, "token");
        String refreshToken = extractJsonField(body, "refreshToken");
        String sessionId = extractJsonField(body, "sessionId");

        assertEquals("newuser.google@gmail.com", jwtService.extractMobileNumber(accessToken));

        // Internal session check must succeed for email-subject Google sessions without mobileNumber
        mockMvc.perform(get("/auth/internal/session-valid")
                        .header("X-Internal-Service-Key", "test-internal-key-2026")
                        .param("mobileNumber", "newuser.google@gmail.com")
                        .param("sid", sessionId)
                        .param("ver", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valid").value(true));

        // Refresh token rotation must succeed for email-subject Google sessions
        mockMvc.perform(post("/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.data.token").isNotEmpty())
                .andExpect(jsonPath("$.data.email").value("newuser.google@gmail.com"));

        // Repeat Google Sign-In logs directly in without duplicate user rows
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + idToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.requiresMpinSetup").value(false))
                .andExpect(jsonPath("$.data.isNewUser").value(false))
                .andExpect(jsonPath("$.data.token").isNotEmpty());

        assertEquals(1, userRepository.count());
    }

    @Test
    void rejectsExpiredWrongAudienceUntrustedIssuerAndUnverifiedEmailTokens() throws Exception {
        String wrongAudience = signGoogleToken(
                "sub-1", "a@gmail.com", true, "Test", "attacker-client-id.apps.googleusercontent.com",
                "https://accounts.google.com", 300_000L);
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + wrongAudience + "\"}"))
                .andExpect(status().isUnauthorized());

        String wrongIssuer = signGoogleToken(
                "sub-1", "a@gmail.com", true, "Test", WEB_CLIENT_ID,
                "https://evil.example.com", 300_000L);
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + wrongIssuer + "\"}"))
                .andExpect(status().isUnauthorized());

        String expired = signGoogleToken(
                "sub-1", "a@gmail.com", true, "Test", WEB_CLIENT_ID,
                "https://accounts.google.com", -300_000L);
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + expired + "\"}"))
                .andExpect(status().isUnauthorized());

        String unverifiedEmail = signGoogleToken(
                "sub-1", "a@gmail.com", false, "Test", WEB_CLIENT_ID,
                "https://accounts.google.com", 300_000L);
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + unverifiedEmail + "\"}"))
                .andExpect(status().isUnauthorized());

        String tampered = signGoogleToken(
                "sub-1", "a@gmail.com", true, "Test", WEB_CLIENT_ID,
                "https://accounts.google.com", 300_000L) + "tamper";
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + tampered + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void blocksFrozenAccountAndMismatchedGoogleSubAndExposesPublicConfigOnly() throws Exception {
        User frozen = new User("9876543219", "frozen@gmail.com", "Frozen User");
        frozen.setStatus("FROZEN");
        frozen.setGoogleSub("google-sub-real");
        userRepository.save(frozen);

        String validForFrozen = signGoogleToken(
                "google-sub-real", "frozen@gmail.com", true, "Frozen User", WEB_CLIENT_ID,
                "https://accounts.google.com", 300_000L);
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + validForFrozen + "\"}"))
                .andExpect(status().isForbidden());

        String subMismatch = signGoogleToken(
                "google-sub-other", "frozen@gmail.com", true, "Impostor", WEB_CLIENT_ID,
                "https://accounts.google.com", 300_000L);
        mockMvc.perform(post("/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"" + subMismatch + "\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/auth/google/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true))
                .andExpect(jsonPath("$.data.webClientId").value(WEB_CLIENT_ID));
    }

    @Test
    void returns503WhenNoGoogleClientIdsConfigured() {
        GoogleTokenVerifierService unconfigured = new GoogleTokenVerifierService();
        IllegalStateException ex = assertThrows(
                IllegalStateException.class,
                () -> unconfigured.verifyIdToken("header.payload.signature")
        );
        assertTrue(ex.getMessage().contains("Google Sign-In is not configured"));
        assertTrue(googleTokenVerifierService.getAllowedAudiences().contains(WEB_CLIENT_ID));
    }

    private String extractJsonField(String json, String fieldName) {
        Matcher matcher = Pattern.compile("\"" + fieldName + "\"\\s*:\\s*\"([^\"]+)\"").matcher(json);
        assertTrue(matcher.find(), "Expected JSON field '" + fieldName + "' in: " + json);
        return matcher.group(1);
    }
}
