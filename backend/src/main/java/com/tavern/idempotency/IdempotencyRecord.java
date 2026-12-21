package com.tavern.idempotency;

public record IdempotencyRecord(
    String operationType,
    boolean paramsMatch,
    Integer responseStatus,
    String responseBody
) {
}
