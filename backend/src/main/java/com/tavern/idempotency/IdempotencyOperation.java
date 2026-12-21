package com.tavern.idempotency;

public enum IdempotencyOperation {
    CREATE_ORDER("create_order"),
    CREDIT_LOOT("credit_loot");

    private final String dbValue;

    IdempotencyOperation(String dbValue) {
        this.dbValue = dbValue;
    }

    public String dbValue() {
        return dbValue;
    }
}
