package com.tavern.adventurer;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tavern.common.ApiErrorResponse;
import com.tavern.common.CommandResult;
import com.tavern.common.JsonSerializer;
import com.tavern.idempotency.IdempotencyOperation;
import com.tavern.idempotency.IdempotencyRecord;
import com.tavern.idempotency.IdempotencyRepository;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LootService {

    private final IdempotencyRepository idempotencyRepository;
    private final AdventurerRepository adventurerRepository;
    private final JsonSerializer jsonSerializer;

    public LootService(
        IdempotencyRepository idempotencyRepository,
        AdventurerRepository adventurerRepository,
        JsonSerializer jsonSerializer
    ) {
        this.idempotencyRepository = idempotencyRepository;
        this.adventurerRepository = adventurerRepository;
        this.jsonSerializer = jsonSerializer;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CommandResult creditLoot(int adventurerId, LootRequest request) {
        String idempotencyKey = request.idempotencyKey();
        int goldEarned = request.goldEarned();

        String canonicalParams = jsonSerializer.toJson(new CanonicalLootParams(adventurerId, goldEarned));

        boolean reserved = idempotencyRepository.tryReserve(
            idempotencyKey,
            IdempotencyOperation.CREDIT_LOOT,
            canonicalParams
        );
        if (!reserved) {
            IdempotencyRecord existing = idempotencyRepository.findExisting(
                idempotencyKey,
                IdempotencyOperation.CREDIT_LOOT,
                canonicalParams
            );
            if (!existing.paramsMatch()) {
                String conflictJson = jsonSerializer.toJson(
                    new ApiErrorResponse("idempotency_conflict", "Этот ключ уже использован для другой операции.")
                );
                return new CommandResult(HttpStatus.CONFLICT.value(), conflictJson);
            }
            if (existing.responseStatus() == null || existing.responseBody() == null) {
                throw new IllegalStateException("Idempotency record has no saved response for key: " + idempotencyKey);
            }
            return new CommandResult(existing.responseStatus(), existing.responseBody());
        }

        Optional<Adventurer> maybeAdventurer = adventurerRepository.findByIdForUpdate(adventurerId);
        if (maybeAdventurer.isEmpty()) {
            return saveAndReturnError(idempotencyKey, HttpStatus.NOT_FOUND, "adventurer_not_found", "Герой не найден.");
        }
        Adventurer adventurer = maybeAdventurer.get();

        long newBalance = (long) adventurer.goldPieces() + (long) goldEarned;
        if (newBalance > Integer.MAX_VALUE) {
            return saveAndReturnError(
                idempotencyKey,
                HttpStatus.BAD_REQUEST,
                "balance_overflow",
                "Сумма превысит допустимый баланс."
            );
        }

        int updatedGold = (int) newBalance;
        adventurerRepository.updateGold(adventurer.id(), updatedGold);

        LootResponse response = new LootResponse("credited", adventurer.id(), goldEarned, updatedGold);
        String rawJson = jsonSerializer.toJson(response);
        idempotencyRepository.saveResponse(idempotencyKey, HttpStatus.OK.value(), rawJson);
        return new CommandResult(HttpStatus.OK.value(), rawJson);
    }

    private CommandResult saveAndReturnError(String idempotencyKey, HttpStatus status, String code, String message) {
        String rawJson = jsonSerializer.toJson(new ApiErrorResponse(code, message));
        idempotencyRepository.saveResponse(idempotencyKey, status.value(), rawJson);
        return new CommandResult(status.value(), rawJson);
    }

    private record CanonicalLootParams(
        @JsonProperty("adventurer_id") int adventurerId,
        @JsonProperty("gold_earned") int goldEarned
    ) {
    }
}
