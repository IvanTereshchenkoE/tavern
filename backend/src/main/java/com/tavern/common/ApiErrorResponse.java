package com.tavern.common;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiErrorResponse(
    String code,
    String message,
    String field
) {
    public ApiErrorResponse(String code, String message) {
        this(code, message, null);
    }
}
