package com.payease.auth_service.service;

import com.payease.auth_service.dto.OtpRequest;
import com.payease.auth_service.dto.OtpVerifyRequest;
import com.payease.auth_service.dto.SetMpinRequest;
import com.payease.auth_service.entity.AuditLog;
import com.payease.auth_service.entity.Mpin;
import com.payease.auth_service.entity.Otp;
import com.payease.auth_service.entity.User;
import com.payease.auth_service.entity.UserSession;
import com.payease.auth_service.mail.EmailOtpService;
import com.payease.auth_service.repository.AuditLogRepository;
import com.payease.auth_service.repository.MpinRepository;
import com.payease.auth_service.repository.OtpRepository;
import com.payease.auth_service.repository.UserRepository;
import com.payease.auth_service.repository.UserSessionRepository;
import com.payease.auth_service.sms.SmsGatewayService;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class OtpService {

    private static final Pattern INDIAN_MOBILE_PATTERN = Pattern.compile("^[6-9]\\d{9}$");
    private static final Pattern TEN_DIGITS_PATTERN = Pattern.compile("^\\d{10}$");
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final Pattern SIX_DIGIT_OTP_PATTERN = Pattern.compile("^\\d{6}$");
    private static final Pattern FOUR_DIGIT_MPIN_PATTERN = Pattern.compile("^\\d{4}$");

    @Autowired private OtpRepository otpRepository;
    @Autowired private JwtService jwtService;
    @Autowired private UserRepository userRepository;
    @Autowired private MpinRepository mpinRepository;
    @Autowired private UserSessionRepository sessionRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private BCryptPasswordEncoder passwordEncoder;
    @Autowired private EmailOtpService emailOtpService;
    @Autowired private SmsGatewayService smsGatewayService;
    @Autowired private GoogleTokenVerifierService googleTokenVerifierService;

    @Value("${otp.expiry-minutes:5}")
    private int otpExpiryMinutes;

    @Value("${otp.resend-cooldown-seconds:60}")
    private int resendCooldownSeconds;

    @Value("${otp.max-attempts:5}")
    private int maxAttempts;

    @Value("${otp.lockout-minutes:15}")
    private int lockoutMinutes;

    @Value("${mpin.max-attempts:5}")
    private int mpinMaxAttempts;

    @Value("${mpin.lockout-minutes:15}")
    private int mpinLockoutMinutes;

    @Value("${app.environment:local}")
    private String appEnvironment;

    @Value("${customer.service.url:http://127.0.0.1:8082}")
    private String customerServiceUrl;

    @Value("${internal.service.key:}")
    private String internalServiceKey;

    private final SecureRandom secureRandom = new SecureRandom();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3))
            .build();

    @PostConstruct
    public void backfillDefaultDemoEmail() {
        if ("production".equalsIgnoreCase(appEnvironment) || "prod".equalsIgnoreCase(appEnvironment)) {
            return;
        }
        try {
            userRepository.findByMobileNumber("9876543210").ifPresent(u -> {
                if (u.getEmail() == null || u.getEmail().isBlank()) {
                    u.setEmail("9876543210@apnypay.com");
                    if (u.getFullName() == null || u.getFullName().isBlank()) {
                        u.setFullName("ApnyPay Member");
                    }
                    userRepository.save(u);
                }
            });
        } catch (Exception ignored) {
        }
    }

    public String validateIndianMobile(String rawMobile) {
        if (rawMobile == null || rawMobile.trim().isEmpty()) {
            throw new IllegalArgumentException("Please enter your mobile number.");
        }
        String mobile = rawMobile.trim();
        if (!TEN_DIGITS_PATTERN.matcher(mobile).matches()) {
            throw new IllegalArgumentException("Mobile number must be exactly 10 digits.");
        }
        if (!INDIAN_MOBILE_PATTERN.matcher(mobile).matches()) {
            throw new IllegalArgumentException("Please enter a valid mobile number.");
        }
        return mobile;
    }

    public String validateEmail(String rawEmail) {
        if (rawEmail == null || rawEmail.trim().isEmpty()) {
            throw new IllegalArgumentException("Please enter your email address.");
        }
        String email = rawEmail.trim().toLowerCase();
        if (!EMAIL_PATTERN.matcher(email).matches()) {
            throw new IllegalArgumentException("Please enter a valid email address.");
        }
        return email;
    }

    public Map<String, Object> checkMobileStatus(String rawMobile) {
        String mobile = validateIndianMobile(rawMobile);
        boolean hasUser = userRepository.findByMobileNumber(mobile).isPresent();
        boolean hasMpin = mpinRepository.findByMobileNumber(mobile).isPresent();
        Map<String, Object> status = new HashMap<>();
        status.put("mobileNumber", mobile);
        status.put("registered", hasUser);
        status.put("hasMpin", hasMpin);
        return status;
    }

    public Map<String, Object> checkAccountStatus(String rawEmail, String rawMobile) {
        Map<String, Object> status = new HashMap<>();
        boolean emailRegistered = false;
        boolean mobileRegistered = false;
        boolean hasMpin = false;

        if (rawEmail != null && !rawEmail.trim().isEmpty()) {
            String email = validateEmail(rawEmail);
            Optional<User> byEmail = resolveOrSyncUserByEmail(email);
            emailRegistered = byEmail.isPresent();
            if (byEmail.isPresent() && byEmail.get().getMobileNumber() != null) {
                hasMpin = mpinRepository.findByMobileNumber(byEmail.get().getMobileNumber()).isPresent();
            }
            status.put("email", email);
        }

        if (rawMobile != null && !rawMobile.trim().isEmpty()) {
            String mobile = validateIndianMobile(rawMobile);
            mobileRegistered = userRepository.findByMobileNumber(mobile).isPresent();
            hasMpin = hasMpin || mpinRepository.findByMobileNumber(mobile).isPresent();
            status.put("mobileNumber", mobile);
        }

        status.put("emailRegistered", emailRegistered);
        status.put("mobileRegistered", mobileRegistered);
        status.put("registered", emailRegistered || mobileRegistered);
        status.put("hasMpin", hasMpin);
        return status;
    }

    private Optional<User> resolveOrSyncUserByEmail(String email) {
        Optional<User> existing = userRepository.findByEmailIgnoreCase(email);
        if (existing.isPresent()) {
            return existing;
        }
        try {
            var builder = HttpRequest.newBuilder()
                    .uri(URI.create(customerServiceUrl + "/customer/by-email?email="
                            + URLEncoder.encode(email, StandardCharsets.UTF_8)))
                    .timeout(Duration.ofSeconds(3))
                    .GET();
            if (internalServiceKey != null && !internalServiceKey.isBlank()) {
                builder.header("X-Internal-Service-Key", internalServiceKey);
            }
            HttpResponse<String> resp = httpClient.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200) {
                String body = resp.body();
                String mobile = extractJsonString(body, "mobile");
                String name = extractJsonString(body, "name");
                if (name.isBlank()) name = "ApnyPay Member";
                if (!mobile.isBlank()) {
                    User user = userRepository.findByMobileNumber(mobile).orElse(new User(mobile));
                    user.setEmail(email);
                    user.setFullName(name);
                    return Optional.of(userRepository.save(user));
                }
            }
        } catch (Exception ignored) {
        }
        return Optional.empty();
    }

    private String extractJsonString(String json, String fieldName) {
        if (json == null) return "";
        java.util.regex.Matcher m = Pattern.compile("\"" + fieldName + "\"\\s*:\\s*\"([^\"]*)\"").matcher(json);
        return m.find() ? m.group(1) : "";
    }

    public String generateOtp() {
        return String.valueOf(100000 + secureRandom.nextInt(900000));
    }

    public Map<String, Object> sendOtp(OtpRequest request, String ipAddress) {
        if (request.getEmail() != null || request.getMobileNumber() == null || request.getMobileNumber().isBlank()) {
            return sendEmailOtp(
                    request.getEmail(),
                    request.getMobileNumber(),
                    request.getFullName(),
                    request.getPurpose(),
                    ipAddress
            );
        }
        return sendLegacyMobileOtp(request.getMobileNumber(), request.getPurpose(), ipAddress);
    }

    public Map<String, Object> sendEmailOtp(String rawEmail, String rawMobile, String fullName, String purpose, String ipAddress) {
        String email = validateEmail(rawEmail);
        LocalDateTime now = LocalDateTime.now();

        String resolvedMobile = null;
        String recipientName = fullName;

        if ("SIGNUP".equalsIgnoreCase(purpose)) {
            if (rawMobile != null && !rawMobile.trim().isEmpty()) {
                resolvedMobile = validateIndianMobile(rawMobile);
                boolean mobileUser = userRepository.findByMobileNumber(resolvedMobile).isPresent();
                boolean mobileMpin = mpinRepository.findByMobileNumber(resolvedMobile).isPresent();
                if (mobileUser && mobileMpin) {
                    throw new IllegalStateException("This mobile number is already registered.");
                }
            }
            Optional<User> existingEmail = resolveOrSyncUserByEmail(email);
            if (existingEmail.isPresent()
                    && mpinRepository.findByMobileNumber(existingEmail.get().getMobileNumber()).isPresent()) {
                throw new IllegalStateException("This email address is already registered.");
            }
        } else {
            User user = resolveOrSyncUserByEmail(email)
                    .orElseThrow(() -> new NoSuchElementException("No ApnyPay account found with this email address."));
            if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                audit(email, user.getMobileNumber(), "OTP_SEND", "BLOCKED", ipAddress, "Account status: " + user.getStatus());
                throw new AccessDeniedException("This account is frozen or locked. Please contact ApnyPay support.");
            }
            resolvedMobile = user.getMobileNumber();
            if (recipientName == null || recipientName.isBlank()) {
                recipientName = user.getFullName();
            }
        }

        Otp otpEntity = otpRepository.findByEmailIgnoreCase(email).orElse(new Otp());

        if (otpEntity.getLockedUntil() != null && now.isBefore(otpEntity.getLockedUntil())) {
            audit(email, resolvedMobile, "OTP_SEND", "BLOCKED", ipAddress, "OTP lockout active");
            throw new SecurityException("Too many incorrect attempts. Please try again later.");
        }

        if (otpEntity.getLastSentAt() != null && !otpEntity.isVerified()) {
            long elapsedSeconds = Duration.between(otpEntity.getLastSentAt(), now).getSeconds();
            if (elapsedSeconds < resendCooldownSeconds) {
                long remaining = resendCooldownSeconds - elapsedSeconds;
                throw new SecurityException("Please wait " + remaining + " seconds before requesting a new OTP.");
            }
        }

        String generatedOtpValue = generateOtp();
        emailOtpService.sendOtpEmail(email, recipientName, generatedOtpValue, otpExpiryMinutes);

        // Store HMAC-SHA256 hash of OTP, never plaintext
        otpEntity.setEmail(email);
        otpEntity.setMobileNumber(resolvedMobile);
        otpEntity.setOtp(jwtService.hashSecretValue(generatedOtpValue));
        otpEntity.setVerified(false);
        otpEntity.setVerifiedAt(null);
        otpEntity.setMpinSetupConsumed(false);
        otpEntity.setFailedAttempts(0);
        otpEntity.setLockedUntil(null);
        otpEntity.setCreatedAt(now);
        otpEntity.setLastSentAt(now);
        otpEntity.setExpiresAt(now.plusMinutes(otpExpiryMinutes));

        otpRepository.save(otpEntity);
        audit(email, resolvedMobile, "OTP_SENT", "SUCCESS", ipAddress, "Purpose=" + (purpose == null ? "LOGIN" : purpose));

        Map<String, Object> result = new HashMap<>();
        result.put("email", email);
        result.put("expiresInSeconds", otpExpiryMinutes * 60);
        result.put("cooldownSeconds", resendCooldownSeconds);
        result.put("providerMode", emailOtpService.getProviderMode());
        return result;
    }

    private Map<String, Object> sendLegacyMobileOtp(String rawMobile, String purpose, String ipAddress) {
        String mobileNumber = validateIndianMobile(rawMobile);
        LocalDateTime now = LocalDateTime.now();

        if ("SIGNUP".equalsIgnoreCase(purpose)) {
            boolean userExists = userRepository.findByMobileNumber(mobileNumber).isPresent();
            boolean mpinExists = mpinRepository.findByMobileNumber(mobileNumber).isPresent();
            if (userExists && mpinExists) {
                throw new IllegalStateException("This mobile number is already registered.");
            }
        } else if ("LOGIN".equalsIgnoreCase(purpose) || "RESET_MPIN".equalsIgnoreCase(purpose)) {
            User user = userRepository.findByMobileNumber(mobileNumber)
                    .orElseThrow(() -> new NoSuchElementException("Mobile number is not registered. Please sign up first."));
            if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
                throw new AccessDeniedException("This account is frozen or locked.");
            }
        }

        Otp otpEntity = otpRepository.findByMobileNumber(mobileNumber).orElse(new Otp());

        if (otpEntity.getLockedUntil() != null && now.isBefore(otpEntity.getLockedUntil())) {
            throw new SecurityException("Too many incorrect attempts. Please try again later.");
        }

        if (otpEntity.getLastSentAt() != null && !otpEntity.isVerified()) {
            long elapsedSeconds = Duration.between(otpEntity.getLastSentAt(), now).getSeconds();
            if (elapsedSeconds < resendCooldownSeconds) {
                long remaining = resendCooldownSeconds - elapsedSeconds;
                throw new SecurityException("Please wait " + remaining + " seconds before requesting a new OTP.");
            }
        }

        String generatedOtpValue = generateOtp();
        smsGatewayService.sendOtpSms(mobileNumber, generatedOtpValue, otpExpiryMinutes);

        otpEntity.setMobileNumber(mobileNumber);
        otpEntity.setOtp(jwtService.hashSecretValue(generatedOtpValue));
        otpEntity.setVerified(false);
        otpEntity.setVerifiedAt(null);
        otpEntity.setMpinSetupConsumed(false);
        otpEntity.setFailedAttempts(0);
        otpEntity.setLockedUntil(null);
        otpEntity.setCreatedAt(now);
        otpEntity.setLastSentAt(now);
        otpEntity.setExpiresAt(now.plusMinutes(otpExpiryMinutes));

        otpRepository.save(otpEntity);
        audit(mobileNumber, mobileNumber, "OTP_SENT_SMS", "SUCCESS", ipAddress, "Legacy SMS flow");

        Map<String, Object> result = new HashMap<>();
        result.put("expiresInSeconds", otpExpiryMinutes * 60);
        result.put("cooldownSeconds", resendCooldownSeconds);
        result.put("providerMode", smsGatewayService.getProviderMode());
        return result;
    }

    @Transactional(noRollbackFor = {
            BadCredentialsException.class,
            SecurityException.class,
            IllegalArgumentException.class,
            IllegalStateException.class,
            AccessDeniedException.class
    })
    public Map<String, Object> verifyOtp(OtpVerifyRequest request, String deviceInfo, String ipAddress) {
        String rawOtp = request.getOtp();
        if (rawOtp == null || rawOtp.trim().isEmpty()) {
            throw new IllegalArgumentException("Please enter the OTP.");
        }
        String otp = rawOtp.trim();
        if (!SIX_DIGIT_OTP_PATTERN.matcher(otp).matches()) {
            throw new IllegalArgumentException("Invalid OTP. Please try again.");
        }

        boolean byEmail = request.getEmail() != null && !request.getEmail().trim().isEmpty();
        Otp otpEntity;
        String normalizedEmail = null;
        String normalizedMobile = null;

        if (byEmail) {
            normalizedEmail = validateEmail(request.getEmail());
            otpEntity = otpRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
            if (request.getMobileNumber() != null && !request.getMobileNumber().trim().isEmpty()) {
                normalizedMobile = validateIndianMobile(request.getMobileNumber());
            }
        } else {
            normalizedMobile = validateIndianMobile(request.getMobileNumber());
            otpEntity = otpRepository.findByMobileNumber(normalizedMobile).orElse(null);
        }

        if (otpEntity == null) {
            throw new IllegalArgumentException("Invalid OTP. Please try again.");
        }

        LocalDateTime now = LocalDateTime.now();

        if (otpEntity.getLockedUntil() != null && now.isBefore(otpEntity.getLockedUntil())) {
            throw new SecurityException("Too many incorrect attempts. Please try again later.");
        }

        if (otpEntity.isVerified() || otpEntity.getExpiresAt() == null || now.isAfter(otpEntity.getExpiresAt())) {
            throw new IllegalStateException("OTP has expired.");
        }

        if (!jwtService.verifyHashedSecret(otp, otpEntity.getOtp())) {
            int attempts = otpEntity.getFailedAttempts() + 1;
            otpEntity.setFailedAttempts(attempts);
            if (attempts >= maxAttempts) {
                otpEntity.setLockedUntil(now.plusMinutes(lockoutMinutes));
                otpRepository.save(otpEntity);
                audit(normalizedEmail != null ? normalizedEmail : normalizedMobile, otpEntity.getMobileNumber(),
                        "OTP_LOCKOUT", "BLOCKED", ipAddress, "Max OTP attempts reached");
                throw new SecurityException("Too many incorrect attempts. Please try again later.");
            }
            otpRepository.save(otpEntity);
            audit(normalizedEmail != null ? normalizedEmail : normalizedMobile, otpEntity.getMobileNumber(),
                    "OTP_VERIFY_FAILED", "FAILURE", ipAddress, "Attempt " + attempts + "/" + maxAttempts);
            throw new IllegalArgumentException("Invalid OTP. Please try again.");
        }

        // Invalidate OTP immediately after successful verification (prevents replay/reuse)
        otpEntity.setVerified(true);
        otpEntity.setVerifiedAt(now);
        otpEntity.setMpinSetupConsumed(false);
        otpEntity.setFailedAttempts(0);
        otpEntity.setLockedUntil(null);
        if (normalizedMobile != null && (otpEntity.getMobileNumber() == null || otpEntity.getMobileNumber().isBlank())) {
            otpEntity.setMobileNumber(normalizedMobile);
        }
        otpRepository.save(otpEntity);

        String mobileForUser = normalizedMobile != null ? normalizedMobile : otpEntity.getMobileNumber();
        String emailForUser = normalizedEmail != null ? normalizedEmail : otpEntity.getEmail();

        User user = null;
        if (emailForUser != null) {
            user = userRepository.findByEmailIgnoreCase(emailForUser).orElse(null);
        }
        if (user == null && mobileForUser != null) {
            user = userRepository.findByMobileNumber(mobileForUser).orElse(null);
        }
        if (user == null) {
            user = new User();
        }
        String purpose = request.getPurpose() == null ? "LOGIN" : request.getPurpose().trim().toUpperCase();

        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new AccessDeniedException("This account is frozen or locked.");
        }
        if (mobileForUser != null) {
            if (user.getMobileNumber() == null || user.getMobileNumber().isBlank()) {
                user.setMobileNumber(mobileForUser);
            } else if ("SIGNUP".equals(purpose)
                    && !mobileForUser.equals(user.getMobileNumber())
                    && mpinRepository.findByMobileNumber(user.getMobileNumber()).isEmpty()
                    && userRepository.findByMobileNumber(mobileForUser).isEmpty()) {
                // Allow updating mobile number for an incomplete signup that has not set an MPIN yet
                user.setMobileNumber(mobileForUser);
            }
        }
        if (emailForUser != null && (user.getEmail() == null || user.getEmail().isBlank())) {
            user.setEmail(emailForUser);
        }
        if (request.getFullName() != null && !request.getFullName().isBlank()) {
            user.setFullName(request.getFullName().trim());
        }
        user = userRepository.save(user);

        String subject = user.getMobileNumber() != null ? user.getMobileNumber() : user.getEmail();
        String setupToken = jwtService.generateMpinSetupToken(subject, user.getEmail());

        Map<String, Object> result = new HashMap<>();
        result.put("setupToken", setupToken);
        result.put("mobileNumber", user.getMobileNumber());
        result.put("email", user.getEmail());
        result.put("role", user.getRole());

        // Only create an active login session for LOGIN verification when user has finished setting an MPIN
        if (!"SIGNUP".equals(purpose) && !"RESET_MPIN".equals(purpose)) {
            boolean hasMpin = user.getMobileNumber() != null
                    && mpinRepository.findByMobileNumber(user.getMobileNumber()).isPresent();
            if (!hasMpin) {
                audit(subject, user.getMobileNumber(), "LOGIN_OTP_BLOCKED", "BLOCKED", ipAddress, "MPIN setup incomplete");
                throw new IllegalStateException("Account setup is incomplete. Please finish registration and set your MPIN first.");
            }
            SessionTokens tokens = createSessionForUser(user, deviceInfo, ipAddress);
            result.put("token", tokens.accessToken());
            result.put("refreshToken", tokens.refreshToken());
            result.put("sessionId", tokens.sessionId());
            result.put("tokenType", "Bearer");
            result.put("expiresIn", jwtService.getAccessExpirationSeconds());
        }

        audit(subject, user.getMobileNumber(), "OTP_VERIFIED", "SUCCESS", ipAddress, "Purpose=" + purpose);
        return result;
    }

    @Transactional
    public String setMpin(SetMpinRequest request, String authenticatedSubject, String ipAddress) {
        if (authenticatedSubject == null || authenticatedSubject.isBlank()) {
            throw new AccessDeniedException("OTP verification token is required before setting MPIN.");
        }

        String mobileNumber = validateIndianMobile(request.getMobileNumber());
        String mpin = request.getMpin() == null ? "" : request.getMpin().trim();

        if (!FOUR_DIGIT_MPIN_PATTERN.matcher(mpin).matches()) {
            throw new IllegalArgumentException("MPIN must be exactly 4 numeric digits.");
        }
        if (request.getConfirmMpin() == null || !mpin.equals(request.getConfirmMpin().trim())) {
            throw new IllegalArgumentException("MPIN and Confirm MPIN do not match.");
        }

        String normalizedEmail = (request.getEmail() != null && !request.getEmail().trim().isEmpty())
                ? validateEmail(request.getEmail())
                : null;

        // Verify ownership between authenticated subject and target account
        boolean matchesMobile = authenticatedSubject.equals(mobileNumber);
        boolean matchesEmail = normalizedEmail != null && authenticatedSubject.equalsIgnoreCase(normalizedEmail);
        if (!matchesMobile && !matchesEmail) {
            audit(authenticatedSubject, mobileNumber, "MPIN_SET_DENIED", "BLOCKED", ipAddress, "Subject mismatch");
            throw new AccessDeniedException("You are not authorized to set MPIN for this account.");
        }

        // Require a freshly verified, unconsumed OTP within the last 15 minutes
        Optional<Otp> otpOpt = normalizedEmail != null
                ? otpRepository.findByEmailIgnoreCase(normalizedEmail)
                : otpRepository.findByMobileNumber(mobileNumber);
        if (otpOpt.isEmpty()) {
            otpOpt = otpRepository.findByMobileNumber(mobileNumber);
        }

        Otp otpEntity = otpOpt.orElseThrow(() ->
                new AccessDeniedException("Please verify your Email OTP before setting or resetting your MPIN."));

        LocalDateTime now = LocalDateTime.now();
        if (!otpEntity.isVerified()
                || otpEntity.isMpinSetupConsumed()
                || otpEntity.getVerifiedAt() == null
                || now.isAfter(otpEntity.getVerifiedAt().plusMinutes(15))) {
            audit(authenticatedSubject, mobileNumber, "MPIN_SET_DENIED", "BLOCKED", ipAddress, "Missing/consumed/expired OTP proof");
            throw new AccessDeniedException("OTP verification has expired or already been used. Please request a new OTP.");
        }

        otpEntity.setMpinSetupConsumed(true);
        otpRepository.save(otpEntity);

        User user = userRepository.findByMobileNumber(mobileNumber).orElse(null);
        if (user != null && normalizedEmail != null
                && user.getEmail() != null && !user.getEmail().isBlank()
                && !user.getEmail().equalsIgnoreCase(normalizedEmail)
                && mpinRepository.findByMobileNumber(mobileNumber).isPresent()) {
            throw new IllegalStateException("This mobile number is already registered with another account.");
        }
        if (user == null && normalizedEmail != null) {
            User byEmail = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
            if (byEmail != null) {
                if (byEmail.getMobileNumber() == null
                        || mpinRepository.findByMobileNumber(byEmail.getMobileNumber()).isEmpty()) {
                    byEmail.setMobileNumber(mobileNumber);
                    user = byEmail;
                } else {
                    throw new IllegalStateException("This email address is already registered with another account.");
                }
            }
        }
        if (user == null) {
            user = new User(mobileNumber);
        }
        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new AccessDeniedException("This account is frozen or locked.");
        }
        if (normalizedEmail != null) {
            User conflictByEmail = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
            if (conflictByEmail != null && !Objects.equals(conflictByEmail.getId(), user.getId())) {
                if (conflictByEmail.getMobileNumber() == null
                        || mpinRepository.findByMobileNumber(conflictByEmail.getMobileNumber()).isEmpty()) {
                    conflictByEmail.setEmail(null);
                    userRepository.saveAndFlush(conflictByEmail);
                } else {
                    throw new IllegalStateException("This email address is already registered with another account.");
                }
            }
            user.setEmail(normalizedEmail);
        }
        if (request.getFullName() != null && !request.getFullName().trim().isEmpty()) {
            user.setFullName(request.getFullName().trim());
        }
        userRepository.save(user);

        Mpin mpinEntity = mpinRepository.findByMobileNumber(mobileNumber).orElse(new Mpin());
        mpinEntity.setMobileNumber(mobileNumber);
        mpinEntity.setMpinHash(passwordEncoder.encode(mpin));
        mpinEntity.setFailedAttempts(0);
        mpinEntity.setLockedUntil(null);
        mpinRepository.save(mpinEntity);

        audit(mobileNumber, mobileNumber, "MPIN_SET", "SUCCESS", ipAddress, "MPIN updated securely");
        return "MPIN Set Successfully";
    }

    @Transactional(noRollbackFor = {
            BadCredentialsException.class,
            SecurityException.class,
            IllegalArgumentException.class,
            IllegalStateException.class,
            AccessDeniedException.class
    })
    public Map<String, Object> login(String rawMobile, String rawMpin, String deviceInfo, String ipAddress) {
        String mobileNumber = validateIndianMobile(rawMobile);
        String mpin = rawMpin == null ? "" : rawMpin.trim();

        if (!FOUR_DIGIT_MPIN_PATTERN.matcher(mpin).matches()) {
            throw new IllegalArgumentException("MPIN must be exactly 4 numeric digits.");
        }

        User user = verifyMpinCore(mobileNumber, mpin, ipAddress, "MPIN_LOGIN");
        SessionTokens tokens = createSessionForUser(user, deviceInfo, ipAddress);

        Map<String, Object> data = new HashMap<>();
        data.put("mobileNumber", mobileNumber);
        data.put("email", user.getEmail());
        data.put("role", user.getRole());
        data.put("token", tokens.accessToken());
        data.put("refreshToken", tokens.refreshToken());
        data.put("sessionId", tokens.sessionId());
        data.put("tokenType", "Bearer");
        data.put("expiresIn", jwtService.getAccessExpirationSeconds());
        return data;
    }

    @Transactional(noRollbackFor = {
            BadCredentialsException.class,
            SecurityException.class,
            IllegalArgumentException.class,
            IllegalStateException.class,
            AccessDeniedException.class
    })
    public Map<String, Object> verifyMpinInternal(String rawMobile, String rawMpin, String ipAddress) {
        String identifier = rawMobile == null ? "" : rawMobile.trim();
        String mobileNumber;
        if (identifier.contains("@")) {
            User byEmail = userRepository.findByEmailIgnoreCase(identifier)
                    .orElseThrow(() -> new BadCredentialsException("Account not found."));
            if (byEmail.getMobileNumber() == null || byEmail.getMobileNumber().isBlank()) {
                throw new IllegalStateException("Please link your mobile number and set a 4-digit MPIN in Settings before sending money.");
            }
            mobileNumber = byEmail.getMobileNumber();
        } else {
            mobileNumber = validateIndianMobile(identifier);
        }
        String mpin = rawMpin == null ? "" : rawMpin.trim();
        if (!FOUR_DIGIT_MPIN_PATTERN.matcher(mpin).matches()) {
            throw new IllegalArgumentException("MPIN must be exactly 4 numeric digits.");
        }
        User user = verifyMpinCore(mobileNumber, mpin, ipAddress, "TXN_MPIN_VERIFY");
        return Map.of(
                "valid", true,
                "mobileNumber", user.getMobileNumber(),
                "status", user.getStatus(),
                "role", user.getRole()
        );
    }

    private User verifyMpinCore(String mobileNumber, String mpin, String ipAddress, String auditAction) {
        User user = userRepository.findByMobileNumber(mobileNumber)
                .orElseThrow(() -> new BadCredentialsException("Mobile number not registered."));

        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            audit(mobileNumber, mobileNumber, auditAction, "BLOCKED", ipAddress, "Account status=" + user.getStatus());
            throw new AccessDeniedException("This account is frozen or locked. Please contact support.");
        }

        Mpin mpinEntity = mpinRepository.findByMobileNumber(mobileNumber)
                .orElseThrow(() -> new IllegalStateException("MPIN not set. Please set MPIN first."));

        LocalDateTime now = LocalDateTime.now();
        if (mpinEntity.getLockedUntil() != null && now.isBefore(mpinEntity.getLockedUntil())) {
            audit(mobileNumber, mobileNumber, auditAction, "BLOCKED", ipAddress, "MPIN temporarily locked");
            throw new SecurityException("Too many incorrect MPIN attempts. Account locked for " + mpinLockoutMinutes + " minutes.");
        }

        if (!passwordEncoder.matches(mpin, mpinEntity.getMpinHash())) {
            int failures = mpinEntity.getFailedAttempts() + 1;
            mpinEntity.setFailedAttempts(failures);
            if (failures >= mpinMaxAttempts) {
                mpinEntity.setLockedUntil(now.plusMinutes(mpinLockoutMinutes));
                mpinRepository.save(mpinEntity);
                audit(mobileNumber, mobileNumber, "MPIN_LOCKOUT", "BLOCKED", ipAddress, "Locked after " + failures + " wrong MPIN attempts");
                throw new SecurityException("Too many incorrect MPIN attempts. Account locked for " + mpinLockoutMinutes + " minutes.");
            }
            mpinRepository.save(mpinEntity);
            audit(mobileNumber, mobileNumber, auditAction, "FAILURE", ipAddress, "Invalid MPIN attempt " + failures + "/" + mpinMaxAttempts);
            throw new BadCredentialsException("Invalid MPIN (" + (mpinMaxAttempts - failures) + " attempt(s) remaining).");
        }

        if (mpinEntity.getFailedAttempts() != 0 || mpinEntity.getLockedUntil() != null) {
            mpinEntity.setFailedAttempts(0);
            mpinEntity.setLockedUntil(null);
            mpinRepository.save(mpinEntity);
        }

        audit(mobileNumber, mobileNumber, auditAction, "SUCCESS", ipAddress, "Verified");
        return user;
    }

    @Transactional(noRollbackFor = {
            BadCredentialsException.class,
            AccessDeniedException.class,
            IllegalArgumentException.class,
            IllegalStateException.class
    })
    public Map<String, Object> authenticateWithGoogle(String rawIdToken, String deviceInfo, String ipAddress) {
        GoogleTokenVerifierService.GoogleUserClaims claims = googleTokenVerifierService.verifyIdToken(rawIdToken);

        User user = userRepository.findByGoogleSub(claims.sub()).orElse(null);
        if (user == null) {
            user = resolveOrSyncUserByEmail(claims.email()).orElse(null);
        }

        if (user != null && user.getGoogleSub() != null && !user.getGoogleSub().isBlank()
                && !user.getGoogleSub().equals(claims.sub())) {
            audit(claims.email(), user.getMobileNumber(), "GOOGLE_LOGIN", "BLOCKED", ipAddress, "Google subject mismatch");
            throw new AccessDeniedException("This email is already linked to a different Google account.");
        }

        if (user != null && !"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            audit(claims.email(), user.getMobileNumber(), "GOOGLE_LOGIN", "BLOCKED", ipAddress, "Account status=" + user.getStatus());
            throw new AccessDeniedException("This account is frozen or locked. Please contact ApnyPay support.");
        }

        boolean isNewUser = (user == null);
        if (user == null) {
            user = new User();
            user.setStatus("ACTIVE");
            user.setRole("USER");
        }
        if (user.getGoogleSub() == null || user.getGoogleSub().isBlank()) {
            user.setGoogleSub(claims.sub());
        }
        if (user.getEmail() == null || user.getEmail().isBlank()) {
            user.setEmail(claims.email());
        }
        if (user.getFullName() == null || user.getFullName().isBlank()
                || "ApnyPay Member".equalsIgnoreCase(user.getFullName())
                || "PayEase Member".equalsIgnoreCase(user.getFullName())) {
            user.setFullName(claims.fullName());
        }
        user = userRepository.save(user);

        boolean hasMpin = user.getMobileNumber() != null
                && !user.getMobileNumber().isBlank()
                && mpinRepository.findByMobileNumber(user.getMobileNumber()).isPresent();

        syncGoogleProfileWithCustomerService(user.getEmail(), user.getFullName(), user.getMobileNumber());

        SessionTokens tokens = createSessionForUser(user, deviceInfo, ipAddress);
        String subject = (user.getMobileNumber() != null && !user.getMobileNumber().isBlank())
                ? user.getMobileNumber()
                : user.getEmail();
        audit(claims.email(), subject, "GOOGLE_LOGIN", "SUCCESS", ipAddress,
                isNewUser ? "Auto-created & logged in via Google" : "Authenticated via Google ID Token");

        Map<String, Object> data = new HashMap<>();
        data.put("requiresMpinSetup", false);
        data.put("hasMpin", hasMpin);
        data.put("isNewUser", isNewUser);
        data.put("mobileNumber", user.getMobileNumber());
        data.put("email", user.getEmail());
        data.put("fullName", user.getFullName());
        data.put("role", user.getRole());
        data.put("token", tokens.accessToken());
        data.put("refreshToken", tokens.refreshToken());
        data.put("sessionId", tokens.sessionId());
        data.put("tokenType", "Bearer");
        data.put("expiresIn", jwtService.getAccessExpirationSeconds());
        return data;
    }

    private void syncGoogleProfileWithCustomerService(String email, String fullName, String mobileNumber) {
        if (internalServiceKey == null || internalServiceKey.isBlank() || email == null || email.isBlank()) {
            return;
        }
        try {
            String json = String.format(
                    "{\"email\":\"%s\",\"name\":\"%s\",\"mobile\":\"%s\"}",
                    escapeJson(email.trim().toLowerCase()),
                    escapeJson(fullName != null && !fullName.isBlank() ? fullName.trim() : "ApnyPay Member"),
                    escapeJson(mobileNumber != null ? mobileNumber.trim() : "")
            );
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(customerServiceUrl + "/customer/internal/sync-google"))
                    .timeout(Duration.ofSeconds(3))
                    .header("Content-Type", "application/json")
                    .header("X-Internal-Service-Key", internalServiceKey)
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();
            httpClient.send(req, HttpResponse.BodyHandlers.discarding());
        } catch (Exception ignored) {
            // Best-effort sync; customer-service getProfile also handles email identifiers cleanly
        }
    }

    private String escapeJson(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private Optional<User> findUserByIdentifier(String identifier) {
        if (identifier == null || identifier.isBlank()) {
            return Optional.empty();
        }
        String trimmed = identifier.trim();
        Optional<User> byMobile = userRepository.findByMobileNumber(trimmed);
        if (byMobile.isPresent()) {
            return byMobile;
        }
        if (trimmed.contains("@")) {
            return userRepository.findByEmailIgnoreCase(trimmed);
        }
        return Optional.empty();
    }

    private boolean matchesUserIdentifier(String storedSubject, User user) {
        if (storedSubject == null || storedSubject.isBlank() || user == null) {
            return false;
        }
        String s = storedSubject.trim();
        if (user.getMobileNumber() != null && !user.getMobileNumber().isBlank() && s.equals(user.getMobileNumber())) {
            return true;
        }
        return user.getEmail() != null && !user.getEmail().isBlank() && s.equalsIgnoreCase(user.getEmail());
    }

    @Transactional(noRollbackFor = {
            BadCredentialsException.class,
            AccessDeniedException.class
    })
    public Map<String, Object> refreshSession(String rawRefreshToken, String deviceInfo, String ipAddress) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new BadCredentialsException("Refresh token is required.");
        }
        String hash = jwtService.hashSecretValue(rawRefreshToken);
        UserSession existing = sessionRepository.findByRefreshTokenHash(hash)
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token."));

        LocalDateTime now = LocalDateTime.now();

        // Reuse detection: if an already rotated/revoked refresh token is presented, revoke the entire family
        if (!existing.isActive()) {
            List<UserSession> family = sessionRepository.findByTokenFamilyAndActiveTrue(existing.getTokenFamily());
            for (UserSession s : family) {
                s.setActive(false);
                s.setRevokedReason("REFRESH_REUSE_DETECTED");
            }
            sessionRepository.saveAll(family);
            audit(existing.getMobileNumber(), existing.getMobileNumber(), "REFRESH_TOKEN_REUSE", "BLOCKED", ipAddress,
                    "Revoked family " + existing.getTokenFamily());
            throw new BadCredentialsException("Session compromised or revoked. Please sign in again.");
        }

        if (existing.getExpiresAt().isBefore(now)) {
            existing.setActive(false);
            existing.setRevokedReason("EXPIRED");
            sessionRepository.save(existing);
            throw new BadCredentialsException("Session expired. Please sign in again.");
        }

        User user = findUserByIdentifier(existing.getMobileNumber())
                .orElseThrow(() -> new BadCredentialsException("Account not found."));
        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new AccessDeniedException("This account is frozen or locked.");
        }

        // Rotate: deactivate old refresh session, issue new session in the same tokenFamily
        existing.setActive(false);
        existing.setRevokedReason("ROTATED");
        existing.setLastActiveAt(now);
        sessionRepository.save(existing);

        String subject = (user.getMobileNumber() != null && !user.getMobileNumber().isBlank())
                ? user.getMobileNumber()
                : user.getEmail();
        String newSessionId = UUID.randomUUID().toString();
        String newRefreshToken = jwtService.generateOpaqueRefreshToken();

        UserSession rotated = new UserSession();
        rotated.setId(newSessionId);
        rotated.setMobileNumber(subject);
        rotated.setRefreshTokenHash(jwtService.hashSecretValue(newRefreshToken));
        rotated.setTokenFamily(existing.getTokenFamily());
        rotated.setDeviceInfo(deviceInfo != null && !deviceInfo.isBlank() ? deviceInfo : existing.getDeviceInfo());
        rotated.setIpAddress(ipAddress);
        rotated.setActive(true);
        rotated.setCreatedAt(now);
        rotated.setLastActiveAt(now);
        rotated.setExpiresAt(now.plusSeconds(jwtService.getRefreshExpirationMs() / 1000L));
        sessionRepository.save(rotated);

        String accessToken = jwtService.generateAccessToken(
                subject,
                user.getRole(),
                user.getTokenVersion(),
                newSessionId
        );

        Map<String, Object> data = new HashMap<>();
        data.put("mobileNumber", user.getMobileNumber());
        data.put("email", user.getEmail());
        data.put("fullName", user.getFullName());
        data.put("role", user.getRole());
        data.put("token", accessToken);
        data.put("refreshToken", newRefreshToken);
        data.put("sessionId", newSessionId);
        data.put("tokenType", "Bearer");
        data.put("expiresIn", jwtService.getAccessExpirationSeconds());
        return data;
    }

    @Transactional
    public void logoutSession(String mobileNumber, String sessionId, String ipAddress) {
        if (sessionId != null && !sessionId.isBlank()) {
            sessionRepository.findById(sessionId).ifPresent(sess -> {
                if (mobileNumber != null && mobileNumber.equalsIgnoreCase(sess.getMobileNumber())) {
                    sess.setActive(false);
                    sess.setRevokedReason("USER_LOGOUT");
                    sessionRepository.save(sess);
                }
            });
        }
        audit(mobileNumber, mobileNumber, "LOGOUT", "SUCCESS", ipAddress, "Session " + sessionId);
    }

    @Transactional
    public void logoutAllSessions(String mobileNumber, String ipAddress) {
        findUserByIdentifier(mobileNumber).ifPresent(user -> {
            user.setTokenVersion(user.getTokenVersion() + 1);
            userRepository.save(user);
        });
        List<UserSession> sessions = sessionRepository.findByMobileNumberAndActiveTrueOrderByLastActiveAtDesc(mobileNumber);
        for (UserSession s : sessions) {
            s.setActive(false);
            s.setRevokedReason("LOGOUT_ALL");
        }
        sessionRepository.saveAll(sessions);
        audit(mobileNumber, mobileNumber, "LOGOUT_ALL", "SUCCESS", ipAddress, "Revoked " + sessions.size() + " sessions");
    }

    public List<Map<String, Object>> getActiveSessions(String mobileNumber) {
        LocalDateTime now = LocalDateTime.now();
        return sessionRepository.findByMobileNumberAndActiveTrueOrderByLastActiveAtDesc(mobileNumber).stream()
                .filter(s -> s.getExpiresAt().isAfter(now))
                .map(s -> {
                    Map<String, Object> m = new HashMap<>();
                    m.put("sessionId", s.getId());
                    m.put("deviceInfo", s.getDeviceInfo());
                    m.put("ipAddress", s.getIpAddress());
                    m.put("createdAt", s.getCreatedAt());
                    m.put("lastActiveAt", s.getLastActiveAt());
                    m.put("expiresAt", s.getExpiresAt());
                    return m;
                })
                .toList();
    }

    @Transactional
    public void revokeSession(String mobileNumber, String sessionId, String ipAddress) {
        UserSession session = sessionRepository.findById(sessionId)
                .orElseThrow(() -> new NoSuchElementException("Session not found."));
        if (mobileNumber == null || !mobileNumber.equalsIgnoreCase(session.getMobileNumber())) {
            throw new AccessDeniedException("You cannot revoke another user's session.");
        }
        session.setActive(false);
        session.setRevokedReason("REVOKED_BY_USER");
        sessionRepository.save(session);
        audit(mobileNumber, mobileNumber, "SESSION_REVOKED", "SUCCESS", ipAddress, "Session " + sessionId);
    }

    public Map<String, Object> getUserStatusInternal(String mobileNumber) {
        String mobile = validateIndianMobile(mobileNumber);
        User user = userRepository.findByMobileNumber(mobile)
                .orElseThrow(() -> new NoSuchElementException("Receiver mobile number is not registered on ApnyPay."));
        boolean hasMpin = mpinRepository.findByMobileNumber(mobile).isPresent();
        Map<String, Object> m = new HashMap<>();
        m.put("mobileNumber", user.getMobileNumber());
        m.put("fullName", user.getFullName());
        m.put("status", user.getStatus());
        m.put("role", user.getRole());
        m.put("active", "ACTIVE".equalsIgnoreCase(user.getStatus()) && hasMpin);
        return m;
    }

    public boolean isSessionValidInternal(String mobileNumber, String sessionId, Integer tokenVersion) {
        if (mobileNumber == null || mobileNumber.isBlank()) {
            return false;
        }
        Optional<User> userOpt = findUserByIdentifier(mobileNumber);
        if (userOpt.isEmpty()) {
            return false;
        }
        User user = userOpt.get();
        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            return false;
        }
        if (tokenVersion != null && tokenVersion != user.getTokenVersion()) {
            return false;
        }
        if (sessionId != null && !sessionId.isBlank()) {
            Optional<UserSession> sessOpt = sessionRepository.findById(sessionId.trim());
            if (sessOpt.isEmpty()) {
                return false;
            }
            UserSession sess = sessOpt.get();
            if (!sess.isActive()
                    || sess.getExpiresAt().isBefore(LocalDateTime.now())
                    || !matchesUserIdentifier(sess.getMobileNumber(), user)) {
                return false;
            }
        }
        return true;
    }

    public List<Map<String, Object>> listUsersAdmin() {
        return userRepository.findAll().stream().map(u -> {
            Map<String, Object> m = new HashMap<>();
            m.put("id", u.getId());
            m.put("mobileNumber", u.getMobileNumber());
            m.put("email", u.getEmail());
            m.put("fullName", u.getFullName());
            m.put("role", u.getRole());
            m.put("status", u.getStatus());
            return m;
        }).toList();
    }

    @Transactional
    public Map<String, Object> setUserFreezeStatus(String actorMobile, String targetMobile, boolean freeze, String reason, String ipAddress) {
        String mobile = validateIndianMobile(targetMobile);
        User target = userRepository.findByMobileNumber(mobile)
                .orElseThrow(() -> new NoSuchElementException("User not found."));
        target.setStatus(freeze ? "FROZEN" : "ACTIVE");
        if (freeze) {
            target.setTokenVersion(target.getTokenVersion() + 1);
            List<UserSession> active = sessionRepository.findByMobileNumberAndActiveTrueOrderByLastActiveAtDesc(mobile);
            for (UserSession s : active) {
                s.setActive(false);
                s.setRevokedReason("ACCOUNT_FROZEN");
            }
            sessionRepository.saveAll(active);
        }
        userRepository.save(target);
        audit(actorMobile, mobile, freeze ? "ACCOUNT_FROZEN" : "ACCOUNT_UNFROZEN", "SUCCESS", ipAddress,
                reason != null ? reason : "Updated by " + actorMobile);

        return Map.of("mobileNumber", mobile, "status", target.getStatus());
    }

    public List<AuditLog> getAuditLogs(String actorOrTarget, boolean isAdminOrSupport) {
        if (isAdminOrSupport) {
            return auditLogRepository.findTop100ByOrderByCreatedAtDesc();
        }
        return auditLogRepository.findTop50ByActorMobileOrTargetMobileOrderByCreatedAtDesc(actorOrTarget, actorOrTarget);
    }

    private SessionTokens createSessionForUser(User user, String deviceInfo, String ipAddress) {
        LocalDateTime now = LocalDateTime.now();
        String sessionId = UUID.randomUUID().toString();
        String tokenFamily = UUID.randomUUID().toString();
        String refreshToken = jwtService.generateOpaqueRefreshToken();

        UserSession session = new UserSession();
        session.setId(sessionId);
        session.setMobileNumber(user.getMobileNumber() != null ? user.getMobileNumber() : user.getEmail());
        session.setRefreshTokenHash(jwtService.hashSecretValue(refreshToken));
        session.setTokenFamily(tokenFamily);
        session.setDeviceInfo(deviceInfo != null && !deviceInfo.isBlank() ? deviceInfo : "Web Browser");
        session.setIpAddress(ipAddress);
        session.setActive(true);
        session.setCreatedAt(now);
        session.setLastActiveAt(now);
        session.setExpiresAt(now.plusSeconds(jwtService.getRefreshExpirationMs() / 1000L));
        sessionRepository.save(session);

        String subject = user.getMobileNumber() != null ? user.getMobileNumber() : user.getEmail();
        String accessToken = jwtService.generateAccessToken(
                subject,
                user.getRole(),
                user.getTokenVersion(),
                sessionId
        );
        return new SessionTokens(accessToken, refreshToken, sessionId);
    }

    private void audit(String actor, String target, String action, String outcome, String ip, String details) {
        try {
            auditLogRepository.save(new AuditLog(actor, target, action, outcome, ip, details));
        } catch (Exception ignored) {
        }
    }

    private record SessionTokens(String accessToken, String refreshToken, String sessionId) {}
}
