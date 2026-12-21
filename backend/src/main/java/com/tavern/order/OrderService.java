package com.tavern.order;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tavern.adventurer.Adventurer;
import com.tavern.adventurer.AdventurerRepository;
import com.tavern.common.ApiErrorResponse;
import com.tavern.common.CommandResult;
import com.tavern.common.JsonSerializer;
import com.tavern.idempotency.IdempotencyOperation;
import com.tavern.idempotency.IdempotencyRecord;
import com.tavern.idempotency.IdempotencyRepository;
import com.tavern.menu.MenuItem;
import com.tavern.menu.MenuItemRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrderService {

    private final IdempotencyRepository idempotencyRepository;
    private final AdventurerRepository adventurerRepository;
    private final MenuItemRepository menuItemRepository;
    private final OrderRepository orderRepository;
    private final JsonSerializer jsonSerializer;

    public OrderService(
        IdempotencyRepository idempotencyRepository,
        AdventurerRepository adventurerRepository,
        MenuItemRepository menuItemRepository,
        OrderRepository orderRepository,
        JsonSerializer jsonSerializer
    ) {
        this.idempotencyRepository = idempotencyRepository;
        this.adventurerRepository = adventurerRepository;
        this.menuItemRepository = menuItemRepository;
        this.orderRepository = orderRepository;
        this.jsonSerializer = jsonSerializer;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CommandResult createOrder(CreateOrderRequest request) {
        String idempotencyKey = request.idempotencyKey();
        int adventurerId = request.adventurerId();
        int itemId = request.itemId();
        int quantity = request.quantity();

        String canonicalParams = jsonSerializer.toJson(new CanonicalOrderParams(adventurerId, itemId, quantity));

        boolean reserved = idempotencyRepository.tryReserve(
            idempotencyKey,
            IdempotencyOperation.CREATE_ORDER,
            canonicalParams
        );
        if (!reserved) {
            IdempotencyRecord existing = idempotencyRepository.findExisting(
                idempotencyKey,
                IdempotencyOperation.CREATE_ORDER,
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

        Optional<MenuItem> maybeItem = menuItemRepository.findByIdForUpdate(itemId);
        if (maybeItem.isEmpty()) {
            return saveAndReturnError(idempotencyKey, HttpStatus.NOT_FOUND, "item_not_found", "Товар не найден.");
        }
        MenuItem item = maybeItem.get();

        if (item.stock() < quantity) {
            return saveAndReturnError(
                idempotencyKey,
                HttpStatus.CONFLICT,
                "out_of_stock",
                "На складе недостаточно товара."
            );
        }

        if ("scroll".equals(item.category()) && !"wizard".equals(adventurer.characterClass())) {
            return saveAndReturnError(
                idempotencyKey,
                HttpStatus.FORBIDDEN,
                "cannot_read_magic",
                "Только маг может купить свиток."
            );
        }

        OrderPricing.PriceBreakdown pricing = OrderPricing.calculate(item.priceGp(), quantity);
        if ((long) adventurer.goldPieces() < pricing.totalGp()) {
            return saveAndReturnError(
                idempotencyKey,
                HttpStatus.BAD_REQUEST,
                "not_enough_gold",
                "У героя недостаточно золота."
            );
        }

        int newGold = (int) ((long) adventurer.goldPieces() - pricing.totalGp());
        int newStock = item.stock() - quantity;
        UUID orderId = UUID.randomUUID();

        adventurerRepository.updateGold(adventurer.id(), newGold);
        menuItemRepository.updateStock(item.id(), newStock);
        orderRepository.insertPaidOrder(
            orderId,
            adventurer.id(),
            item.id(),
            quantity,
            item.priceGp(),
            pricing.subtotalGp(),
            pricing.discountGp(),
            pricing.totalGp(),
            idempotencyKey
        );

        OrderReceiptResponse receipt = new OrderReceiptResponse(
            orderId,
            "paid",
            adventurer.id(),
            item.id(),
            quantity,
            item.priceGp(),
            pricing.subtotalGp(),
            pricing.discountGp(),
            pricing.totalGp(),
            newGold,
            newStock
        );
        String rawJson = jsonSerializer.toJson(receipt);
        idempotencyRepository.saveResponse(idempotencyKey, HttpStatus.CREATED.value(), rawJson);
        return new CommandResult(HttpStatus.CREATED.value(), rawJson);
    }

    private CommandResult saveAndReturnError(String idempotencyKey, HttpStatus status, String code, String message) {
        String rawJson = jsonSerializer.toJson(new ApiErrorResponse(code, message));
        idempotencyRepository.saveResponse(idempotencyKey, status.value(), rawJson);
        return new CommandResult(status.value(), rawJson);
    }

    private record CanonicalOrderParams(
        @JsonProperty("adventurer_id") int adventurerId,
        @JsonProperty("item_id") int itemId,
        @JsonProperty("quantity") int quantity
    ) {
    }
}
