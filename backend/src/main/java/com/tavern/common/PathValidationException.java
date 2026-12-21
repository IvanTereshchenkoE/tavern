package com.tavern.common;

public class PathValidationException extends RuntimeException {

    private final String field;

    public PathValidationException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() {
        return field;
    }
}
