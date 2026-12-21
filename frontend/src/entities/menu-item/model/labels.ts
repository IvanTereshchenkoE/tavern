import type { ItemCategory } from './types';

export const ITEM_CATEGORY_LABELS: Record<ItemCategory, string> = {
  potion: 'Зелье',
  scroll: 'Свиток',
  gear: 'Снаряжение',
};

export function formatItemCategory(category: ItemCategory): string {
  return ITEM_CATEGORY_LABELS[category];
}
