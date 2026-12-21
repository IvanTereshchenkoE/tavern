package com.tavern;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

class OrderApiIT extends IntegrationTestBase {

    // -------------------------------------------------------------------------
    // Group 2: Valid purchases, discounts, exact balance, last unit
    // -------------------------------------------------------------------------

    @ParameterizedTest
    @CsvSource({
        "1, 1, 1, 11, 11, 0, 11, 89, 9",
        "1, 1, 2, 11, 22, 0, 22, 78, 8",
        "1, 1, 3, 11, 33, 3, 30, 70, 7"
    })
    void purchaseComputesPriceAndUpdatesDb(
        int adventurerId,
        int itemId,
        int quantity,
        int expectedUnitPrice,
        long expectedSubtotal,
        long expectedDiscount,
        long expectedTotal,
        int expectedGold,
        int expectedStock
    ) throws Exception {
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, adventurerId, itemId, quantity);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertJsonContentType(response);

        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.size()).isEqualTo(11);
        UUID orderId = UUID.fromString(body.get("order_id").asText());
        assertThat(body.get("status").asText()).isEqualTo("paid");
        assertThat(body.get("adventurer_id").asInt()).isEqualTo(adventurerId);
        assertThat(body.get("item_id").asInt()).isEqualTo(itemId);
        assertThat(body.get("quantity").asInt()).isEqualTo(quantity);
        assertThat(body.get("unit_price_gp").asInt()).isEqualTo(expectedUnitPrice);
        assertThat(body.get("subtotal_gp").asLong()).isEqualTo(expectedSubtotal);
        assertThat(body.get("discount_gp").asLong()).isEqualTo(expectedDiscount);
        assertThat(body.get("total_gp").asLong()).isEqualTo(expectedTotal);
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(expectedGold);
        assertThat(body.get("stock").asInt()).isEqualTo(expectedStock);

        assertThat(queryGold(adventurerId)).isEqualTo(expectedGold);
        assertThat(queryStock(itemId)).isEqualTo(expectedStock);
        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        var orderRow = jdbcClient.sql("""
                SELECT id, adventurer_id, item_id, quantity, unit_price_gp, subtotal_gp, discount_gp, total_gp, status, idempotency_key
                FROM orders
                WHERE id = :id
                """)
            .param("id", orderId)
            .query()
            .singleRow();
        assertThat(orderRow.get("adventurer_id")).isEqualTo(adventurerId);
        assertThat(orderRow.get("item_id")).isEqualTo(itemId);
        assertThat(orderRow.get("quantity")).isEqualTo(quantity);
        assertThat(orderRow.get("unit_price_gp")).isEqualTo(expectedUnitPrice);
        assertThat(orderRow.get("subtotal_gp")).isEqualTo(expectedSubtotal);
        assertThat(orderRow.get("discount_gp")).isEqualTo(expectedDiscount);
        assertThat(orderRow.get("total_gp")).isEqualTo(expectedTotal);
        assertThat(orderRow.get("status")).isEqualTo("paid");
        assertThat(orderRow.get("idempotency_key")).isEqualTo(key);

        var idemRow = jdbcClient.sql("""
                SELECT operation_type, response_status, response_body
                FROM idempotency_records
                WHERE idempotency_key = :key
                """)
            .param("key", key)
            .query()
            .singleRow();
        assertThat(idemRow.get("operation_type")).isEqualTo("create_order");
        assertThat(idemRow.get("response_status")).isEqualTo(201);
        assertThat(idemRow.get("response_body")).isEqualTo(response.getBody());
    }

    @Test
    void purchaseWithExactBalanceLeavesZeroGold() throws Exception {
        // Lis (id=3) has 30 gp; 3 potions cost 33 - 3 = 30 gp
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, 3, 1, 3);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.get("total_gp").asLong()).isEqualTo(30L);
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(0);
        assertThat(body.get("stock").asInt()).isEqualTo(7);

        assertThat(queryGold(3)).isEqualTo(0);
        assertThat(queryStock(1)).isEqualTo(7);
        assertThat(countOrders()).isEqualTo(1);
    }

    @Test
    void purchaseLastUnitRemovesItemFromMenu() throws Exception {
        // Item 4 (Канат) has stock=1, price=7
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, 1, 4, 1);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(93);
        assertThat(body.get("stock").asInt()).isEqualTo(0);

        assertThat(queryGold(1)).isEqualTo(93);
        assertThat(queryStock(4)).isEqualTo(0);
        assertThat(countOrders()).isEqualTo(1);

        ResponseEntity<String> menuResponse = restTemplate.getForEntity("/api/v1/menu", String.class);
        assertThat(menuResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode menu = objectMapper.readTree(menuResponse.getBody());
        assertThat(menu).hasSize(3);
        for (JsonNode item : menu) {
            assertThat(item.get("id").asInt()).isNotEqualTo(4);
        }
    }

    // -------------------------------------------------------------------------
    // Group 3: Scroll restrictions, error priority, insufficient gold, zero stock
    // -------------------------------------------------------------------------

    @Test
    void wizardCanBuyScroll() throws Exception {
        // Mira (id=2, wizard, 150 gp) buys scroll (id=2, 40 gp, stock=4)
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, 2, 2, 1);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.get("total_gp").asLong()).isEqualTo(40L);
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(110);
        assertThat(body.get("stock").asInt()).isEqualTo(3);

        assertThat(queryGold(2)).isEqualTo(110);
        assertThat(queryStock(2)).isEqualTo(3);
        assertThat(countOrders()).isEqualTo(1);
    }

    @ParameterizedTest
    @CsvSource({
        "1, 100",
        "3, 100"
    })
    void fighterAndRogueCannotBuyScroll(int adventurerId, int initialGold) throws Exception {
        jdbcClient.sql("UPDATE adventurers SET gold_pieces = :gold WHERE id = :id")
            .param("gold", initialGold)
            .param("id", adventurerId)
            .update();

        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, adventurerId, 2, 1);

        assertError(response, HttpStatus.FORBIDDEN, "cannot_read_magic", "Только маг может купить свиток.");
        assertThat(queryGold(adventurerId)).isEqualTo(initialGold);
        assertThat(queryStock(2)).isEqualTo(4);
        assertThat(countOrders()).isZero();
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    @Test
    void outOfStockHasPriorityOverScrollRestrictionAndNotEnoughGold() throws Exception {
        // Fighter (Borin, 100 gp) requests 5 scrolls (stock=4, cost=180 gp -> out of stock, cannot read magic, not enough gold)
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, 1, 2, 5);

        assertError(response, HttpStatus.CONFLICT, "out_of_stock", "На складе недостаточно товара.");
        assertThat(queryGold(1)).isEqualTo(100);
        assertThat(queryStock(2)).isEqualTo(4);
        assertThat(countOrders()).isZero();
    }

    @Test
    void cannotReadMagicHasPriorityOverNotEnoughGoldWhenStockIsSufficient() throws Exception {
        // Rogue (Lis, 30 gp) requests 1 scroll (stock=4, price=40 gp -> enough stock, not enough gold)
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, 3, 2, 1);

        assertError(response, HttpStatus.FORBIDDEN, "cannot_read_magic", "Только маг может купить свиток.");
        assertThat(queryGold(3)).isEqualTo(30);
        assertThat(queryStock(2)).isEqualTo(4);
        assertThat(countOrders()).isZero();
    }

    @Test
    void regularItemWithInsufficientGoldReturns400AndDoesNotMutateState() throws Exception {
        // Lis (30 gp) tries to buy 4 potions (44 - 4 = 40 gp > 30 gp)
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, 3, 1, 4);

        assertError(response, HttpStatus.BAD_REQUEST, "not_enough_gold", "У героя недостаточно золота.");
        assertThat(queryGold(3)).isEqualTo(30);
        assertThat(queryStock(1)).isEqualTo(10);
        assertThat(countOrders()).isZero();
    }

    @Test
    void zeroStockItemReturns409OutOfStock() throws Exception {
        // Item 5 (Пустой флакон) has stock=0
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> response = postOrder(key, 1, 5, 1);

        assertError(response, HttpStatus.CONFLICT, "out_of_stock", "На складе недостаточно товара.");
        assertThat(queryGold(1)).isEqualTo(100);
        assertThat(queryStock(5)).isEqualTo(0);
        assertThat(countOrders()).isZero();
    }

    // -------------------------------------------------------------------------
    // Group 4: Missing entities & strict structural validation
    // -------------------------------------------------------------------------

    @Test
    void missingAdventurerReturns404() throws Exception {
        ResponseEntity<String> response = postOrder(UUID.randomUUID().toString(), 999, 1, 1);

        assertError(response, HttpStatus.NOT_FOUND, "adventurer_not_found", "Герой не найден.");
        assertThat(countOrders()).isZero();
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    @Test
    void missingItemReturns404() throws Exception {
        ResponseEntity<String> response = postOrder(UUID.randomUUID().toString(), 1, 999, 1);

        assertError(response, HttpStatus.NOT_FOUND, "item_not_found", "Товар не найден.");
        assertThat(countOrders()).isZero();
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    @Test
    void bothMissingReturnsAdventurerNotFoundFirst() throws Exception {
        ResponseEntity<String> response = postOrder(UUID.randomUUID().toString(), 999, 999, 1);

        assertError(response, HttpStatus.NOT_FOUND, "adventurer_not_found", "Герой не найден.");
        assertThat(countOrders()).isZero();
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    static Stream<Arguments> invalidOrderPayloads() {
        String tooLongKey = "k".repeat(129);
        return Stream.of(
            Arguments.of("whitespace-only key", "{\"idempotency_key\":\"   \",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("leading space key", "{\"idempotency_key\":\" key-1\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("trailing space key", "{\"idempotency_key\":\"key-1 \",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("tab edge key", "{\"idempotency_key\":\"\\tkey-1\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("newline in key", "{\"idempotency_key\":\"key\\n1\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("empty key", "{\"idempotency_key\":\"\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("too long key (129)", "{\"idempotency_key\":\"" + tooLongKey + "\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("missing idempotency_key", "{\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("missing adventurer_id", "{\"idempotency_key\":\"valid-key\",\"item_id\":1,\"quantity\":1}"),
            Arguments.of("missing item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"quantity\":1}"),
            Arguments.of("missing quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1}"),
            Arguments.of("null idempotency_key", "{\"idempotency_key\":null,\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("null adventurer_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":null,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("null item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":null,\"quantity\":1}"),
            Arguments.of("null quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":null}"),
            Arguments.of("boolean key", "{\"idempotency_key\":true,\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("boolean adventurer_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":true,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("boolean item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":false,\"quantity\":1}"),
            Arguments.of("boolean quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":true}"),
            Arguments.of("string adventurer_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":\"1\",\"item_id\":1,\"quantity\":1}"),
            Arguments.of("string item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":\"1\",\"quantity\":1}"),
            Arguments.of("string quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":\"1\"}"),
            Arguments.of("number key", "{\"idempotency_key\":12345,\"adventurer_id\":1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("float 1.5 quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1.5}"),
            Arguments.of("float 1.0 quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1.0}"),
            Arguments.of("float adventurer_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1.0,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("float item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1.5,\"quantity\":1}"),
            Arguments.of("zero adventurer_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":0,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("zero item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":0,\"quantity\":1}"),
            Arguments.of("zero quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":0}"),
            Arguments.of("negative adventurer_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":-1,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("negative item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":-2,\"quantity\":1}"),
            Arguments.of("negative quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":-3}"),
            Arguments.of("overflow adventurer_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":2147483648,\"item_id\":1,\"quantity\":1}"),
            Arguments.of("overflow item_id", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":2147483648,\"quantity\":1}"),
            Arguments.of("overflow quantity", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":2147483648}"),
            Arguments.of("broken json", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1"),
            Arguments.of("empty body", ""),
            Arguments.of("null literal", "null"),
            Arguments.of("trailing tokens", "{\"idempotency_key\":\"valid-key\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":1} trailing")
        );
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("invalidOrderPayloads")
    void rejectsStructurallyInvalidPayloadsWithoutReservingIdempotencyKey(String description, String rawJson) throws Exception {
        ResponseEntity<String> response = postRawOrder(rawJson);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertJsonContentType(response);
        JsonNode body = objectMapper.readTree(response.getBody());
        assertThat(body.get("code").asText()).isEqualTo("validation_error");
        assertThat(body.get("message").asText()).isNotBlank();

        assertThat(countIdempotencyRecords()).isZero();
        assertThat(countOrders()).isZero();
        assertThat(queryGold(1)).isEqualTo(100);
        assertThat(queryStock(1)).isEqualTo(10);
    }

    @Test
    void validKeyFromFailedValidationRemainsUsableForSubsequentValidOrder() {
        String key = UUID.randomUUID().toString();
        ResponseEntity<String> badResponse = postRawOrder(
            "{\"idempotency_key\":\"" + key + "\",\"adventurer_id\":1,\"item_id\":1,\"quantity\":0}"
        );
        assertThat(badResponse.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(countIdempotencyRecords()).isZero();

        ResponseEntity<String> okResponse = postOrder(key, 1, 1, 1);
        assertThat(okResponse.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(countOrders()).isEqualTo(1);
    }

    // -------------------------------------------------------------------------
    // Group 5: Idempotent replay of successful purchase
    // -------------------------------------------------------------------------

    @Test
    void replaySuccessfulPurchaseReturnsExactSameStatusAndBodyEvenAfterStateChangesAndJsonReordering() throws Exception {
        String key1 = UUID.randomUUID().toString();
        ResponseEntity<String> first = postOrder(key1, 1, 1, 3);
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        // Immediate replay
        ResponseEntity<String> replay1 = postOrder(key1, 1, 1, 3);
        assertThat(replay1.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(replay1.getBody()).isEqualTo(first.getBody());
        assertThat(queryGold(1)).isEqualTo(70);
        assertThat(queryStock(1)).isEqualTo(7);
        assertThat(countOrders()).isEqualTo(1);

        // Another purchase changes adventurer balance & item stock
        ResponseEntity<String> otherOrder = postOrder(UUID.randomUUID().toString(), 1, 1, 1);
        assertThat(otherOrder.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(queryGold(1)).isEqualTo(59);
        assertThat(queryStock(1)).isEqualTo(6);
        assertThat(countOrders()).isEqualTo(2);

        // Replay of first key with reordered JSON fields & extra whitespace returns original historical response
        String reorderedJson = """
            {
              "quantity" : 3,
              "item_id"  : 1,
              "adventurer_id" : 1,
              "idempotency_key" : "%s"
            }
            """.formatted(key1);
        ResponseEntity<String> replayAfterMutation = postRawOrder(reorderedJson);

        assertThat(replayAfterMutation.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(replayAfterMutation.getBody()).isEqualTo(first.getBody());
        // Current DB state remains unchanged by replay
        assertThat(queryGold(1)).isEqualTo(59);
        assertThat(queryStock(1)).isEqualTo(6);
        assertThat(countOrders()).isEqualTo(2);
    }

    // -------------------------------------------------------------------------
    // Group 6: Idempotent replay of business error & idempotency conflicts
    // -------------------------------------------------------------------------

    @Test
    void replaysSavedNotEnoughGoldAfterTopUpAndAllowsNewKeyAndDetectsConflicts() throws Exception {
        // Lis (30 gp) tries to buy 4 potions (40 gp) -> 400 not_enough_gold
        String failedKey = UUID.randomUUID().toString();
        ResponseEntity<String> failedFirst = postOrder(failedKey, 3, 1, 4);
        assertError(failedFirst, HttpStatus.BAD_REQUEST, "not_enough_gold", "У героя недостаточно золота.");

        // Top up Lis's balance in DB
        jdbcClient.sql("UPDATE adventurers SET gold_pieces = 200 WHERE id = 3").update();

        // Replay with same key MUST still return original 400 not_enough_gold without purchasing
        ResponseEntity<String> failedReplay = postOrder(failedKey, 3, 1, 4);
        assertThat(failedReplay.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(failedReplay.getBody()).isEqualTo(failedFirst.getBody());
        assertThat(queryGold(3)).isEqualTo(200);
        assertThat(queryStock(1)).isEqualTo(10);
        assertThat(countOrders()).isZero();

        // New key succeeds
        String successKey = UUID.randomUUID().toString();
        ResponseEntity<String> succeeded = postOrder(successKey, 3, 1, 4);
        assertThat(succeeded.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(queryGold(3)).isEqualTo(160);
        assertThat(queryStock(1)).isEqualTo(6);
        assertThat(countOrders()).isEqualTo(1);

        // Conflicts on successKey: change quantity, adventurer_id, item_id
        ResponseEntity<String> diffQty = postOrder(successKey, 3, 1, 1);
        assertError(diffQty, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        ResponseEntity<String> diffAdventurer = postOrder(successKey, 1, 1, 4);
        assertError(diffAdventurer, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        ResponseEntity<String> diffItem = postOrder(successKey, 3, 3, 4);
        assertError(diffItem, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        // Conflicts on failedKey as well
        ResponseEntity<String> diffOnFailed = postOrder(failedKey, 3, 1, 1);
        assertError(diffOnFailed, HttpStatus.CONFLICT, "idempotency_conflict", "Этот ключ уже использован для другой операции.");

        // After all conflicts, original responses are still faithfully replayed without side effects
        ResponseEntity<String> replaySuccess = postOrder(successKey, 3, 1, 4);
        assertThat(replaySuccess.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(replaySuccess.getBody()).isEqualTo(succeeded.getBody());

        ResponseEntity<String> replayFailed = postOrder(failedKey, 3, 1, 4);
        assertThat(replayFailed.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(replayFailed.getBody()).isEqualTo(failedFirst.getBody());

        assertThat(queryGold(3)).isEqualTo(160);
        assertThat(queryStock(1)).isEqualTo(6);
        assertThat(countOrders()).isEqualTo(1);
    }

    // -------------------------------------------------------------------------
    // Group 7: Transaction rollback atomicity (gold, stock, order, key)
    // -------------------------------------------------------------------------

    @Test
    void unexpectedFailureInsideTransactionRollsBackAllChangesAndReleasesIdempotencyKey() throws Exception {
        String key = UUID.randomUUID().toString();
        jdbcClient.sql("""
                CREATE OR REPLACE FUNCTION fail_order_insert_for_test()
                RETURNS trigger AS $$
                BEGIN
                    RAISE EXCEPTION 'simulated database failure after gold and stock updates';
                END;
                $$ LANGUAGE plpgsql
                """).update();
        jdbcClient.sql("""
                CREATE TRIGGER trg_fail_order_insert_for_test
                BEFORE INSERT ON orders
                FOR EACH ROW
                EXECUTE FUNCTION fail_order_insert_for_test()
                """).update();

        try {
            ResponseEntity<String> failed = postOrder(key, 1, 1, 3);
            assertThat(failed.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
            assertJsonContentType(failed);
            JsonNode errBody = objectMapper.readTree(failed.getBody());
            assertThat(errBody.get("code").asText()).isEqualTo("internal_error");
            assertThat(failed.getBody()).doesNotContain("simulated database failure");
            assertThat(failed.getBody()).doesNotContain("SELECT");

            // Gold, stock, orders, AND idempotency_records must ALL be rolled back
            assertThat(queryGold(1)).isEqualTo(100);
            assertThat(queryStock(1)).isEqualTo(10);
            assertThat(countOrders()).isZero();
            assertThat(countIdempotencyRecords()).isZero();
        } finally {
            jdbcClient.sql("DROP TRIGGER IF EXISTS trg_fail_order_insert_for_test ON orders").update();
            jdbcClient.sql("DROP FUNCTION IF EXISTS fail_order_insert_for_test()").update();
        }

        // Retrying the exact same request with the SAME key must now succeed cleanly
        ResponseEntity<String> retry = postOrder(key, 1, 1, 3);
        assertThat(retry.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        JsonNode receipt = objectMapper.readTree(retry.getBody());
        assertThat(receipt.get("status").asText()).isEqualTo("paid");
        assertThat(receipt.get("total_gp").asLong()).isEqualTo(30L);
        assertThat(receipt.get("gold_pieces").asInt()).isEqualTo(70);
        assertThat(receipt.get("stock").asInt()).isEqualTo(7);

        assertThat(queryGold(1)).isEqualTo(70);
        assertThat(queryStock(1)).isEqualTo(7);
        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    private ResponseEntity<String> postOrder(String key, int adventurerId, int itemId, int quantity) {
        String payload = """
            {"idempotency_key":"%s","adventurer_id":%d,"item_id":%d,"quantity":%d}
            """.formatted(key, adventurerId, itemId, quantity);
        return postRawOrder(payload);
    }

    private ResponseEntity<String> postRawOrder(String rawJson) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return restTemplate.postForEntity("/api/v1/orders", new HttpEntity<>(rawJson, headers), String.class);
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
