package com.tavern.idempotency;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class IdempotencyRepository {

    private static final RowMapper<IdempotencyRecord> ROW_MAPPER = (rs, rowNum) -> {
        int rawStatus = rs.getInt("response_status");
        Integer responseStatus = rs.wasNull() ? null : rawStatus;
        return new IdempotencyRecord(
            rs.getString("operation_type"),
            rs.getBoolean("params_match"),
            responseStatus,
            rs.getString("response_body")
        );
    };

    private final JdbcClient jdbcClient;

    public IdempotencyRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public boolean tryReserve(String key, IdempotencyOperation operation, String canonicalParamsJson) {
        return jdbcClient.sql("""
                INSERT INTO idempotency_records (idempotency_key, operation_type, request_params)
                VALUES (:key, :opType, CAST(:params AS jsonb))
                ON CONFLICT (idempotency_key) DO NOTHING
                RETURNING idempotency_key
                """)
            .param("key", key)
            .param("opType", operation.dbValue())
            .param("params", canonicalParamsJson)
            .query(String.class)
            .optional()
            .isPresent();
    }

    public IdempotencyRecord findExisting(String key, IdempotencyOperation operation, String canonicalParamsJson) {
        return jdbcClient.sql("""
                SELECT operation_type,
                       (operation_type = :opType AND request_params = CAST(:params AS jsonb)) AS params_match,
                       response_status,
                       response_body
                FROM idempotency_records
                WHERE idempotency_key = :key
                """)
            .param("key", key)
            .param("opType", operation.dbValue())
            .param("params", canonicalParamsJson)
            .query(ROW_MAPPER)
            .single();
    }

    public void saveResponse(String key, int httpStatus, String rawJson) {
        int updated = jdbcClient.sql("""
                UPDATE idempotency_records
                SET response_status = :status,
                    response_body = :body
                WHERE idempotency_key = :key
                """)
            .param("status", httpStatus)
            .param("body", rawJson)
            .param("key", key)
            .update();
        if (updated != 1) {
            throw new IllegalStateException("Expected to update exactly 1 idempotency record for key: " + key);
        }
    }
}
