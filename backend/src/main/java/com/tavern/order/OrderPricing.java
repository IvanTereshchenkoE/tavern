package com.tavern.order;

public final class OrderPricing {

    private OrderPricing() {
    }

    public record PriceBreakdown(long subtotalGp, long discountGp, long totalGp) {
    }

    public static PriceBreakdown calculate(int unitPriceGp, int quantity) {
        if (unitPriceGp < 1) {
            throw new IllegalArgumentException("unitPriceGp must be >= 1");
        }
        if (quantity < 1) {
            throw new IllegalArgumentException("quantity must be >= 1");
        }
        long subtotal = (long) unitPriceGp * quantity;
        long discount = quantity >= 3 ? subtotal / 10L : 0L;
        long total = subtotal - discount;
        return new PriceBreakdown(subtotal, discount, total);
    }
}
