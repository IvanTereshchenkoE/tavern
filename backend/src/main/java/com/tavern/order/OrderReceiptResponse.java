package com.tavern.order;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.UUID;

public record OrderReceiptResponse(
    @JsonProperty("order_id") UUID orderId,
    @JsonProperty("status") String status,
    @JsonProperty("adventurer_id") int adventurerId,
    @JsonProperty("item_id") int itemId,
    @JsonProperty("quantity") int quantity,
    @JsonProperty("unit_price_gp") int unitPriceGp,
    @JsonProperty("subtotal_gp") long subtotalGp,
    @JsonProperty("discount_gp") long discountGp,
    @JsonProperty("total_gp") long totalGp,
    @JsonProperty("gold_pieces") int goldPieces,
    @JsonProperty("stock") int stock
) {
}
