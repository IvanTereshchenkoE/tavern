package com.tavern.menu;

public record MenuItem(
    int id,
    String name,
    String category,
    int priceGp,
    int stock
) {
}
