package com.tavern.adventurer;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class AdventurerRepository {

    private static final RowMapper<Adventurer> ROW_MAPPER = (rs, rowNum) -> new Adventurer(
        rs.getInt("id"),
        rs.getString("name"),
        rs.getString("character_class"),
        rs.getInt("gold_pieces")
    );

    private final JdbcClient jdbcClient;

    public AdventurerRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<Adventurer> findAll() {
        return jdbcClient.sql("""
                SELECT id, name, character_class, gold_pieces
                FROM adventurers
                ORDER BY id ASC
                """)
            .query(ROW_MAPPER)
            .list();
    }

    public Optional<Adventurer> findByIdForUpdate(int id) {
        return jdbcClient.sql("""
                SELECT id, name, character_class, gold_pieces
                FROM adventurers
                WHERE id = :id
                FOR UPDATE
                """)
            .param("id", id)
            .query(ROW_MAPPER)
            .optional();
    }

    public void updateGold(int id, int goldPieces) {
        int updated = jdbcClient.sql("""
                UPDATE adventurers
                SET gold_pieces = :goldPieces
                WHERE id = :id
                """)
            .param("id", id)
            .param("goldPieces", goldPieces)
            .update();
        if (updated != 1) {
            throw new IllegalStateException("Expected to update exactly 1 adventurer for id: " + id);
        }
    }
}
