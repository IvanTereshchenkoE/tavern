package com.tavern.adventurer;

import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class AdventurerService {

    private final AdventurerRepository adventurerRepository;

    public AdventurerService(AdventurerRepository adventurerRepository) {
        this.adventurerRepository = adventurerRepository;
    }

    public List<AdventurerResponse> getAllAdventurers() {
        return adventurerRepository.findAll().stream()
            .map(AdventurerResponse::from)
            .toList();
    }
}
