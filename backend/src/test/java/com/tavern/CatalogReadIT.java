package com.tavern;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

class CatalogReadIT extends IntegrationTestBase {

    @Test
    void getAdventurersReturnsAllDemoAdventurersSortedByIdWithNoStore() throws Exception {
        ResponseEntity<String> response = restTemplate.getForEntity("/api/v1/adventurers", String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getContentType()).isNotNull();
        assertThat(response.getHeaders().getContentType().isCompatibleWith(MediaType.APPLICATION_JSON)).isTrue();
        assertThat(response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL)).contains("no-store");

        JsonNode root = objectMapper.readTree(response.getBody());
        assertThat(root.isArray()).isTrue();
        assertThat(root).hasSize(3);

        assertAdventurer(root.get(0), 1, "Борин", "fighter", 100);
        assertAdventurer(root.get(1), 2, "Мира", "wizard", 150);
        assertAdventurer(root.get(2), 3, "Лис", "rogue", 30);
    }

    @Test
    void getMenuReturnsAvailableItemsSortedByIdExcludingZeroStockWithNoStore() throws Exception {
        ResponseEntity<String> response = restTemplate.getForEntity("/api/v1/menu", String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getContentType()).isNotNull();
        assertThat(response.getHeaders().getContentType().isCompatibleWith(MediaType.APPLICATION_JSON)).isTrue();
        assertThat(response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL)).contains("no-store");

        JsonNode root = objectMapper.readTree(response.getBody());
        assertThat(root.isArray()).isTrue();
        assertThat(root).hasSize(4);

        assertMenuItem(root.get(0), 1, "Зелье лечения", "potion", 11, 10);
        assertMenuItem(root.get(1), 2, "Свиток Огненного шара", "scroll", 40, 4);
        assertMenuItem(root.get(2), 3, "Факел", "gear", 5, 12);
        assertMenuItem(root.get(3), 4, "Канат", "gear", 7, 1);

        List<Integer> returnedIds = List.of(
            root.get(0).get("id").asInt(),
            root.get(1).get("id").asInt(),
            root.get(2).get("id").asInt(),
            root.get(3).get("id").asInt()
        );
        assertThat(returnedIds).doesNotContain(5);
    }

    @Test
    void getMenuReturnsEmptyArrayWhenStockIsEmpty() throws Exception {
        jdbcClient.sql("UPDATE items SET stock = 0").update();

        ResponseEntity<String> response = restTemplate.getForEntity("/api/v1/menu", String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL)).contains("no-store");
        JsonNode root = objectMapper.readTree(response.getBody());
        assertThat(root.isArray()).isTrue();
        assertThat(root).isEmpty();
    }

    @Test
    void getAdventurersReturnsEmptyArrayWhenNoAdventurersExist() throws Exception {
        jdbcClient.sql("DELETE FROM adventurers").update();

        ResponseEntity<String> response = restTemplate.getForEntity("/api/v1/adventurers", String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getFirst(HttpHeaders.CACHE_CONTROL)).contains("no-store");
        JsonNode root = objectMapper.readTree(response.getBody());
        assertThat(root.isArray()).isTrue();
        assertThat(root).isEmpty();
    }

    private static void assertAdventurer(JsonNode node, int id, String name, String characterClass, int goldPieces) {
        assertThat(node.size()).isEqualTo(4);
        assertThat(node.get("id").isInt()).isTrue();
        assertThat(node.get("id").asInt()).isEqualTo(id);
        assertThat(node.get("name").isTextual()).isTrue();
        assertThat(node.get("name").asText()).isEqualTo(name);
        assertThat(node.get("character_class").isTextual()).isTrue();
        assertThat(node.get("character_class").asText()).isEqualTo(characterClass);
        assertThat(node.get("gold_pieces").isInt()).isTrue();
        assertThat(node.get("gold_pieces").asInt()).isEqualTo(goldPieces);
    }

    private static void assertMenuItem(JsonNode node, int id, String name, String category, int priceGp, int stock) {
        assertThat(node.size()).isEqualTo(5);
        assertThat(node.get("id").isInt()).isTrue();
        assertThat(node.get("id").asInt()).isEqualTo(id);
        assertThat(node.get("name").isTextual()).isTrue();
        assertThat(node.get("name").asText()).isEqualTo(name);
        assertThat(node.get("category").isTextual()).isTrue();
        assertThat(node.get("category").asText()).isEqualTo(category);
        assertThat(node.get("price_gp").isInt()).isTrue();
        assertThat(node.get("price_gp").asInt()).isEqualTo(priceGp);
        assertThat(node.get("stock").isInt()).isTrue();
        assertThat(node.get("stock").asInt()).isEqualTo(stock);
    }
}
