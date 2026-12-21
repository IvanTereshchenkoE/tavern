package com.tavern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tavern.adventurer.Adventurer;
import com.tavern.menu.MenuItem;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;

class FlywaySeedDataIT extends IntegrationTestBase {

    @Autowired
    private DataSource dataSource;

    @Test
    void flywayV1AndV2SeedExactDemoDataAndSyncSequences() {
        String isolatedSchema = "flyway_seed_verify_it";
        jdbcClient.sql("DROP SCHEMA IF EXISTS " + isolatedSchema + " CASCADE").update();
        try {
            Flyway flyway = Flyway.configure()
                .dataSource(dataSource)
                .schemas(isolatedSchema)
                .defaultSchema(isolatedSchema)
                .createSchemas(true)
                .locations("classpath:db/migration")
                .load();

            flyway.migrate();

            List<String> appliedVersions = Arrays.stream(flyway.info().applied())
                .filter(info -> info.getVersion() != null)
                .map(info -> info.getVersion().getVersion())
                .toList();
            assertThat(appliedVersions).containsExactly("1", "2");

            List<Adventurer> adventurers = jdbcClient.sql(
                    "SELECT id, name, character_class, gold_pieces FROM " + isolatedSchema + ".adventurers ORDER BY id ASC"
                )
                .query((rs, rowNum) -> new Adventurer(
                    rs.getInt("id"),
                    rs.getString("name"),
                    rs.getString("character_class"),
                    rs.getInt("gold_pieces")
                ))
                .list();

            assertThat(adventurers).containsExactly(
                new Adventurer(1, "Борин", "fighter", 100),
                new Adventurer(2, "Мира", "wizard", 150),
                new Adventurer(3, "Лис", "rogue", 30)
            );

            List<MenuItem> items = jdbcClient.sql(
                    "SELECT id, name, category, price_gp, stock FROM " + isolatedSchema + ".items ORDER BY id ASC"
                )
                .query((rs, rowNum) -> new MenuItem(
                    rs.getInt("id"),
                    rs.getString("name"),
                    rs.getString("category"),
                    rs.getInt("price_gp"),
                    rs.getInt("stock")
                ))
                .list();

            assertThat(items).containsExactly(
                new MenuItem(1, "Зелье лечения", "potion", 11, 10),
                new MenuItem(2, "Свиток Огненного шара", "scroll", 40, 4),
                new MenuItem(3, "Факел", "gear", 5, 12),
                new MenuItem(4, "Канат", "gear", 7, 1),
                new MenuItem(5, "Пустой флакон", "gear", 2, 0)
            );

            assertThat(jdbcClient.sql("SELECT COUNT(*) FROM " + isolatedSchema + ".orders").query(Long.class).single())
                .isZero();
            assertThat(jdbcClient.sql("SELECT COUNT(*) FROM " + isolatedSchema + ".idempotency_records").query(Long.class).single())
                .isZero();

            Integer nextAdventurerId = jdbcClient.sql(
                    "INSERT INTO " + isolatedSchema + ".adventurers (name, character_class, gold_pieces) VALUES ('Тест', 'fighter', 0) RETURNING id"
                )
                .query(Integer.class)
                .single();
            assertThat(nextAdventurerId).isEqualTo(4);

            Integer nextItemId = jdbcClient.sql(
                    "INSERT INTO " + isolatedSchema + ".items (name, category, price_gp, stock) VALUES ('Тест', 'gear', 1, 0) RETURNING id"
                )
                .query(Integer.class)
                .single();
            assertThat(nextItemId).isEqualTo(6);
        } finally {
            jdbcClient.sql("DROP SCHEMA IF EXISTS " + isolatedSchema + " CASCADE").update();
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "",
        " ",
        " leading",
        "trailing ",
        "\tleading",
        "trailing\t",
        "\nleading",
        "trailing\n",
        "\rleading",
        "trailing\r"
    })
    void idempotencyKeyCheckConstraintRejectsBlankAndEdgeWhitespaceCharacters(String invalidKey) {
        assertThatThrownBy(() -> jdbcClient.sql("""
                INSERT INTO idempotency_records (idempotency_key, operation_type, request_params)
                VALUES (:key, 'create_order', '{}'::jsonb)
                """)
            .param("key", invalidKey)
            .update()
        ).isInstanceOf(DataIntegrityViolationException.class);

        assertThatThrownBy(() -> jdbcClient.sql("""
                INSERT INTO orders (
                    id, adventurer_id, item_id, quantity,
                    unit_price_gp, subtotal_gp, discount_gp, total_gp,
                    status, idempotency_key
                )
                VALUES (:id, 1, 1, 1, 11, 11, 0, 11, 'paid', :key)
                """)
            .param("id", UUID.randomUUID())
            .param("key", invalidKey)
            .update()
        ).isInstanceOf(DataIntegrityViolationException.class);
    }
}
