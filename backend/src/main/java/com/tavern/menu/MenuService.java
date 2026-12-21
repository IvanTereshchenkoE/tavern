package com.tavern.menu;

import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class MenuService {

    private final MenuItemRepository menuItemRepository;

    public MenuService(MenuItemRepository menuItemRepository) {
        this.menuItemRepository = menuItemRepository;
    }

    public List<MenuItemResponse> getAvailableMenu() {
        return menuItemRepository.findAvailable().stream()
            .map(MenuItemResponse::from)
            .toList();
    }
}
