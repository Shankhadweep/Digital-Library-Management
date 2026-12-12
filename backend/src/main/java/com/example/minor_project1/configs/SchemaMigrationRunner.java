package com.example.minor_project1.configs;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Safely relaxes legacy unique / NOT NULL constraints on author.email
 * in existing MySQL/TiDB databases where ddl-auto=update does not drop indexes.
 */
@Component
@Order(1)
public class SchemaMigrationRunner implements CommandLineRunner {

    private static final Logger logger = LoggerFactory.getLogger(SchemaMigrationRunner.class);
    private final JdbcTemplate jdbcTemplate;

    public SchemaMigrationRunner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(String... args) {
        try {
            List<Map<String, Object>> uniqueIndexes = jdbcTemplate.queryForList(
                    "SHOW INDEX FROM author WHERE Column_name = 'email' AND Non_unique = 0"
            );
            for (Map<String, Object> idx : uniqueIndexes) {
                Object keyNameObj = idx.get("Key_name");
                if (keyNameObj != null) {
                    String keyName = keyNameObj.toString();
                    if (!"PRIMARY".equalsIgnoreCase(keyName) && keyName.matches("[A-Za-z0-9_]+")) {
                        jdbcTemplate.execute("ALTER TABLE author DROP INDEX `" + keyName + "`");
                        logger.info("Dropped legacy unique index '{}' on author.email", keyName);
                    }
                }
            }
            jdbcTemplate.execute("ALTER TABLE author MODIFY COLUMN email VARCHAR(255) NULL");
        } catch (Exception ex) {
            logger.debug("Skipping author.email schema migration check: {}", ex.getMessage());
        }
    }
}
