package com.tavern.adventurer;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tavern.idempotency.ValidIdempotencyKey;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record LootRequest(
    @JsonProperty("idempotency_key")
    @ValidIdempotencyKey
    String idempotencyKey,

    @JsonProperty("gold_earned")
    @NotNull(message = "Поле gold_earned обязательно.")
    @Min(value = 1, message = "Поле gold_earned должно быть целым числом от 1 до 2147483647.")
    @Max(value = Integer.MAX_VALUE, message = "Поле gold_earned должно быть целым числом от 1 до 2147483647.")
    Integer goldEarned
) {
}
