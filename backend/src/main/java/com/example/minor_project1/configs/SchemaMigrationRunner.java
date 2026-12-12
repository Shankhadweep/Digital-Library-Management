package com.example.minor_project1.configs;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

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
            List<String> uniqueIndexes = jdbcTemplate.queryForList(
                    "SELECT DISTINCT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS " +
                    "WHERE TABLE_SCHEMA = DATABASE() " +
                    "AND LOWER(TABLE_NAME) = 'author' " +
                    "AND LOWER(COLUMN_NAME) = 'email' " +
                    "AND NON_UNIQUE = 0 " +
                    "AND UPPER(INDEX_NAME) <> 'PRIMARY'",
                    String.class
            );

            for (String indexName : uniqueIndexes) {
                if (indexName != null && indexName.matches("[A-Za-z0-9_]+")) {
                    jdbcTemplate.execute("ALTER TABLE author DROP INDEX `" + indexName + "`");
                    logger.info("Dropped legacy unique index '{}' on author.email", indexName);
                }
            }

            jdbcTemplate.execute("ALTER TABLE author MODIFY COLUMN email VARCHAR(255) NULL");
            logger.info("Verified author.email column allows NULL and non-unique values.");
        } catch (Exception ex) {
            logger.warn("Author schema migration notice: {}", ex.getMessage());
        }
    }
}
