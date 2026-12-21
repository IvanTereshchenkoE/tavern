import {
  isCancelledError,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  fetchAdventurers,
  reconcileHeroes,
  type Adventurer,
} from '@/entities/adventurer';
import { fetchMenu, reconcileMenu, type MenuItem } from '@/entities/menu-item';
import type { ResourceRefreshResult, ResourceStatus } from '@/shared/api';
import {
  applyOptimisticHeroes,
  applyOptimisticMenu,
  type OptimisticDelta,
} from './optimistic-ledger';
import { useTavernCounterStore } from './tavern-counter-store';

export const ADVENTURERS_QUERY_KEY = ['adventurers'] as const;
export const MENU_QUERY_KEY = ['menu'] as const;

const EMPTY_HEROES: Adventurer[] = [];
const EMPTY_MENU: MenuItem[] = [];

export interface OptimisticCacheSnapshot {
  prevHeroes: Adventurer[] | undefined;
  prevMenu: MenuItem[] | undefined;
}

export interface UseTavernDataResult {
  heroes: Adventurer[];
  heroesStatus: ResourceStatus;
  heroesError: string | null;
  isHeroesLoading: boolean;
  menu: MenuItem[];
  menuStatus: ResourceStatus;
  menuError: string | null;
  isMenuLoading: boolean;
  selectedHeroId: number | null;
  selectedHero: Adventurer | null;
  selectedItemId: number | null;
  selectedItem: MenuItem | null;
  selectHero: (id: number | null) => void;
  selectItem: (id: number | null) => void;
  refreshHeroes: () => Promise<ResourceRefreshResult>;
  refreshMenu: () => Promise<ResourceRefreshResult>;
  refreshAll: () => Promise<{
    heroes: ResourceRefreshResult;
    menu: ResourceRefreshResult;
  }>;
  applyOptimisticDelta: (delta: OptimisticDelta) => OptimisticCacheSnapshot;
  rollbackOptimisticSnapshot: (
    snapshot: OptimisticCacheSnapshot | null,
    scope?: { heroes?: boolean; menu?: boolean },
  ) => void;
}

function resolveResourceStatus<T>(
  data: T | undefined,
  error: Error | null,
  isFetching: boolean,
): ResourceStatus {
  if (data !== undefined) {
    return 'ready';
  }
  if (isFetching) {
    return 'loading';
  }
  return error ? 'error' : 'loading';
}

function resolveResourceError(
  error: Error | null,
  isFetching: boolean,
  fallback: string,
): string | null {
  if (isFetching || !error) {
    return null;
  }
  return error.message.trim().length > 0 ? error.message : fallback;
}

function isAbortOrCancelledError(err: unknown): boolean {
  if (isCancelledError(err)) {
    return true;
  }
  if (isAxiosError(err) && err.code === 'ERR_CANCELED') {
    return true;
  }
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name: unknown }).name === 'AbortError'
  );
}

