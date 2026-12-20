package com.payease.auth_service.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;

/**
 * Ensures MySQL columns storing session subjects (mobile or verified email) can accommodate email lengths.
 */
@Component
public class AuthSchemaGuard implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AuthSchemaGuard.class);
    private final JdbcTemplate jdbcTemplate;
    private final DataSource dataSource;

    public AuthSchemaGuard(JdbcTemplate jdbcTemplate, DataSource dataSource) {
        this.jdbcTemplate = jdbcTemplate;
        this.dataSource = dataSource;
    }

    @Override
    public void run(ApplicationArguments args) {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            if (product == null || !product.toLowerCase().contains("mysql")) {
                return;
            }
            jdbcTemplate.execute("ALTER TABLE user_sessions MODIFY COLUMN mobile_number VARCHAR(120) NOT NULL");
            jdbcTemplate.execute("ALTER TABLE audit_logs MODIFY COLUMN actor_mobile VARCHAR(120)");
            jdbcTemplate.execute("ALTER TABLE audit_logs MODIFY COLUMN target_mobile VARCHAR(120)");
            log.info("Verified user_sessions and audit_logs column lengths for email-based Google sessions.");
        } catch (Exception ex) {
            log.debug("AuthSchemaGuard column check note: {}", ex.getMessage());
        }
    }
}
