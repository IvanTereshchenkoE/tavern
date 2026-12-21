import type { Adventurer } from './types';

export function reconcileHeroes(
  prev: Adventurer[],
  next: Adventurer[],
): Adventurer[] {
  if (prev.length === 0 && next.length === 0) {
    return prev;
  }

  const prevById = new Map<number, Adventurer>();
  for (const hero of prev) {
    prevById.set(hero.id, hero);
  }

  let changed = prev.length !== next.length;
  const reconciled = next.map((hero, index) => {
    const existing = prevById.get(hero.id);
    if (
      existing !== undefined &&
      existing.name === hero.name &&
      existing.character_class === hero.character_class &&
      existing.gold_pieces === hero.gold_pieces
    ) {
      if (prev[index] !== existing) {
        changed = true;
      }
      return existing;
    }

    changed = true;
    return hero;
  });

  return changed ? reconciled : prev;
}
