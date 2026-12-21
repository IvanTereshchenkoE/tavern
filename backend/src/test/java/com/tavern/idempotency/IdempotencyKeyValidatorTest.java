package com.tavern.idempotency;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class IdempotencyKeyValidatorTest {

    @ParameterizedTest
    @ValueSource(strings = {
        "a",
        "a6e73a99-df99-4498-a8d0-0bb0eeac11d3",
        "key with inner space",
        "order:1:2:3"
    })
    void acceptsValidKeys(String key) {
        assertThat(IdempotencyKeyValidator.isValid(key)).isTrue();
    }

    @Test
    void acceptsKeyOfMaxLength128AndRejects129() {
        assertThat(IdempotencyKeyValidator.isValid("k".repeat(128))).isTrue();
        assertThat(IdempotencyKeyValidator.isValid("k".repeat(129))).isFalse();
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {
        " ",
        "   ",
        "\t",
        "\n",
        "\r",
        " leading",
        "trailing ",
        "\tleading",
        "trailing\t",
        "\nleading",
        "trailing\n",
        "trailing\r",
        "line1\nline2",
        "line1\rline2",
        "line1\r\nline2"
    })
    void rejectsInvalidKeys(String key) {
        assertThat(IdempotencyKeyValidator.isValid(key)).isFalse();
    }
}
