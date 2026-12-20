package com.payease.auth_service;

import com.payease.auth_service.mail.EmailDeliveryException;
import com.payease.auth_service.mail.EmailOtpService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Iterator;
import java.util.List;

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
}
