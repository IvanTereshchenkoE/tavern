import { create } from 'zustand';
import type { Adventurer, LootConfirmationView } from '@/entities/adventurer';
import type { MenuItem } from '@/entities/menu-item';
import type { OrderReceiptView } from '@/entities/order';

export interface TavernCounterState {
  selectedHeroId: number | null;
  selectedItemId: number | null;
  quantityInput: string;
  orderError: string | null;
  lootError: string | null;
  lastReceipt: OrderReceiptView | null;
  lastLoot: LootConfirmationView | null;
  lootResetKey: number;
  optimisticHeroId: number | null;
  optimisticItemId: number | null;
}

export interface TavernCounterActions {
  selectHero: (heroId: number | null) => void;
  syncSelectedHero: (heroes: Adventurer[]) => void;
  selectItem: (itemId: number | null) => void;
  resetOrderSelection: () => void;
  syncSelectedItem: (menu: MenuItem[]) => void;
  setQuantityInput: (value: string) => void;
  setOrderError: (error: string | null) => void;
  setLootError: (error: string | null) => void;
  setLastReceipt: (receipt: OrderReceiptView | null) => void;
  setLastLoot: (loot: LootConfirmationView | null) => void;
  incrementLootResetKey: () => void;
  setOptimisticTargets: (targets: {
    heroId: number | null;
    itemId: number | null;
  }) => void;
  clearOptimisticHero: () => void;
  clearOptimisticItem: () => void;
}

export type TavernCounterStore = TavernCounterState & TavernCounterActions;

const INITIAL_TAVERN_COUNTER_STATE: TavernCounterState = {
  selectedHeroId: null,
  selectedItemId: null,
  quantityInput: '1',
  orderError: null,
  lootError: null,
  lastReceipt: null,
  lastLoot: null,
  lootResetKey: 0,
  optimisticHeroId: null,
  optimisticItemId: null,
};

export const useTavernCounterStore = create<TavernCounterStore>((set) => ({
  ...INITIAL_TAVERN_COUNTER_STATE,

  selectHero: (heroId) =>
    set((state) => {
      if (heroId === state.selectedHeroId) {
        return state;
      }
      return {
        selectedHeroId: heroId,
        selectedItemId: null,
        quantityInput: '1',
        orderError: null,
        lootError: null,
      };
    }),

  syncSelectedHero: (heroes) =>
    set((state) => {
      if (heroes.length === 0) {
        if (state.selectedHeroId === null) {
          return state;
        }
        return {
          selectedHeroId: null,
          selectedItemId: null,
          quantityInput: '1',
          orderError: null,
          lootError: null,
        };
      }

      if (
        state.selectedHeroId !== null &&
        heroes.some((hero) => hero.id === state.selectedHeroId)
      ) {
        return state;
      }

      const nextHeroId = heroes[0].id;
      if (state.selectedHeroId === null) {
        return { selectedHeroId: nextHeroId };
      }

      return {
        selectedHeroId: nextHeroId,
        selectedItemId: null,
        quantityInput: '1',
        orderError: null,
        lootError: null,
      };
    }),

  selectItem: (itemId) =>
    set((state) => {
      if (itemId === null || state.selectedItemId === itemId) {
        if (state.selectedItemId === null && state.quantityInput === '1') {
          return state;
        }
        return { selectedItemId: null, quantityInput: '1' };
      }
      return { selectedItemId: itemId };
    }),

  resetOrderSelection: () =>
    set((state) =>
      state.selectedItemId === null && state.quantityInput === '1'
        ? state
        : { selectedItemId: null, quantityInput: '1' },
    ),

  syncSelectedItem: (menu) =>
    set((state) => {
      if (state.selectedItemId === null) {
        return state;
      }
      if (menu.some((item) => item.id === state.selectedItemId)) {
        return state;
      }
      return { selectedItemId: null, quantityInput: '1' };
    }),

  setQuantityInput: (value) =>
    set((state) =>
      state.quantityInput === value ? state : { quantityInput: value },
    ),

  setOrderError: (error) =>
    set((state) => (state.orderError === error ? state : { orderError: error })),

  setLootError: (error) =>
    set((state) => (state.lootError === error ? state : { lootError: error })),

  setLastReceipt: (receipt) => set({ lastReceipt: receipt }),

  setLastLoot: (loot) => set({ lastLoot: loot }),

  incrementLootResetKey: () =>
    set((state) => ({ lootResetKey: state.lootResetKey + 1 })),

  setOptimisticTargets: ({ heroId, itemId }) =>
    set((state) =>
      state.optimisticHeroId === heroId && state.optimisticItemId === itemId
        ? state
        : { optimisticHeroId: heroId, optimisticItemId: itemId },
    ),

  clearOptimisticHero: () =>
    set((state) =>
      state.optimisticHeroId === null ? state : { optimisticHeroId: null },
    ),

  clearOptimisticItem: () =>
    set((state) =>
      state.optimisticItemId === null ? state : { optimisticItemId: null },
    ),
}));

export function resetTavernCounterStore(): void {
  useTavernCounterStore.setState(INITIAL_TAVERN_COUNTER_STATE);
}
