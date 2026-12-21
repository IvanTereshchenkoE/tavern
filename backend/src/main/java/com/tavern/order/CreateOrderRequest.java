package com.tavern.order;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tavern.idempotency.ValidIdempotencyKey;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CreateOrderRequest(
    @JsonProperty("idempotency_key")
    @ValidIdempotencyKey
    String idempotencyKey,

    @JsonProperty("adventurer_id")
    @NotNull(message = "Поле adventurer_id обязательно.")
    @Min(value = 1, message = "Поле adventurer_id должно быть целым числом от 1 до 2147483647.")
    Integer adventurerId,

    @JsonProperty("item_id")
    @NotNull(message = "Поле item_id обязательно.")
    @Min(value = 1, message = "Поле item_id должно быть целым числом от 1 до 2147483647.")
    Integer itemId,

    @JsonProperty("quantity")
    @NotNull(message = "Поле quantity обязательно.")
    @Min(value = 1, message = "Поле quantity должно быть целым числом от 1 до 2147483647.")
    Integer quantity
) {
}
