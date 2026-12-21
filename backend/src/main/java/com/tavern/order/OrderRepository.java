package com.tavern.order;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class OrderRepository {

    private final JdbcClient jdbcClient;

    public OrderRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public void insertPaidOrder(
        UUID orderId,
        int adventurerId,
        int itemId,
        int quantity,
        int unitPriceGp,
        long subtotalGp,
        long discountGp,
        long totalGp,
        String idempotencyKey
    ) {
        jdbcClient.sql("""
                INSERT INTO orders (
                    id, adventurer_id, item_id, quantity,
                    unit_price_gp, subtotal_gp, discount_gp, total_gp,
                    status, idempotency_key
                )
                VALUES (
                    :id, :adventurerId, :itemId, :quantity,
                    :unitPriceGp, :subtotalGp, :discountGp, :totalGp,
                    'paid', :idempotencyKey
                )
                """)
            .param("id", orderId)
            .param("adventurerId", adventurerId)
            .param("itemId", itemId)
            .param("quantity", quantity)
            .param("unitPriceGp", unitPriceGp)
            .param("subtotalGp", subtotalGp)
            .param("discountGp", discountGp)
            .param("totalGp", totalGp)
            .param("idempotencyKey", idempotencyKey)
            .update();
    }
}
