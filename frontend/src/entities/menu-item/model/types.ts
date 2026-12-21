export type ItemCategory = 'potion' | 'scroll' | 'gear';

export interface MenuItem {
  id: number;
  name: string;
  category: ItemCategory;
  price_gp: number;
  stock: number;
}
