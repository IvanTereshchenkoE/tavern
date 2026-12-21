package com.tavern.idempotency;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class IdempotencyKeyValidator implements ConstraintValidator<ValidIdempotencyKey, String> {

    public static final int MAX_LENGTH = 128;

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        return isValid(value);
    }

    public static boolean isValid(String value) {
        if (value == null || value.isEmpty() || value.length() > MAX_LENGTH) {
            return false;
        }
        if (Character.isWhitespace(value.charAt(0)) || Character.isWhitespace(value.charAt(value.length() - 1))) {
            return false;
        }
        if (!value.equals(value.strip())) {
            return false;
        }
        return value.indexOf('\r') < 0 && value.indexOf('\n') < 0;
    }
}
