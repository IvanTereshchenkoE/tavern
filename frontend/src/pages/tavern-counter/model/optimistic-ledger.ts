import type { Adventurer } from '@/entities/adventurer';
import type { MenuItem } from '@/entities/menu-item';
import { calculateOrderPrice } from '@/entities/order';
import { MAX_INT32 } from '@/shared/lib';

export interface OptimisticOrderDelta {
  kind: 'order';
  adventurerId: number;
  itemId: number;
  quantity: number;
  totalGp: number;
}

export interface OptimisticLootDelta {
  kind: 'loot';
  adventurerId: number;
  goldEarned: number;
}

export type OptimisticDelta = OptimisticOrderDelta | OptimisticLootDelta;

const MAX_INT32_BIGINT = BigInt(MAX_INT32);

function clampGoldInt32(value: bigint): number {
  if (value < 0n) {
    return 0;
  }
  if (value > MAX_INT32_BIGINT) {
    return MAX_INT32;
  }
  return Number(value);
}

export function applyOptimisticHeroes(
  heroes: Adventurer[],
  delta: OptimisticDelta | null,
): Adventurer[] {
  if (delta === null) {
    return heroes;
  }

  const index = heroes.findIndex((hero) => hero.id === delta.adventurerId);
  if (index === -1) {
    return heroes;
  }

  const target = heroes[index];
  const currentGold = BigInt(target.gold_pieces);
  const nextGoldBigInt =
    delta.kind === 'order'
      ? currentGold - BigInt(delta.totalGp)
      : currentGold + BigInt(delta.goldEarned);
  const nextGold = clampGoldInt32(nextGoldBigInt);

  if (nextGold === target.gold_pieces) {
    return heroes;
  }

  const nextHeroes = heroes.slice();
  nextHeroes[index] = {
    ...target,
    gold_pieces: nextGold,
  };
  return nextHeroes;
}

export function applyOptimisticMenu(
  menu: MenuItem[],
  delta: OptimisticDelta | null,
): MenuItem[] {
  if (delta === null || delta.kind !== 'order') {
    return menu;
  }

  const index = menu.findIndex((item) => item.id === delta.itemId);
  if (index === -1) {
    return menu;
  }

  const target = menu[index];
  const nextStock = Math.max(0, target.stock - delta.quantity);
  if (nextStock === target.stock) {
    return menu;
  }

  const nextMenu = menu.slice();
  nextMenu[index] = {
    ...target,
    stock: nextStock,
  };
  return nextMenu;
}

export function canApplyOptimisticOrder(
  hero: Adventurer | null | undefined,
  item: MenuItem | null | undefined,
  quantity: number,
): { totalGp: number } | null {
  if (!hero || !item || !Number.isInteger(quantity) || quantity <= 0) {
    return null;
  }

  if (item.stock < quantity) {
    return null;
  }

  if (item.category === 'scroll' && hero.character_class !== 'wizard') {
    return null;
  }

  const price = calculateOrderPrice(item.price_gp, quantity);
  const totalGpBigInt = BigInt(price.totalGp);

  if (BigInt(hero.gold_pieces) < totalGpBigInt) {
    return null;
  }

  return { totalGp: Number(totalGpBigInt) };
}

export function canApplyOptimisticLoot(
  hero: Adventurer | null | undefined,
  goldEarned: number,
): boolean {
  if (!hero || !Number.isInteger(goldEarned) || goldEarned <= 0) {
    return false;
  }

  return BigInt(hero.gold_pieces) + BigInt(goldEarned) <= MAX_INT32_BIGINT;
}
