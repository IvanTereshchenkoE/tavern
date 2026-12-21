package com.tavern.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class OrderPricingTest {

    @ParameterizedTest
    @CsvSource({
        "11, 1, 11, 0, 11",
        "11, 2, 22, 0, 22",
        "11, 3, 33, 3, 30",
        "5, 3, 15, 1, 14",
        "10, 3, 30, 3, 27",
        "1, 3, 3, 0, 3",
        "11, 10, 110, 11, 99"
    })
    void calculatesSpecificationPricingTable(
        int unitPriceGp,
        int quantity,
        long expectedSubtotal,
        long expectedDiscount,
        long expectedTotal
    ) {
        OrderPricing.PriceBreakdown result = OrderPricing.calculate(unitPriceGp, quantity);

        assertThat(result.subtotalGp()).isEqualTo(expectedSubtotal);
        assertThat(result.discountGp()).isEqualTo(expectedDiscount);
        assertThat(result.totalGp()).isEqualTo(expectedTotal);
    }

    @ParameterizedTest
    @CsvSource({
        "2147483647, 2, 4294967294, 0, 4294967294",
        "2147483647, 3, 6442450941, 644245094, 5798205847",
        "1000000, 3000, 3000000000, 300000000, 2700000000",
        "2147483647, 2147483647, 4611686014132420609, 461168601413242060, 4150517412719178549"
    })
    void calculatesProductsExceedingIntegerMaxValueWithoutOverflow(
        int unitPriceGp,
        int quantity,
        long expectedSubtotal,
        long expectedDiscount,
        long expectedTotal
    ) {
        OrderPricing.PriceBreakdown result = OrderPricing.calculate(unitPriceGp, quantity);

        assertThat(result.subtotalGp()).isEqualTo(expectedSubtotal);
        assertThat(result.discountGp()).isEqualTo(expectedDiscount);
        assertThat(result.totalGp()).isEqualTo(expectedTotal);
    }

    @ParameterizedTest
    @CsvSource({
        "0, 1",
        "-5, 1",
        "10, 0",
        "10, -2"
    })
    void rejectsNonPositiveInputs(int unitPriceGp, int quantity) {
        assertThatThrownBy(() -> OrderPricing.calculate(unitPriceGp, quantity))
            .isInstanceOf(IllegalArgumentException.class);
    }
}
