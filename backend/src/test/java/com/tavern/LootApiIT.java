package com.tavern;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

class LootApiIT extends IntegrationTestBase {

    // -------------------------------------------------------------------------
    // Group 4: Valid loot, balance overflow, missing adventurer, strict validation
    // -------------------------------------------------------------------------

    @Test
    void validLootCreditsBalanceAndPersistsIdempotencyRecord() throws Exception {
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postLoot(1, key, 25);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertJsonContentType(response);

        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.size()).isEqualTo(4);
        assertThat(body.get("status").asText()).isEqualTo("credited");
        assertThat(body.get("adventurer_id").asInt()).isEqualTo(1);
        assertThat(body.get("gold_earned").asInt()).isEqualTo(25);
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(125);

        assertThat(queryGold(1)).isEqualTo(125);
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        var idemRow = jdbcClient.sql("""
                SELECT operation_type, response_status, response_body
                FROM idempotency_records
                WHERE idempotency_key = :key
                """)
            .param("key", key)
            .query()
            .singleRow();
        assertThat(idemRow.get("operation_type")).isEqualTo("credit_loot");
        assertThat(idemRow.get("response_status")).isEqualTo(200);
        assertThat(idemRow.get("response_body")).isEqualTo(response.getBody());
    }

    @Test
    void balanceOverflowReturns400AndIsReplayedWhileExactMaxIntBoundarySucceeds() throws Exception {
        jdbcClient.sql("UPDATE adventurers SET gold_pieces = 2147483640 WHERE id = 1").update();

        // 2147483640 + 10 > Integer.MAX_VALUE -> 400 balance_overflow
        String overflowKey = UUID.randomUUID().toString();
        ResponseEntity<String> overflow = postLoot(1, overflowKey, 10);

        assertError(overflow, HttpStatus.BAD_REQUEST, "balance_overflow", "Сумма превысит допустимый баланс.");
        assertThat(queryGold(1)).isEqualTo(2147483640);
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        // Replay with same key returns exact same 400 balance_overflow
        ResponseEntity<String> overflowReplay = postLoot(1, overflowKey, 10);
        assertThat(overflowReplay.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(overflowReplay.getBody()).isEqualTo(overflow.getBody());
        assertThat(queryGold(1)).isEqualTo(2147483640);
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        // Exact boundary: 2147483640 + 7 == Integer.MAX_VALUE (2147483647) -> 200 credited
        String boundaryKey = UUID.randomUUID().toString();
        ResponseEntity<String> boundary = postLoot(1, boundaryKey, 7);

        assertThat(boundary.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertJsonContentType(boundary);
        JsonNode boundaryBody = objectMapper.readTree(boundary.getBody());
        assertThat(boundaryBody.get("status").asText()).isEqualTo("credited");
        assertThat(boundaryBody.get("adventurer_id").asInt()).isEqualTo(1);
        assertThat(boundaryBody.get("gold_earned").asInt()).isEqualTo(7);
        assertThat(boundaryBody.get("gold_pieces").asInt()).isEqualTo(Integer.MAX_VALUE);
        assertThat(queryGold(1)).isEqualTo(Integer.MAX_VALUE);

        // Adding 1 more after reaching MAX_VALUE -> 400 balance_overflow
        ResponseEntity<String> oneOverMax = postLoot(1, UUID.randomUUID().toString(), 1);
        assertError(oneOverMax, HttpStatus.BAD_REQUEST, "balance_overflow", "Сумма превысит допустимый баланс.");
        assertThat(queryGold(1)).isEqualTo(Integer.MAX_VALUE);
    }

    @Test
    void missingAdventurerReturns404AndIsSavedAndReplayedWithoutFkViolation() throws Exception {
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> first = postLoot(999, key, 25);

        assertError(first, HttpStatus.NOT_FOUND, "adventurer_not_found", "Герой не найден.");
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        ResponseEntity<String> replay = postLoot(999, key, 25);
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(replay.getBody()).isEqualTo(first.getBody());
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "abc", "1.5", "2147483648", "+1", "01"})
    void rejectsInvalidPathIdWithoutReservingIdempotencyKey(String rawId) throws Exception {
        String key = UUID.randomUUID().toString();
        String payload = "{\"idempotency_key\":\"" + key + "\",\"gold_earned\":25}";
        ResponseEntity<String> response = postRawLoot(rawId, payload);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertJsonContentType(response);
        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.get("code").asText()).isEqualTo("validation_error");
        assertThat(body.get("field").asText()).isEqualTo("id");
        assertThat(body.get("message").asText()).isNotBlank();

        assertThat(countIdempotencyRecords()).isZero();
        assertThat(queryGold(1)).isEqualTo(100);
    }

    static Stream<Arguments> invalidLootPayloads() {
        String tooLongKey = "k".repeat(129);
        return Stream.of(
            Arguments.of("whitespace-only key", "{\"idempotency_key\":\"   \",\"gold_earned\":25}"),
            Arguments.of("leading space key", "{\"idempotency_key\":\" key-1\",\"gold_earned\":25}"),
            Arguments.of("trailing space key", "{\"idempotency_key\":\"key-1 \",\"gold_earned\":25}"),
            Arguments.of("tab edge key", "{\"idempotency_key\":\"\\tkey-1\",\"gold_earned\":25}"),
            Arguments.of("newline in key", "{\"idempotency_key\":\"key\\n1\",\"gold_earned\":25}"),
            Arguments.of("empty key", "{\"idempotency_key\":\"\",\"gold_earned\":25}"),
            Arguments.of("too long key (129)", "{\"idempotency_key\":\"" + tooLongKey + "\",\"gold_earned\":25}"),
            Arguments.of("number key", "{\"idempotency_key\":12345,\"gold_earned\":25}"),
            Arguments.of("boolean key", "{\"idempotency_key\":true,\"gold_earned\":25}"),
            Arguments.of("null key", "{\"idempotency_key\":null,\"gold_earned\":25}"),
            Arguments.of("missing idempotency_key", "{\"gold_earned\":25}"),
            Arguments.of("missing gold_earned", "{\"idempotency_key\":\"valid-key\"}"),
            Arguments.of("zero gold_earned", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":0}"),
            Arguments.of("negative gold_earned", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":-10}"),
            Arguments.of("float 1.5 gold_earned", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":1.5}"),
            Arguments.of("float 1.0 gold_earned", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":1.0}"),
            Arguments.of("string gold_earned", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":\"25\"}"),
            Arguments.of("null gold_earned", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":null}"),
            Arguments.of("boolean gold_earned", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":true}"),
            Arguments.of("overflow gold_earned (> MAX_INT)", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":2147483648}"),
            Arguments.of("broken json", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":25"),
            Arguments.of("empty body", ""),
            Arguments.of("null literal", "null"),
            Arguments.of("trailing tokens", "{\"idempotency_key\":\"valid-key\",\"gold_earned\":25} trailing")
        );
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidLootPayloads")
    void rejectsStructurallyInvalidBodyWithoutReservingIdempotencyKey(String description, String rawJson) throws Exception {
        ResponseEntity<String> response = postRawLoot("1", rawJson);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertJsonContentType(response);
        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.get("code").asText()).isEqualTo("validation_error");
        assertThat(body.get("message").asText()).isNotBlank();

        assertThat(countIdempotencyRecords()).isZero();
        assertThat(queryGold(1)).isEqualTo(100);
    }

    @Test
    void validKeyFromFailedPathOrBodyValidationRemainsUsableForValidLoot() {
        String keyForPath = UUID.randomUUID().toString();
        ResponseEntity<String> badPath = postRawLoot("0", "{\"idempotency_key\":\"" + keyForPath + "\",\"gold_earned\":25}");
        assertThat(badPath.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(countIdempotencyRecords()).isZero();

        ResponseEntity<String> okAfterPath = postLoot(1, keyForPath, 25);
        assertThat(okAfterPath.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(queryGold(1)).isEqualTo(125);

        String keyForBody = UUID.randomUUID().toString();
        ResponseEntity<String> badBody = postRawLoot("1", "{\"idempotency_key\":\"" + keyForBody + "\",\"gold_earned\":0}");
        assertThat(badBody.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<String> okAfterBody = postLoot(1, keyForBody, 15);
        assertThat(okAfterBody.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(queryGold(1)).isEqualTo(140);
    }

    // -------------------------------------------------------------------------
    // Group 5: Idempotent replay of successful loot
    // -------------------------------------------------------------------------

    @Test
    void replaySuccessfulLootReturnsExactSameStatusAndBodyEvenAfterStateChangesAndJsonReordering() throws Exception {
        String key1 = UUID.randomUUID().toString();
        ResponseEntity<String> first = postLoot(1, key1, 25);
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.OK);

        // Immediate replay
        ResponseEntity<String> replay1 = postLoot(1, key1, 25);
        assertThat(replay1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(replay1.getBody()).isEqualTo(first.getBody());
        assertThat(queryGold(1)).isEqualTo(125);
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        // Another loot changes adventurer balance
        ResponseEntity<String> secondLoot = postLoot(1, UUID.randomUUID().toString(), 40);
        assertThat(secondLoot.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(queryGold(1)).isEqualTo(165);

        // Replay of first key with reordered JSON fields and extra whitespace returns original gold_pieces=125
        String reorderedJson = """
            {
              "gold_earned" : 25,
              "idempotency_key" : "%s"
            }
            """.formatted(key1);
        ResponseEntity<String> replayAfterMutation = postRawLoot("1", reorderedJson);

        assertThat(replayAfterMutation.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(replayAfterMutation.getBody()).isEqualTo(first.getBody());
        JsonNode replayedBody = objectMapper.readTree(replayAfterMutation.getBody());
        assertThat(replayedBody.get("gold_pieces").asInt()).isEqualTo(125);

        // Current DB state remains unchanged by replay
        assertThat(queryGold(1)).isEqualTo(165);
        assertThat(countIdempotencyRecords()).isEqualTo(2);
    }

    // -------------------------------------------------------------------------
    // Group 6: Conflicts (path, amount, cross-operation) & full HTTP chain
    // -------------------------------------------------------------------------

    @Test
    void detectsIdempotencyConflictsForDifferentAdventurerAmountAndCrossOperationWithoutMutatingOriginalRecords() throws Exception {
        // 1. Successful loot on Borin (100 -> 125)
        String lootKey = UUID.randomUUID().toString();
        ResponseEntity<String> lootOk = postLoot(1, lootKey, 25);
        assertThat(lootOk.getStatusCode()).isEqualTo(HttpStatus.OK);

        // 2. Successful order on Mira (150 - 11 = 139, potion stock 10 -> 9)
        String orderKey = UUID.randomUUID().toString();
        ResponseEntity<String> orderOk = postOrder(orderKey, 2, 1, 1);
        assertThat(orderOk.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        // Conflict: lootKey with different adventurer in path
        ResponseEntity<String> diffAdventurer = postLoot(2, lootKey, 25);
        assertError(diffAdventurer, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        // Conflict: lootKey with different gold_earned
        ResponseEntity<String> diffGold = postLoot(1, lootKey, 30);
        assertError(diffGold, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        // Cross-operation conflict: orderKey used in POST /loot
        ResponseEntity<String> orderKeyInLoot = postLoot(2, orderKey, 11);
        assertError(orderKeyInLoot, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        // Cross-operation conflict: lootKey used in POST /orders
        ResponseEntity<String> lootKeyInOrder = postOrder(lootKey, 1, 1, 1);
        assertError(lootKeyInOrder, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        // After all conflicts, both original responses are still faithfully replayed
        ResponseEntity<String> lootReplay = postLoot(1, lootKey, 25);
        assertThat(lootReplay.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(lootReplay.getBody()).isEqualTo(lootOk.getBody());

        ResponseEntity<String> orderReplay = postOrder(orderKey, 2, 1, 1);
        assertThat(orderReplay.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(orderReplay.getBody()).isEqualTo(orderOk.getBody());

        // DB state unchanged by conflicts or replays
        assertThat(queryGold(1)).isEqualTo(125);
        assertThat(queryGold(2)).isEqualTo(139);
        assertThat(queryStock(1)).isEqualTo(9);
        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(2);
    }

    @Test
    void fullGroup6ChainViaHttp_notEnoughGoldThenRealLootThenReplayOldErrorThenNewKeySucceeds() throws Exception {
        // Lis (id=3, 30 gp) tries to buy 4 potions (subtotal 44, discount 4, total 40 gp > 30 gp) -> 400 not_enough_gold
        String failedOrderKey = UUID.randomUUID().toString();
        ResponseEntity<String> failedOrder = postOrder(failedOrderKey, 3, 1, 4);
        assertError(failedOrder, HttpStatus.BAD_REQUEST, "not_enough_gold", "У героя недостаточно золота.");
        assertThat(queryGold(3)).isEqualTo(30);
        assertThat(queryStock(1)).isEqualTo(10);
        assertThat(countOrders()).isZero();

        // Top up Lis via real POST /api/v1/adventurers/3/loot (+20 gp -> 50 gp)
        String lootKey = UUID.randomUUID().toString();
        ResponseEntity<String> lootResponse = postLoot(3, lootKey, 20);
        assertThat(lootResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode lootBody = objectMapper.readTree(lootResponse.getBody());
        assertThat(lootBody.get("status").asText()).isEqualTo("credited");
        assertThat(lootBody.get("adventurer_id").asInt()).isEqualTo(3);
        assertThat(lootBody.get("gold_earned").asInt()).isEqualTo(20);
        assertThat(lootBody.get("gold_pieces").asInt()).isEqualTo(50);
        assertThat(queryGold(3)).isEqualTo(50);

        // Replay initial order with the SAME key -> MUST still return original 400 not_enough_gold
        ResponseEntity<String> replayFailedOrder = postOrder(failedOrderKey, 3, 1, 4);
        assertThat(replayFailedOrder.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(replayFailedOrder.getBody()).isEqualTo(failedOrder.getBody());
        assertThat(queryGold(3)).isEqualTo(50);
        assertThat(queryStock(1)).isEqualTo(10);
        assertThat(countOrders()).isZero();

        // Submit the same purchase with a NEW key -> 201 paid (50 - 40 = 10 gp, stock 10 -> 6)
        String newOrderKey = UUID.randomUUID().toString();
        ResponseEntity<String> paidOrder = postOrder(newOrderKey, 3, 1, 4);
        assertThat(paidOrder.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode receipt = objectMapper.readTree(paidOrder.getBody());
        assertThat(receipt.get("status").asText()).isEqualTo("paid");
        assertThat(receipt.get("total_gp").asLong()).isEqualTo(40L);
        assertThat(receipt.get("gold_pieces").asInt()).isEqualTo(10);
        assertThat(receipt.get("stock").asInt()).isEqualTo(6);

        assertThat(queryGold(3)).isEqualTo(10);
        assertThat(queryStock(1)).isEqualTo(6);
        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(3);
    }

    // -------------------------------------------------------------------------
    // Group 7: Transaction rollback atomicity for loot
    // -------------------------------------------------------------------------

    @Test
    void unexpectedFailureAfterUpdateGoldRollsBackBalanceAndReleasesIdempotencyKey() throws Exception {
        String key = UUID.randomUUID().toString();
        jdbcClient.sql("""
                CREATE OR REPLACE FUNCTION fail_loot_save_response_for_test()
                RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'simulated database failure after adventurer gold update';
                END;
                $$ LANGUAGE plpgsql
                """).update();
        jdbcClient.sql("""
                CREATE TRIGGER trg_fail_loot_save_response_for_test
                BEFORE UPDATE ON idempotency_records
                FOR EACH ROW
                EXECUTE FUNCTION fail_loot_save_response_for_test()
                """).update();

        try {
            ResponseEntity<String> failed = postLoot(1, key, 25);
            assertThat(failed.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
            assertJsonContentType(failed);
            JsonNode errBody = objectMapper.readTree(failed.getBody());
            assertThat(errBody.get("code").asText()).isEqualTo("internal_error");
            assertThat(failed.getBody()).doesNotContain("simulated database failure");
            assertThat(failed.getBody()).doesNotContain("UPDATE");

            // Both gold update AND idempotency key reservation must be rolled back
            assertThat(queryGold(1)).isEqualTo(100);
            assertThat(countIdempotencyRecords()).isZero();
        } finally {
            jdbcClient.sql("DROP TRIGGER IF EXISTS trg_fail_loot_save_response_for_test ON idempotency_records").update();
            jdbcClient.sql("DROP FUNCTION IF EXISTS fail_loot_save_response_for_test()").update();
        }

        // Retrying with the SAME key must now succeed cleanly
        ResponseEntity<String> retry = postLoot(1, key, 25);
        assertThat(retry.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode body = objectMapper.readTree(retry.getBody());
        assertThat(body.get("status").asText()).isEqualTo("credited");
        assertThat(body.get("adventurer_id").asInt()).isEqualTo(1);
        assertThat(body.get("gold_earned").asInt()).isEqualTo(25);
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(125);

        assertThat(queryGold(1)).isEqualTo(125);
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private ResponseEntity<String> postLoot(int adventurerId, String key, int goldEarned) {
        String payload = """
            {"idempotency_key":"%s","gold_earned":%d}
            """.formatted(key, goldEarned);
        return postRawLoot(String.valueOf(adventurerId), payload);
    }

    private ResponseEntity<String> postRawLoot(String rawId, String rawJson) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return restTemplate.postForEntity(
            "/api/v1/adventurers/" + rawId + "/loot",
            new HttpEntity<>(rawJson, headers),
            String.class
        );
    }

    private ResponseEntity<String> postOrder(String key, int adventurerId, int itemId, int quantity) {
        String payload = """
            {"idempotency_key":"%s","adventurer_id":%d,"item_id":%d,"quantity":%d}
            """.formatted(key, adventurerId, itemId, quantity);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return restTemplate.postForEntity("/api/v1/orders", new HttpEntity<>(payload, headers), String.class);
    }

    private void assertJsonContentType(ResponseEntity<String> response) {
        assertThat(response.getHeaders().getContentType()).isNotNull();
        assertThat(response.getHeaders().getContentType().isCompatibleWith(MediaType.APPLICATION_JSON)).isTrue();
    }

    private void assertError(
        ResponseEntity<String> response,
        HttpStatus expectedStatus,
        String expectedCode,
        String expectedMessage
    ) throws Exception {
        assertThat(response.getStatusCode()).isEqualTo(expectedStatus);
        assertJsonContentType(response);
        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.get("code").asText()).isEqualTo(expectedCode);
        assertThat(body.get("message").asText()).isEqualTo(expectedMessage);
    }

    private int queryGold(int adventurerId) {
        return jdbcClient.sql("SELECT gold_pieces FROM adventurers WHERE id = :id")
            .param("id", adventurerId)
            .query(Integer.class)
            .single();
    }

    private int queryStock(int itemId) {
        return jdbcClient.sql("SELECT stock FROM items WHERE id = :id")
            .param("id", itemId)
            .query(Integer.class)
            .single();
    }

    private long countOrders() {
        return jdbcClient.sql("SELECT COUNT(*) FROM orders").query(Long.class).single();
    }

    private long countIdempotencyRecords() {
        return jdbcClient.sql("SELECT COUNT(*) FROM idempotency_records").query(Long.class).single();
    }
}
