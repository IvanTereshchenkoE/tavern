import type { MenuItem } from './types';

export function reconcileMenu(prev: MenuItem[], next: MenuItem[]): MenuItem[] {
  if (prev.length === 0 && next.length === 0) {
    return prev;
  }

  const prevById = new Map<number, MenuItem>();
  for (const item of prev) {
    prevById.set(item.id, item);
  }

  let changed = prev.length !== next.length;
  const reconciled = next.map((item, index) => {
    const existing = prevById.get(item.id);
    if (
      existing !== undefined &&
      existing.name === item.name &&
      existing.category === item.category &&
      existing.price_gp === item.price_gp &&
      existing.stock === item.stock
    ) {
      if (prev[index] !== existing) {
        changed = true;
      }
      return existing;
    }

    changed = true;
    return item;
  });

  return changed ? reconciled : prev;
}
