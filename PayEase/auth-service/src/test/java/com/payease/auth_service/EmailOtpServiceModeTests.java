package com.payease.auth_service;

import com.payease.auth_service.mail.EmailDeliveryException;
import com.payease.auth_service.mail.EmailOtpService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.util.ReflectionTestUtils;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class EmailOtpServiceModeTests {

    private ObjectProvider<JavaMailSender> mailSenderProvider() {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        return new ObjectProvider<>() {
            @Override public JavaMailSender getObject(Object... args) { return sender; }
            @Override public JavaMailSender getIfAvailable() { return sender; }
            @Override public JavaMailSender getIfUnique() { return sender; }
            @Override public JavaMailSender getObject() { return sender; }
            @Override public Iterator<JavaMailSender> iterator() { return List.<JavaMailSender>of(sender).iterator(); }
        };
    }

    @Test
    void respectsExplicitMockModeInLocalEvenWhenSmtpFieldsExist() {
        EmailOtpService service = new EmailOtpService(mailSenderProvider());
        ReflectionTestUtils.setField(service, "appEnvironment", "local");
        ReflectionTestUtils.setField(service, "mailProvider", "mock");
        ReflectionTestUtils.setField(service, "mailHost", "smtp.gmail.com");
        ReflectionTestUtils.setField(service, "mailUsername", "configured@example.com");
        ReflectionTestUtils.setField(service, "mailPassword", "abcd efgh ijkl mnop");

        assertEquals("MOCK_DEV", service.getProviderMode());
        assertDoesNotThrow(() -> service.sendOtpEmail("user@example.com", "User", "123456", 5));
    }

    @Test
    void blocksMockModeInProductionEnvironment() {
        EmailOtpService service = new EmailOtpService(mailSenderProvider());
        ReflectionTestUtils.setField(service, "appEnvironment", "production");
        ReflectionTestUtils.setField(service, "mailProvider", "mock");
        ReflectionTestUtils.setField(service, "mailHost", "");
        ReflectionTestUtils.setField(service, "mailUsername", "");
        ReflectionTestUtils.setField(service, "mailPassword", "");

        assertEquals("SMTP", service.getProviderMode());
        assertThrows(EmailDeliveryException.class,
                () -> service.sendOtpEmail("user@example.com", "User", "123456", 5));
    }

    @Test
    void dispatchesOtpEmailViaResendHttpApiWithAuthHeaderAndEscapedJson() throws Exception {
        AtomicReference<String> capturedAuth = new AtomicReference<>();
        AtomicReference<String> capturedContentType = new AtomicReference<>();
        AtomicReference<String> capturedBody = new AtomicReference<>();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/emails", exchange -> {
            capturedAuth.set(exchange.getRequestHeaders().getFirst("Authorization"));
            capturedContentType.set(exchange.getRequestHeaders().getFirst("Content-Type"));
            capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] resp = "{\"id\":\"email_test_123\"}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        server.start();

        try {
            int port = server.getAddress().getPort();
            EmailOtpService service = new EmailOtpService(mailSenderProvider());
            ReflectionTestUtils.setField(service, "appEnvironment", "local");
            ReflectionTestUtils.setField(service, "mailProvider", "resend");
            ReflectionTestUtils.setField(service, "resendApiKey", "re_unit_test_dummy_key");
            ReflectionTestUtils.setField(service, "resendApiUrl", "http://127.0.0.1:" + port + "/emails");
            ReflectionTestUtils.setField(service, "mailFrom", "ApnyPay <noreply@example.com>");

            assertEquals("RESEND", service.getProviderMode());
            assertTrue(service.isResendConfigured());
            assertDoesNotThrow(() -> service.sendOtpEmail("member@example.com", "A\"B\\C", "654321", 5));

            assertEquals("Bearer re_unit_test_dummy_key", capturedAuth.get());
            assertEquals("application/json", capturedContentType.get());
            String body = capturedBody.get();
            assertNotNull(body);
            assertTrue(body.contains("\"from\":\"ApnyPay <noreply@example.com>\""));
            assertTrue(body.contains("\"to\":[\"member@example.com\"]"));
            assertTrue(body.contains("654321"));
            assertFalse(body.contains("re_unit_test_dummy_key"));
        } finally {
            server.stop(0);
        }
    }

    @Test
    void resendRejectsMissingCredentialsAndNon2xxResponsesWithoutLeakingSecrets() throws Exception {
        EmailOtpService missingKey = new EmailOtpService(mailSenderProvider());
        ReflectionTestUtils.setField(missingKey, "appEnvironment", "production");
        ReflectionTestUtils.setField(missingKey, "mailProvider", "resend");
        ReflectionTestUtils.setField(missingKey, "resendApiKey", "");
        ReflectionTestUtils.setField(missingKey, "mailFrom", "ApnyPay <noreply@example.com>");
        EmailDeliveryException missingKeyEx = assertThrows(EmailDeliveryException.class,
                () -> missingKey.sendOtpEmail("member@example.com", "Member", "112233", 5));
        assertTrue(missingKeyEx.isConfigurationError());

        EmailOtpService missingFrom = new EmailOtpService(mailSenderProvider());
        ReflectionTestUtils.setField(missingFrom, "appEnvironment", "production");
        ReflectionTestUtils.setField(missingFrom, "mailProvider", "resend");
        ReflectionTestUtils.setField(missingFrom, "resendApiKey", "re_unit_test_dummy_key");
        ReflectionTestUtils.setField(missingFrom, "mailFrom", "");
        EmailDeliveryException missingFromEx = assertThrows(EmailDeliveryException.class,
                () -> missingFrom.sendOtpEmail("member@example.com", "Member", "112233", 5));
        assertTrue(missingFromEx.isConfigurationError());

        EmailOtpService httpInProd = new EmailOtpService(mailSenderProvider());
        ReflectionTestUtils.setField(httpInProd, "appEnvironment", "production");
        ReflectionTestUtils.setField(httpInProd, "mailProvider", "resend");
        ReflectionTestUtils.setField(httpInProd, "resendApiKey", "re_unit_test_dummy_key");
        ReflectionTestUtils.setField(httpInProd, "resendApiUrl", "http://127.0.0.1:8080/emails");
        ReflectionTestUtils.setField(httpInProd, "mailFrom", "ApnyPay <noreply@example.com>");
        assertThrows(EmailDeliveryException.class,
                () -> httpInProd.sendOtpEmail("member@example.com", "Member", "112233", 5));

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/emails", exchange -> {
            byte[] resp = "{\"message\":\"Domain not verified for re_unit_test_dummy_key\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(403, resp.length);
            exchange.getResponseBody().write(resp);
            exchange.close();
        });
        server.start();
        try {
            int port = server.getAddress().getPort();
            EmailOtpService rejected = new EmailOtpService(mailSenderProvider());
            ReflectionTestUtils.setField(rejected, "appEnvironment", "local");
            ReflectionTestUtils.setField(rejected, "mailProvider", "resend");
            ReflectionTestUtils.setField(rejected, "resendApiKey", "re_unit_test_dummy_key");
            ReflectionTestUtils.setField(rejected, "resendApiUrl", "http://127.0.0.1:" + port + "/emails");
            ReflectionTestUtils.setField(rejected, "mailFrom", "ApnyPay <noreply@example.com>");

            EmailDeliveryException ex = assertThrows(EmailDeliveryException.class,
                    () -> rejected.sendOtpEmail("member@example.com", "Member", "998877", 5));
            assertTrue(ex.isConfigurationError());
            assertFalse(ex.getMessage().contains("re_unit_test_dummy_key"));
            assertFalse(ex.getMessage().contains("998877"));
        } finally {
            server.stop(0);
        }
    }
}
