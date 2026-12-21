package com.tavern.menu;

public record MenuItemResponse(
    int id,
    String name,
    String category,
    int priceGp,
    int stock
) {
    public static MenuItemResponse from(MenuItem item) {
        return new MenuItemResponse(
            item.id(),
            item.name(),
            item.category(),
            item.priceGp(),
            item.stock()
        );
    }
}
