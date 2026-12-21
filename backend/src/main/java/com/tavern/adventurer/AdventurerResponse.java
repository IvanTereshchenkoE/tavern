package com.tavern.adventurer;

public record AdventurerResponse(
    int id,
    String name,
    String characterClass,
    int goldPieces
) {
    public static AdventurerResponse from(Adventurer adventurer) {
        return new AdventurerResponse(
            adventurer.id(),
            adventurer.name(),
            adventurer.characterClass(),
            adventurer.goldPieces()
        );
    }
}
