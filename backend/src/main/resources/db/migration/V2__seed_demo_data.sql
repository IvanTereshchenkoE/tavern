INSERT INTO adventurers (id, name, character_class, gold_pieces) VALUES
    (1, 'Борин', 'fighter', 100),
    (2, 'Мира', 'wizard', 150),
    (3, 'Лис', 'rogue', 30);

INSERT INTO items (id, name, category, price_gp, stock) VALUES
    (1, 'Зелье лечения', 'potion', 11, 10),
    (2, 'Свиток Огненного шара', 'scroll', 40, 4),
    (3, 'Факел', 'gear', 5, 12),
    (4, 'Канат', 'gear', 7, 1),
    (5, 'Пустой флакон', 'gear', 2, 0);

SELECT setval(pg_get_serial_sequence('adventurers', 'id'), COALESCE((SELECT MAX(id) FROM adventurers), 1), true);
SELECT setval(pg_get_serial_sequence('items', 'id'), COALESCE((SELECT MAX(id) FROM items), 1), true);
