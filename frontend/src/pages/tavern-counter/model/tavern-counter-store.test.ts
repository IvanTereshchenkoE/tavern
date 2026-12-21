import { beforeEach, describe, expect, it } from 'vitest';
import type { Adventurer } from '@/entities/adventurer';
import type { MenuItem } from '@/entities/menu-item';
import {
  resetTavernCounterStore,
  useTavernCounterStore,
} from './tavern-counter-store';

const HEROES: Adventurer[] = [
  { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 100 },
  { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 150 },
];

const MENU: MenuItem[] = [
  { id: 1, name: 'Зелье лечения', category: 'potion', price_gp: 11, stock: 10 },
  { id: 4, name: 'Канат', category: 'gear', price_gp: 7, stock: 1 },
];

describe('useTavernCounterStore', () => {
  beforeEach(() => {
    resetTavernCounterStore();
  });

  it('при смене героя сбрасывает выбранный товар, количество в "1" и ошибки', () => {
    const store = useTavernCounterStore.getState();
    store.syncSelectedHero(HEROES);
    store.selectItem(1);
    store.setQuantityInput('3');
    store.setOrderError('Ошибка заказа');
    store.setLootError('Ошибка лута');

    store.selectHero(2);

    const state = useTavernCounterStore.getState();
    expect(state.selectedHeroId).toBe(2);
    expect(state.selectedItemId).toBeNull();
    expect(state.quantityInput).toBe('1');
    expect(state.orderError).toBeNull();
    expect(state.lootError).toBeNull();
  });

  it('при повторном выборе того же героя и при фоновом syncSelectedHero не сбрасывает товар и количество', () => {
    const store = useTavernCounterStore.getState();
    store.syncSelectedHero(HEROES);
    store.selectItem(1);
    store.setQuantityInput('4');

    store.selectHero(1);
    store.syncSelectedHero([
      { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 250 },
      { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 150 },
    ]);

    const state = useTavernCounterStore.getState();
    expect(state.selectedHeroId).toBe(1);
    expect(state.selectedItemId).toBe(1);
    expect(state.quantityInput).toBe('4');
  });

  it('syncSelectedItem сбрасывает исчезнувший товар и сохраняет lastReceipt', () => {
    const store = useTavernCounterStore.getState();
    store.selectItem(4);
    store.setLastReceipt({
      itemName: 'Канат',
      receipt: {
        order_id: 'ord-1',
        status: 'paid',
        adventurer_id: 1,
        item_id: 4,
        quantity: 1,
        unit_price_gp: 7,
        subtotal_gp: 7,
        discount_gp: 0,
        total_gp: 7,
        gold_pieces: 93,
        stock: 0,
      },
    });

    store.syncSelectedItem(MENU.filter((i) => i.id !== 4));

    const state = useTavernCounterStore.getState();
    expect(state.selectedItemId).toBeNull();
    expect(state.lastReceipt?.receipt.order_id).toBe('ord-1');
  });

  it('повторный selectItem того же товара снимает выбор и сбрасывает количество в "1"', () => {
    const store = useTavernCounterStore.getState();
    store.selectItem(1);
    store.setQuantityInput('5');
    expect(useTavernCounterStore.getState().selectedItemId).toBe(1);

    store.selectItem(1);

    const state = useTavernCounterStore.getState();
    expect(state.selectedItemId).toBeNull();
    expect(state.quantityInput).toBe('1');
  });
});
