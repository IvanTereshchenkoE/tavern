package com.tavern;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

class OrderConcurrencyIT extends IntegrationTestBase {

    @Test
    void race1_twoAdventurersCompetingForLastRope_exactlyOneSucceedsAndOneGetsOutOfStock() throws Exception {
        String key1 = UUID.randomUUID().toString();
        String key2 = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postOrder(key1, 1, 4, 1),
            () -> postOrder(key2, 2, 4, 1)
        );

        ResponseEntity<String> r1 = responses.get(0);
        ResponseEntity<String> r2 = responses.get(1);

        assertThat(List.of(r1.getStatusCode(), r2.getStatusCode()))
            .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);

        ResponseEntity<String> winner = r1.getStatusCode().equals(HttpStatus.CREATED) ? r1 : r2;
        ResponseEntity<String> loser = winner == r1 ? r2 : r1;

        JsonNode winnerBody = objectMapper.readTree(winner.getBody());
        JsonNode loserBody = objectMapper.readTree(loser.getBody());

        assertThat(loserBody.get("code").asText()).isEqualTo("out_of_stock");
        assertThat(winnerBody.get("status").asText()).isEqualTo("paid");
        assertThat(winnerBody.get("stock").asInt()).isEqualTo(0);

        int winnerAdventurerId = winnerBody.get("adventurer_id").asInt();
        int loserAdventurerId = winnerAdventurerId == 1 ? 2 : 1;

        assertThat(queryStock(4)).isEqualTo(0);
        assertThat(queryGold(winnerAdventurerId)).isEqualTo(winnerAdventurerId == 1 ? 93 : 143);
        assertThat(queryGold(loserAdventurerId)).isEqualTo(loserAdventurerId == 1 ? 100 : 150);
        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(2);
    }

    @Test
    void race2_sameAdventurerSharedWallet_exactlyOneSucceedsAndOneGetsNotEnoughGold() throws Exception {
        // Lis (id=3) has 30 gp:
        // - 2 potions (id=1, 11 gp each) = 22 gp (leaves 8 gp)
        // - 5 torches (id=3, 5 gp each, subtotal 25, discount 2) = 23 gp (leaves 7 gp)
        String keyPotions = UUID.randomUUID().toString();
        String keyTorches = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postOrder(keyPotions, 3, 1, 2),
            () -> postOrder(keyTorches, 3, 3, 5)
        );

        ResponseEntity<String> r1 = responses.get(0);
        ResponseEntity<String> r2 = responses.get(1);

        assertThat(List.of(r1.getStatusCode(), r2.getStatusCode()))
            .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.BAD_REQUEST);

        ResponseEntity<String> winner = r1.getStatusCode().equals(HttpStatus.CREATED) ? r1 : r2;
        ResponseEntity<String> loser = winner == r1 ? r2 : r1;

        JsonNode winnerBody = objectMapper.readTree(winner.getBody());
        JsonNode loserBody = objectMapper.readTree(loser.getBody());

        assertThat(loserBody.get("code").asText()).isEqualTo("not_enough_gold");
        assertThat(winnerBody.get("status").asText()).isEqualTo("paid");

        int winningItemId = winnerBody.get("item_id").asInt();
        if (winningItemId == 1) {
            assertThat(winnerBody.get("total_gp").asLong()).isEqualTo(22L);
            assertThat(queryGold(3)).isEqualTo(8);
            assertThat(queryStock(1)).isEqualTo(8);
            assertThat(queryStock(3)).isEqualTo(12);
        } else {
            assertThat(winningItemId).isEqualTo(3);
            assertThat(winnerBody.get("total_gp").asLong()).isEqualTo(23L);
            assertThat(queryGold(3)).isEqualTo(7);
            assertThat(queryStock(1)).isEqualTo(10);
            assertThat(queryStock(3)).isEqualTo(7);
        }

        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(2);
    }

    @Test
    void race3_twoIdenticalPurchasesWithSharedKey_bothReturnIdentical201AndSingleEffect() throws Exception {
        String sharedKey = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postOrder(sharedKey, 1, 1, 3),
            () -> postOrder(sharedKey, 1, 1, 3)
        );

        ResponseEntity<String> r1 = responses.get(0);
        ResponseEntity<String> r2 = responses.get(1);

        assertThat(r1.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r2.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r1.getBody()).isEqualTo(r2.getBody());

        JsonNode body = objectMapper.readTree(r1.getBody());
        UUID orderId = UUID.fromString(body.get("order_id").asText());
        assertThat(body.get("total_gp").asLong()).isEqualTo(30L);
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(70);
        assertThat(body.get("stock").asInt()).isEqualTo(7);

        assertThat(queryGold(1)).isEqualTo(70);
        assertThat(queryStock(1)).isEqualTo(7);
        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        UUID dbOrderId = jdbcClient.sql("SELECT id FROM orders").query(UUID.class).single();
        assertThat(dbOrderId).isEqualTo(orderId);
    }

    @Test
    void race5_sharedKeyWithDifferentValidOrderParams_oneSucceedsAndOneGetsIdempotencyConflict() throws Exception {
        String sharedKey = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postOrder(sharedKey, 1, 1, 1),
            () -> postOrder(sharedKey, 1, 1, 2)
        );

        ResponseEntity<String> r1 = responses.get(0);
        ResponseEntity<String> r2 = responses.get(1);

        assertThat(List.of(r1.getStatusCode(), r2.getStatusCode()))
            .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);

        ResponseEntity<String> winner = r1.getStatusCode().equals(HttpStatus.CREATED) ? r1 : r2;
        ResponseEntity<String> loser = winner == r1 ? r2 : r1;

        JsonNode winnerBody = objectMapper.readTree(winner.getBody());
        JsonNode loserBody = objectMapper.readTree(loser.getBody());

        assertThat(loserBody.get("code").asText()).isEqualTo("idempotency_conflict");
        assertThat(winnerBody.get("status").asText()).isEqualTo("paid");

        int winningQuantity = winnerBody.get("quantity").asInt();
        if (winningQuantity == 1) {
            assertThat(queryGold(1)).isEqualTo(89);
            assertThat(queryStock(1)).isEqualTo(9);
        } else {
            assertThat(winningQuantity).isEqualTo(2);
            assertThat(queryGold(1)).isEqualTo(78);
            assertThat(queryStock(1)).isEqualTo(8);
        }

        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        String storedBody = jdbcClient.sql("SELECT response_body FROM idempotency_records WHERE idempotency_key = :key")
            .param("key", sharedKey)
            .query(String.class)
            .single();
        assertThat(storedBody).isEqualTo(winner.getBody());
    }

    private List<ResponseEntity<String>> runConcurrently(
        Callable<ResponseEntity<String>> action1,
        Callable<ResponseEntity<String>> action2
    ) throws Exception {
        CyclicBarrier barrier = new CyclicBarrier(2);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            Future<ResponseEntity<String>> future1 = executor.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return action1.call();
            });
            Future<ResponseEntity<String>> future2 = executor.submit(() -> {
                barrier.await(10, TimeUnit.SECONDS);
                return action2.call();
            });
            return List.of(
                future1.get(15, TimeUnit.SECONDS),
                future2.get(15, TimeUnit.SECONDS)
            );
        } finally {
            executor.shutdownNow();
            executor.awaitTermination(5, TimeUnit.SECONDS);
        }
    }

    private ResponseEntity<String> postOrder(String key, int adventurerId, int itemId, int quantity) {
        String payload = """
            {"idempotency_key":"%s","adventurer_id":%d,"item_id":%d,"quantity":%d}
            """.formatted(key, adventurerId, itemId, quantity);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return restTemplate.postForEntity("/api/v1/orders", new HttpEntity<>(payload, headers), String.class);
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
