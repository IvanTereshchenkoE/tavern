import {
  API_BASE,
  fetchJsonGet,
  isFiniteInteger,
  isPlainObject,
} from '@/shared/api';
import type { Adventurer, LootResult } from '../model';

export function lootPath(adventurerId: number): string {
  return `${API_BASE}/adventurers/${adventurerId}/loot`;
}

export function isLootResult(data: unknown): data is LootResult {
  if (!isPlainObject(data)) {
    return false;
  }
  return (
    data.status === 'credited' &&
    isFiniteInteger(data.adventurer_id) &&
    isFiniteInteger(data.gold_earned) &&
    isFiniteInteger(data.gold_pieces)
  );
}

export function fetchAdventurers(signal?: AbortSignal): Promise<Adventurer[]> {
  return fetchJsonGet<Adventurer>(`${API_BASE}/adventurers`, 'список героев', {
    signal,
  });
}