export function useTavernData(): UseTavernDataResult {
  const queryClient = useQueryClient();

  const selectedHeroId = useTavernCounterStore((s) => s.selectedHeroId);
  const selectedItemId = useTavernCounterStore((s) => s.selectedItemId);
  const selectHero = useTavernCounterStore((s) => s.selectHero);
  const selectItem = useTavernCounterStore((s) => s.selectItem);

  const adventurersQuery = useQuery<Adventurer[], Error>({
    queryKey: ADVENTURERS_QUERY_KEY,
    queryFn: ({ signal }) => fetchAdventurers(signal),
    structuralSharing: (oldData, newData) => {
      const next = newData as Adventurer[];
      if (!Array.isArray(oldData)) {
        return next;
      }
      return reconcileHeroes(oldData as Adventurer[], next);
    },
  });

  const menuQuery = useQuery<MenuItem[], Error>({
    queryKey: MENU_QUERY_KEY,
    queryFn: ({ signal }) => fetchMenu(signal),
    structuralSharing: (oldData, newData) => {
      const next = newData as MenuItem[];
      if (!Array.isArray(oldData)) {
        return next;
      }
      return reconcileMenu(oldData as MenuItem[], next);
    },
  });

  useEffect(() => {
    if (adventurersQuery.data !== undefined) {
      useTavernCounterStore
        .getState()
        .syncSelectedHero(adventurersQuery.data);
    }
  }, [adventurersQuery.data]);

  useEffect(() => {
    if (menuQuery.data !== undefined) {
      useTavernCounterStore.getState().syncSelectedItem(menuQuery.data);
    }
  }, [menuQuery.data]);

  const adventurersRefetchRef = useRef(adventurersQuery.refetch);
  adventurersRefetchRef.current = adventurersQuery.refetch;
  const menuRefetchRef = useRef(menuQuery.refetch);
  menuRefetchRef.current = menuQuery.refetch;

  const refreshHeroes = useCallback(async (): Promise<ResourceRefreshResult> => {
    const result = await adventurersRefetchRef.current({ cancelRefetch: true });

    if (result.error) {
      if (isAbortOrCancelledError(result.error)) {
        return { ok: false, stale: true };
      }
      const message =
        result.error.message.trim().length > 0
          ? result.error.message
          : 'Не удалось загрузить список героев.';
      return { ok: false, stale: false, error: message };
    }

    useTavernCounterStore.getState().clearOptimisticHero();
    return { ok: true, stale: false };
  }, []);

  const refreshMenu = useCallback(async (): Promise<ResourceRefreshResult> => {
    const result = await menuRefetchRef.current({ cancelRefetch: true });

    if (result.error) {
      if (isAbortOrCancelledError(result.error)) {
        return { ok: false, stale: true };
      }
      const message =
        result.error.message.trim().length > 0
          ? result.error.message
          : 'Не удалось загрузить меню таверны.';
      return { ok: false, stale: false, error: message };
    }

    useTavernCounterStore.getState().clearOptimisticItem();
    return { ok: true, stale: false };
  }, []);

  const refreshAll = useCallback(async () => {
    const [heroesSettled, menuSettled] = await Promise.allSettled([
      refreshHeroes(),
      refreshMenu(),
    ]);

    return {
      heroes:
        heroesSettled.status === 'fulfilled'
          ? heroesSettled.value
          : {
              ok: false,
              stale: false,
              error: 'Не удалось загрузить список героев.',
            },
      menu:
        menuSettled.status === 'fulfilled'
          ? menuSettled.value
          : {
              ok: false,
              stale: false,
              error: 'Не удалось загрузить меню таверны.',
            },
    };
  }, [refreshHeroes, refreshMenu]);

  const applyOptimisticDelta = useCallback(
    (delta: OptimisticDelta): OptimisticCacheSnapshot => {
      const prevHeroes = queryClient.getQueryData<Adventurer[]>(
        ADVENTURERS_QUERY_KEY,
      );
      const prevMenu = queryClient.getQueryData<MenuItem[]>(MENU_QUERY_KEY);

      queryClient.setQueryData<Adventurer[]>(ADVENTURERS_QUERY_KEY, (old) =>
        old ? applyOptimisticHeroes(old, delta) : old,
      );

      if (delta.kind === 'order') {
        queryClient.setQueryData<MenuItem[]>(MENU_QUERY_KEY, (old) =>
          old ? applyOptimisticMenu(old, delta) : old,
        );
      }

      useTavernCounterStore.getState().setOptimisticTargets({
        heroId: delta.adventurerId,
        itemId: delta.kind === 'order' ? delta.itemId : null,
      });

      return { prevHeroes, prevMenu };
    },
    [queryClient],
  );

  const rollbackOptimisticSnapshot = useCallback(
    (
      snapshot: OptimisticCacheSnapshot | null,
      scope: { heroes?: boolean; menu?: boolean } = {},
    ): void => {
      if (snapshot) {
        if (scope.heroes !== false && snapshot.prevHeroes !== undefined) {
          queryClient.setQueryData<Adventurer[]>(
            ADVENTURERS_QUERY_KEY,
            snapshot.prevHeroes,
          );
        }
        if (scope.menu !== false && snapshot.prevMenu !== undefined) {
          queryClient.setQueryData<MenuItem[]>(
            MENU_QUERY_KEY,
            snapshot.prevMenu,
          );
        }
      }

      useTavernCounterStore.getState().setOptimisticTargets({
        heroId: null,
        itemId: null,
      });
    },
    [queryClient],
  );

  const heroes = adventurersQuery.data ?? EMPTY_HEROES;
  const menu = menuQuery.data ?? EMPTY_MENU;

  const heroesStatus = resolveResourceStatus(
    adventurersQuery.data,
    adventurersQuery.error,
    adventurersQuery.isFetching,
  );
  const heroesError = resolveResourceError(
    adventurersQuery.error,
    adventurersQuery.isFetching,
    'Не удалось загрузить список героев.',
  );
  const isHeroesLoading = adventurersQuery.isFetching;

  const menuStatus = resolveResourceStatus(
    menuQuery.data,
    menuQuery.error,
    menuQuery.isFetching,
  );
  const menuError = resolveResourceError(
    menuQuery.error,
    menuQuery.isFetching,
    'Не удалось загрузить меню таверны.',
  );
  const isMenuLoading = menuQuery.isFetching;

  const selectedHero = useMemo(
    () =>
      selectedHeroId === null
        ? null
        : (heroes.find((h) => h.id === selectedHeroId) ?? null),
    [heroes, selectedHeroId],
  );

  const selectedItem = useMemo(
    () =>
      selectedItemId === null
        ? null
        : (menu.find((i) => i.id === selectedItemId) ?? null),
    [menu, selectedItemId],
  );

  return {
    heroes,
    heroesStatus,
    heroesError,
    isHeroesLoading,
    menu,
    menuStatus,
    menuError,
    isMenuLoading,
    selectedHeroId,
    selectedHero,
    selectedItemId,
    selectedItem,
    selectHero,
    selectItem,
    refreshHeroes,
    refreshMenu,
    refreshAll,
    applyOptimisticDelta,
    rollbackOptimisticSnapshot,
  };
}
