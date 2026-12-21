package com.tavern.adventurer;

import com.tavern.common.PathIdParser;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/adventurers")
public class AdventurerController {

    private final AdventurerService adventurerService;
    private final LootService lootService;

    public AdventurerController(AdventurerService adventurerService, LootService lootService) {
        this.adventurerService = adventurerService;
        this.lootService = lootService;
    }

    @GetMapping
    public ResponseEntity<List<AdventurerResponse>> listAdventurers() {
        return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(adventurerService.getAllAdventurers());
    }

    @PostMapping("/{id}/loot")
    public ResponseEntity<String> creditLoot(
        @PathVariable("id") String rawId,
        @Valid @RequestBody LootRequest request
    ) {
        int adventurerId = PathIdParser.parsePositiveInt(rawId, "id");
        return lootService.creditLoot(adventurerId, request).toResponseEntity();
    }
}
