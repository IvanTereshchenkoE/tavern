import { describe, expect, it } from 'vitest';
import { reconcileHeroes, type Adventurer } from '@/entities/adventurer';
import { reconcileMenu, type MenuItem } from '@/entities/menu-item';
import { MAX_INT32 } from '@/shared/lib';
import {
  applyOptimisticHeroes,
  applyOptimisticMenu,
  canApplyOptimisticLoot,
  canApplyOptimisticOrder,
} from './optimistic-ledger';

const HEROES: Adventurer[] = [
  { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 100 },
  { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 150 },
  { id: 3, name: 'Лис', character_class: 'rogue', gold_pieces: 30 },
];

const MENU: MenuItem[] = [
  { id: 1, name: 'Зелье лечения', category: 'potion', price_gp: 11, stock: 10 },
  {
    id: 2,
    name: 'Свиток Огненного шара',
    category: 'scroll',
    price_gp: 40,
    stock: 4,
  },
  { id: 3, name: 'Факел', category: 'gear', price_gp: 5, stock: 12 },
];

describe('optimistic domain projections', () => {
  it('applyOptimisticHeroes возвращает ту же ссылку при null или отсутствующем герое', () => {
    expect(applyOptimisticHeroes(HEROES, null)).toBe(HEROES);
    expect(
      applyOptimisticHeroes(HEROES, {
        kind: 'loot',
        adventurerId: 999,
        goldEarned: 10,
      }),
    ).toBe(HEROES);
  });

  it('applyOptimisticHeroes клонирует только затронутого героя и сохраняет ссылки остальных', () => {
    const afterOrder = applyOptimisticHeroes(HEROES, {
      kind: 'order',
      adventurerId: 1,
      itemId: 1,
      quantity: 3,
      totalGp: 30,
    });

    expect(afterOrder).not.toBe(HEROES);
    expect(afterOrder[0]).not.toBe(HEROES[0]);
    expect(afterOrder[0].gold_pieces).toBe(70);
    expect(afterOrder[1]).toBe(HEROES[1]);
    expect(afterOrder[2]).toBe(HEROES[2]);

    const afterLoot = applyOptimisticHeroes(HEROES, {
      kind: 'loot',
      adventurerId: 2,
      goldEarned: 25,
    });

    expect(afterLoot[0]).toBe(HEROES[0]);
    expect(afterLoot[1]).not.toBe(HEROES[1]);
    expect(afterLoot[1].gold_pieces).toBe(175);
    expect(afterLoot[2]).toBe(HEROES[2]);
  });

  it('applyOptimisticHeroes зажимает gold_pieces в диапазон 0..MAX_INT32', () => {
    const clampedZero = applyOptimisticHeroes(HEROES, {
      kind: 'order',
      adventurerId: 3,
      itemId: 1,
      quantity: 10,
      totalGp: 500,
    });
    expect(clampedZero[2].gold_pieces).toBe(0);

    const clampedMax = applyOptimisticHeroes(HEROES, {
      kind: 'loot',
      adventurerId: 1,
      goldEarned: MAX_INT32,
    });
    expect(clampedMax[0].gold_pieces).toBe(MAX_INT32);
  });

  it('applyOptimisticMenu возвращает ту же ссылку при null, loot или отсутствующем товаре', () => {
    expect(applyOptimisticMenu(MENU, null)).toBe(MENU);
    expect(
      applyOptimisticMenu(MENU, {
        kind: 'loot',
        adventurerId: 1,
        goldEarned: 25,
      }),
    ).toBe(MENU);
    expect(
      applyOptimisticMenu(MENU, {
        kind: 'order',
        adventurerId: 1,
        itemId: 999,
        quantity: 1,
        totalGp: 10,
      }),
    ).toBe(MENU);
  });

  it('applyOptimisticMenu клонирует только затронутый товар и сохраняет ссылки остальных', () => {
    const next = applyOptimisticMenu(MENU, {
      kind: 'order',
      adventurerId: 1,
      itemId: 1,
      quantity: 3,
      totalGp: 30,
    });

    expect(next).not.toBe(MENU);
    expect(next[0]).not.toBe(MENU[0]);
    expect(next[0].stock).toBe(7);
    expect(next[1]).toBe(MENU[1]);
    expect(next[2]).toBe(MENU[2]);

    const clamped = applyOptimisticMenu(MENU, {
      kind: 'order',
      adventurerId: 1,
      itemId: 2,
      quantity: 99,
      totalGp: 10,
    });
    expect(clamped[1].stock).toBe(0);
  });

  it('canApplyOptimisticOrder проверяет остаток, класс для свитков и достаточность золота', () => {
    expect(canApplyOptimisticOrder(HEROES[0], MENU[0], 3)).toEqual({
      totalGp: 30,
    });
    expect(canApplyOptimisticOrder(HEROES[0], MENU[0], 11)).toBeNull();
    expect(canApplyOptimisticOrder(HEROES[0], MENU[1], 1)).toBeNull();
    expect(canApplyOptimisticOrder(HEROES[1], MENU[1], 1)).toEqual({
      totalGp: 40,
    });
    expect(canApplyOptimisticOrder(HEROES[2], MENU[0], 4)).toBeNull();
    expect(canApplyOptimisticOrder(HEROES[0], MENU[0], 0)).toBeNull();
    expect(canApplyOptimisticOrder(null, MENU[0], 1)).toBeNull();
    expect(canApplyOptimisticOrder(HEROES[0], null, 1)).toBeNull();
  });

  it('canApplyOptimisticLoot проверяет переполнение MAX_INT32', () => {
    expect(canApplyOptimisticLoot(HEROES[0], 25)).toBe(true);
    expect(canApplyOptimisticLoot(HEROES[0], MAX_INT32 - 100)).toBe(true);
    expect(canApplyOptimisticLoot(HEROES[0], MAX_INT32 - 99)).toBe(false);
    expect(canApplyOptimisticLoot(HEROES[0], 0)).toBe(false);
    expect(canApplyOptimisticLoot(null, 10)).toBe(false);
  });
});

describe('structural sharing reconciliation', () => {
  it('reconcileHeroes возвращает тот же массив при идентичных данных и сохраняет ссылки неизменных героев', () => {
    const identical = HEROES.map((h) => ({ ...h }));
    expect(reconcileHeroes(HEROES, identical)).toBe(HEROES);

    const updated = HEROES.map((h) =>
      h.id === 1 ? { ...h, gold_pieces: 70 } : { ...h },
    );
    const reconciled = reconcileHeroes(HEROES, updated);
    expect(reconciled).not.toBe(HEROES);
    expect(reconciled[0]).not.toBe(HEROES[0]);
    expect(reconciled[0].gold_pieces).toBe(70);
    expect(reconciled[1]).toBe(HEROES[1]);
    expect(reconciled[2]).toBe(HEROES[2]);
  });

  it('reconcileMenu возвращает тот же массив при идентичных данных и сохраняет ссылки неизменных товаров', () => {
    const identical = MENU.map((m) => ({ ...m }));
    expect(reconcileMenu(MENU, identical)).toBe(MENU);

    const updated = MENU.map((m) =>
      m.id === 1 ? { ...m, stock: 7 } : { ...m },
    );
    const reconciled = reconcileMenu(MENU, updated);
    expect(reconciled).not.toBe(MENU);
    expect(reconciled[0]).not.toBe(MENU[0]);
    expect(reconciled[0].stock).toBe(7);
    expect(reconciled[1]).toBe(MENU[1]);
    expect(reconciled[2]).toBe(MENU[2]);
  });
});
