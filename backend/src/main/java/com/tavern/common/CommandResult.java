package com.tavern.common;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

public record CommandResult(int httpStatus, String rawJson) {

    public ResponseEntity<String> toResponseEntity() {
        return ResponseEntity
            .status(httpStatus)
            .contentType(MediaType.APPLICATION_JSON)
            .body(rawJson);
    }
}
