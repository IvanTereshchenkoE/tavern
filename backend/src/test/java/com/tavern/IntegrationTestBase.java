package com.tavern;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class IntegrationTestBase {

    private static volatile PostgreSQLContainer<?> postgresContainer;

    @Autowired
    protected TestRestTemplate restTemplate;

    @Autowired
    protected JdbcClient jdbcClient;

    @Autowired
    protected ObjectMapper objectMapper;

    @DynamicPropertySource
    static void registerDataSourceProperties(DynamicPropertyRegistry registry) {
        String externalDbUrl = System.getenv("TAVERN_TEST_DB_URL");
        if (externalDbUrl != null && !externalDbUrl.isBlank()) {
            String user = System.getenv("TAVERN_TEST_DB_USER");
            String password = System.getenv("TAVERN_TEST_DB_PASSWORD");
            registry.add("spring.datasource.url", () -> externalDbUrl);
            registry.add("spring.datasource.username", () -> user != null ? user : "");
            registry.add("spring.datasource.password", () -> password != null ? password : "");
            return;
        }

        PostgreSQLContainer<?> container = getOrStartContainer();
        registry.add("spring.datasource.url", container::getJdbcUrl);
        registry.add("spring.datasource.username", container::getUsername);
        registry.add("spring.datasource.password", container::getPassword);
    }

    private static PostgreSQLContainer<?> getOrStartContainer() {
        PostgreSQLContainer<?> local = postgresContainer;
        if (local == null) {
            synchronized (IntegrationTestBase.class) {
                local = postgresContainer;
                if (local == null) {
                    local = new PostgreSQLContainer<>("postgres:16-alpine")
                        .withDatabaseName("tavern")
                        .withUsername("tavern")
                        .withPassword("tavern");
                    local.start();
                    postgresContainer = local;
                }
            }
        }
        return local;
    }

    @BeforeEach
    void resetDemoData() {
        jdbcClient.sql("DELETE FROM orders").update();
        jdbcClient.sql("DELETE FROM idempotency_records").update();
        jdbcClient.sql("DELETE FROM items").update();
        jdbcClient.sql("DELETE FROM adventurers").update();

        jdbcClient.sql("""
                INSERT INTO adventurers (id, name, character_class, gold_pieces) VALUES
                    (1, 'Борин', 'fighter', 100),
                    (2, 'Мира', 'wizard', 150),
                    (3, 'Лис', 'rogue', 30)
                """).update();

        jdbcClient.sql("""
                INSERT INTO items (id, name, category, price_gp, stock) VALUES
                    (1, 'Зелье лечения', 'potion', 11, 10),
                    (2, 'Свиток Огненного шара', 'scroll', 40, 4),
                    (3, 'Факел', 'gear', 5, 12),
                    (4, 'Канат', 'gear', 7, 1),
                    (5, 'Пустой флакон', 'gear', 2, 0)
                """).update();

        jdbcClient.sql("SELECT setval(pg_get_serial_sequence('adventurers', 'id'), 3, true)").query(Long.class).single();
        jdbcClient.sql("SELECT setval(pg_get_serial_sequence('items', 'id'), 5, true)").query(Long.class).single();
    }
}
