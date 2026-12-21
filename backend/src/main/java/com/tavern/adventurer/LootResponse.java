package com.tavern.adventurer;

import com.fasterxml.jackson.annotation.JsonProperty;

public record LootResponse(
    @JsonProperty("status") String status,
    @JsonProperty("adventurer_id") int adventurerId,
    @JsonProperty("gold_earned") int goldEarned,
    @JsonProperty("gold_pieces") int goldPieces
) {
}
