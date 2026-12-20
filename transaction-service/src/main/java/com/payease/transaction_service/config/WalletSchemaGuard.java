package com.payease.transaction_service.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class WalletSchemaGuard implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(WalletSchemaGuard.class);
    private final JdbcTemplate jdbcTemplate;

    public WalletSchemaGuard(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbcTemplate.execute("ALTER TABLE wallet ADD CONSTRAINT chk_wallet_balance_non_negative CHECK (balance >= 0)");
            log.info("Added DB-level CHECK (balance >= 0) constraint on wallet table.");
        } catch (Exception ignored) {
            // Constraint already exists or dialect handles differently
        }
        for (String ddl : new String[] {
                "ALTER TABLE spin_records MODIFY COLUMN customer_id VARCHAR(120) NOT NULL",
                "ALTER TABLE scratch_cards MODIFY COLUMN customer_id VARCHAR(120) NOT NULL",
                "ALTER TABLE idempotency_keys MODIFY COLUMN customer_id VARCHAR(120)",
                "ALTER TABLE dispute_tickets MODIFY COLUMN customer_id VARCHAR(120) NOT NULL"
        }) {
            try {
                jdbcTemplate.execute(ddl);
            } catch (Exception ignored) {
                // Non-MySQL test dialect or table not yet created
            }
        }
    }
}
