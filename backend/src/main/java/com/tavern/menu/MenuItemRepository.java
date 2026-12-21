package com.tavern.menu;

import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class MenuItemRepository {

    private static final RowMapper<MenuItem> ROW_MAPPER = (rs, rowNum) -> new MenuItem(
        rs.getInt("id"),
        rs.getString("name"),
        rs.getString("category"),
        rs.getInt("price_gp"),
        rs.getInt("stock")
    );

    private final JdbcClient jdbcClient;

    public MenuItemRepository(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<MenuItem> findAvailable() {
        return jdbcClient.sql("""
                SELECT id, name, category, price_gp, stock
                FROM items
                WHERE stock > 0
                ORDER BY id ASC
                """)
            .query(ROW_MAPPER)
            .list();
    }

    public Optional<MenuItem> findByIdForUpdate(int id) {
        return jdbcClient.sql("""
                SELECT id, name, category, price_gp, stock
                FROM items
                WHERE id = :id
                FOR UPDATE
                """)
            .param("id", id)
            .query(ROW_MAPPER)
            .optional();
    }

    public void updateStock(int id, int stock) {
        int updated = jdbcClient.sql("""
                UPDATE items
                SET stock = :stock
                WHERE id = :id
                """)
            .param("id", id)
            .param("stock", stock)
            .update();
        if (updated != 1) {
            throw new IllegalStateException("Expected to update exactly 1 item for id: " + id);
        }
    }
}
