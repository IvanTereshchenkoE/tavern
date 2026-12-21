package com.tavern.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class PathIdParserTest {

    @ParameterizedTest
    @CsvSource({
        "1, 1",
        "42, 42",
        "2147483647, 2147483647"
    })
    void parsesValidPositiveIntegers(String raw, int expected) {
        assertThat(PathIdParser.parsePositiveInt(raw, "id")).isEqualTo(expected);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {
        " ",
        "0",
        "-1",
        "+1",
        "01",
        "1.0",
        " 1",
        "1 ",
        "abc",
        "2147483648",
        "99999999999"
    })
    void rejectsInvalidIdentifiers(String raw) {
        assertThatThrownBy(() -> PathIdParser.parsePositiveInt(raw, "adventurer_id"))
            .isInstanceOf(PathValidationException.class)
            .satisfies(ex -> assertThat(((PathValidationException) ex).getField()).isEqualTo("adventurer_id"));
    }
}
