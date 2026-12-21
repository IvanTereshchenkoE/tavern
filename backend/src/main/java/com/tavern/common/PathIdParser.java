package com.tavern.common;

import java.util.regex.Pattern;

public final class PathIdParser {

    private static final Pattern POSITIVE_INT_PATTERN = Pattern.compile("^[1-9]\\d{0,9}$");

    private PathIdParser() {
    }

    public static int parsePositiveInt(String raw, String fieldName) {
        if (raw == null || !POSITIVE_INT_PATTERN.matcher(raw).matches()) {
            throw new PathValidationException(fieldName, "Некорректный идентификатор.");
        }
        long parsed = Long.parseLong(raw);
        if (parsed > Integer.MAX_VALUE) {
            throw new PathValidationException(fieldName, "Некорректный идентификатор.");
        }
        return (int) parsed;
    }
}
