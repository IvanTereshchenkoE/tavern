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

class LootConcurrencyIT extends IntegrationTestBase {

    @Test
    void race4_twoIdenticalLootCreditsWithSharedKey_bothReturnIdentical200AndSingleCredit() throws Exception {
        String sharedKey = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postLoot(1, sharedKey, 25),
            () -> postLoot(1, sharedKey, 25)
        );

        ResponseEntity<String> r1 = responses.get(0);
        ResponseEntity<String> r2 = responses.get(1);

        assertThat(r1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r2.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r1.getBody()).isEqualTo(r2.getBody());

        JsonNode body = objectMapper.readTree(r1.getBody());
        assertThat(body.get("status").asText()).isEqualTo("credited");
        assertThat(body.get("adventurer_id").asInt()).isEqualTo(1);
        assertThat(body.get("gold_earned").asInt()).isEqualTo(25);
        assertThat(body.get("gold_pieces").asInt()).isEqualTo(125);

        assertThat(queryGold(1)).isEqualTo(125);
        assertThat(countIdempotencyRecords()).isEqualTo(1);
    }

    @Test
    void race5a_sharedKeyWithDifferentGoldEarned_oneSucceedsAndOneGetsIdempotencyConflict() throws Exception {
        String sharedKey = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postLoot(1, sharedKey, 25),
            () -> postLoot(1, sharedKey, 40)
        );

        ResponseEntity<String> r1 = responses.get(0);
        ResponseEntity<String> r2 = responses.get(1);

        assertThat(List.of(r1.getStatusCode(), r2.getStatusCode()))
            .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);

        ResponseEntity<String> winner = r1.getStatusCode().equals(HttpStatus.OK) ? r1 : r2;
        ResponseEntity<String> loser = winner == r1 ? r2 : r1;

        JsonNode winnerBody = objectMapper.readTree(winner.getBody());
        JsonNode loserBody = objectMapper.readTree(loser.getBody());

        assertThat(loserBody.get("code").asText()).isEqualTo("idempotency_conflict");
        assertThat(winnerBody.get("status").asText()).isEqualTo("credited");

        int winningGoldEarned = winnerBody.get("gold_earned").asInt();
        if (winningGoldEarned == 25) {
            assertThat(winnerBody.get("gold_pieces").asInt()).isEqualTo(125);
            assertThat(queryGold(1)).isEqualTo(125);
        } else {
            assertThat(winningGoldEarned).isEqualTo(40);
            assertThat(winnerBody.get("gold_pieces").asInt()).isEqualTo(140);
            assertThat(queryGold(1)).isEqualTo(140);
        }

        assertThat(countIdempotencyRecords()).isEqualTo(1);
        String storedBody = jdbcClient.sql("SELECT response_body FROM idempotency_records WHERE idempotency_key = :key")
            .param("key", sharedKey)
            .query(String.class)
            .single();
        assertThat(storedBody).isEqualTo(winner.getBody());
    }

    @Test
    void race5b_sharedKeyAcrossOrderAndLoot_oneSucceedsAndOneGetsIdempotencyConflictWithSingleDbEffect() throws Exception {
        String sharedKey = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postOrder(sharedKey, 1, 1, 3),
            () -> postLoot(1, sharedKey, 25)
        );

        ResponseEntity<String> orderResponse = responses.get(0);
        ResponseEntity<String> lootResponse = responses.get(1);

        boolean orderWon = orderResponse.getStatusCode().equals(HttpStatus.CREATED);
        boolean lootWon = lootResponse.getStatusCode().equals(HttpStatus.OK);
        assertThat(orderWon ^ lootWon).isTrue();

        ResponseEntity<String> winner;
        ResponseEntity<String> loser;
        if (orderWon) {
            winner = orderResponse;
            loser = lootResponse;
            assertThat(loser.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(queryGold(1)).isEqualTo(70);
            assertThat(queryStock(1)).isEqualTo(7);
            assertThat(countOrders()).isEqualTo(1);
        } else {
            winner = lootResponse;
            loser = orderResponse;
            assertThat(loser.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(queryGold(1)).isEqualTo(125);
            assertThat(queryStock(1)).isEqualTo(10);
            assertThat(countOrders()).isZero();
        }

        JsonNode loserBody = objectMapper.readTree(loser.getBody());
        assertThat(loserBody.get("code").asText()).isEqualTo("idempotency_conflict");
        assertThat(countIdempotencyRecords()).isEqualTo(1);

        String storedBody = jdbcClient.sql("SELECT response_body FROM idempotency_records WHERE idempotency_key = :key")
            .param("key", sharedKey)
            .query(String.class)
            .single();
        assertThat(storedBody).isEqualTo(winner.getBody());
    }

    @Test
    void race6_twoParallelLootCreditsForSameAdventurerWithDifferentKeys_balanceIncreasesBySumOfBoth() throws Exception {
        String key1 = UUID.randomUUID().toString();
        String key2 = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postLoot(1, key1, 25),
            () -> postLoot(1, key2, 40)
        );

        ResponseEntity<String> r1 = responses.get(0);
        ResponseEntity<String> r2 = responses.get(1);

        assertThat(r1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r2.getStatusCode()).isEqualTo(HttpStatus.OK);

        JsonNode b1 = objectMapper.readTree(r1.getBody());
        JsonNode b2 = objectMapper.readTree(r2.getBody());

        assertThat(b1.get("status").asText()).isEqualTo("credited");
        assertThat(b2.get("status").asText()).isEqualTo("credited");
        assertThat(b1.get("gold_earned").asInt()).isEqualTo(25);
        assertThat(b2.get("gold_earned").asInt()).isEqualTo(40);

        // One completes first (125 or 140), the second observes the committed update and ends at 165
        int gold1 = b1.get("gold_pieces").asInt();
        int gold2 = b2.get("gold_pieces").asInt();
        assertThat(Math.max(gold1, gold2)).isEqualTo(165);
        assertThat(Math.min(gold1, gold2)).isIn(125, 140);

        assertThat(queryGold(1)).isEqualTo(165);
        assertThat(countIdempotencyRecords()).isEqualTo(2);
    }

    @Test
    void race7_parallelPurchaseAndLootForSameAdventurer_bothSucceedAndFinalBalanceMatchesFormula() throws Exception {
        // Borin starts with 100 gp; buys 3 potions for 30 gp AND earns 25 gp loot -> final 95 gp, stock 7
        String orderKey = UUID.randomUUID().toString();
        String lootKey = UUID.randomUUID().toString();

        List<ResponseEntity<String>> responses = runConcurrently(
            () -> postOrder(orderKey, 1, 1, 3),
            () -> postLoot(1, lootKey, 25)
        );

        ResponseEntity<String> orderResponse = responses.get(0);
        ResponseEntity<String> lootResponse = responses.get(1);

        assertThat(orderResponse.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(lootResponse.getStatusCode()).isEqualTo(HttpStatus.OK);

        JsonNode orderBody = objectMapper.readTree(orderResponse.getBody());
        JsonNode lootBody = objectMapper.readTree(lootResponse.getBody());

        assertThat(orderBody.get("status").asText()).isEqualTo("paid");
        assertThat(orderBody.get("total_gp").asLong()).isEqualTo(30L);
        assertThat(orderBody.get("stock").asInt()).isEqualTo(7);

        assertThat(lootBody.get("status").asText()).isEqualTo("credited");
        assertThat(lootBody.get("gold_earned").asInt()).isEqualTo(25);

        // Either order ran first (70 -> 95) or loot ran first (125 -> 95)
        int orderGold = orderBody.get("gold_pieces").asInt();
        int lootGold = lootBody.get("gold_pieces").asInt();
        assertThat((orderGold == 70 && lootGold == 95) || (lootGold == 125 && orderGold == 95)).isTrue();

        assertThat(queryGold(1)).isEqualTo(95);
        assertThat(queryStock(1)).isEqualTo(7);
        assertThat(countOrders()).isEqualTo(1);
        assertThat(countIdempotencyRecords()).isEqualTo(2);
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

    private ResponseEntity<String> postLoot(int adventurerId, String key, int goldEarned) {
        String payload = """
            {"idempotency_key":"%s","gold_earned":%d}
            """.formatted(key, goldEarned);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return restTemplate.postForEntity(
            "/api/v1/adventurers/" + adventurerId + "/loot",
            new HttpEntity<>(payload, headers),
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
