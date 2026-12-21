package com.tavern.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.converter.json.Jackson2ObjectMapperBuilder;

class JacksonConfigTest {

    private ObjectMapper objectMapper;

    record SamplePayload(String idempotencyKey, Integer quantity, int requiredCount) {
    }

    @BeforeEach
    void setUp() {
        Jackson2ObjectMapperBuilder builder = new Jackson2ObjectMapperBuilder()
            .propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE);
        new JacksonConfig().strictJacksonCustomizer().customize(builder);
        this.objectMapper = builder.build();
    }

    @Test
    void deserializesStrictValidPayload() throws Exception {
        SamplePayload payload = objectMapper.readValue(
            "{\"idempotency_key\":\"abc\",\"quantity\":3,\"required_count\":1}",
            SamplePayload.class
        );
        assertThat(payload).isEqualTo(new SamplePayload("abc", 3, 1));
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "{\"idempotency_key\":\"abc\",\"quantity\":\"3\",\"required_count\":1}",
        "{\"idempotency_key\":\"abc\",\"quantity\":3.0,\"required_count\":1}",
        "{\"idempotency_key\":\"abc\",\"quantity\":3.5,\"required_count\":1}",
        "{\"idempotency_key\":\"abc\",\"quantity\":true,\"required_count\":1}",
        "{\"idempotency_key\":\"abc\",\"quantity\":\"\",\"required_count\":1}",
        "{\"idempotency_key\":123,\"quantity\":3,\"required_count\":1}",
        "{\"idempotency_key\":12.5,\"quantity\":3,\"required_count\":1}",
        "{\"idempotency_key\":true,\"quantity\":3,\"required_count\":1}",
        "{\"idempotency_key\":\"abc\",\"quantity\":3,\"required_count\":null}",
        "{\"idempotency_key\":\"abc\",\"quantity\":3,\"required_count\":1} trailing"
    })
    void rejectsCoercedOrMalformedPayloads(String json) {
        assertThatThrownBy(() -> objectMapper.readValue(json, SamplePayload.class))
            .isInstanceOf(JsonProcessingException.class);
    }
}
