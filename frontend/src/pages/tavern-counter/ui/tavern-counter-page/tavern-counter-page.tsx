import { useCallback, useRef } from 'react';
import { isLootResult, lootPath } from '@/entities/adventurer';
import { isOrderReceipt, ORDERS_PATH } from '@/entities/order';
import { useIdempotentCommand } from '@/features/idempotent-command';
import type { OrderFormSubmitPayload } from '@/features/purchase-item';
import type { LootFormSubmitPayload } from '@/features/submit-loot';
import { getApiErrorMessage } from '@/shared/api';
import { HeaderBar } from '@/widgets/header-bar';
import { HeroPanel } from '@/widgets/hero-panel';
import { MenuPanel } from '@/widgets/menu-panel';
import { UncertainBanner } from '@/widgets/uncertain-banner';
import {
  canApplyOptimisticLoot,
  canApplyOptimisticOrder,
  useTavernCounterStore,
  useTavernData,
  type OptimisticCacheSnapshot,
} from '../../model';
import { LootCounterSection } from '../loot-counter-section';
import { OrderCounterSection } from '../order-counter-section';

export function TavernCounterPage() {
  const {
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
  } = useTavernData();

  const optimisticHeroId = useTavernCounterStore((s) => s.optimisticHeroId);
  const optimisticItemId = useTavernCounterStore((s) => s.optimisticItemId);

  const optimisticSnapshotRef = useRef<OptimisticCacheSnapshot | null>(null);

  const command = useIdempotentCommand({
    validateSuccessData: (data, snapshot) => {
      if (snapshot.kind === 'order') {
        return isOrderReceipt(data);
      }
      if (snapshot.kind === 'loot') {
        return isLootResult(data);
      }
      return false;
    },
    onSuccess: (data, snapshot) => {
      const store = useTavernCounterStore.getState();
      if (snapshot.kind === 'order' && isOrderReceipt(data)) {
        store.setOrderError(null);
        store.setLastReceipt({
          receipt: data,
          itemName: snapshot.meta?.itemName ?? `Товар #${data.item_id}`,
        });
        store.resetOrderSelection();
      } else if (snapshot.kind === 'loot' && isLootResult(data)) {
        store.setLootError(null);
        store.setLastLoot({
          result: data,
          heroName: snapshot.meta?.heroName ?? `Герой #${data.adventurer_id}`,
        });
        store.incrementLootResetKey();
      }
    },
    onBusinessError: (error, snapshot) => {
      rollbackOptimisticSnapshot(optimisticSnapshotRef.current);
      optimisticSnapshotRef.current = null;

      const store = useTavernCounterStore.getState();
      if (snapshot.kind === 'order') {
        store.setOrderError(getApiErrorMessage(error.code, error.message));
        if (error.code === 'out_of_stock') {
          void refreshMenu();
        } else if (error.code === 'not_enough_gold') {
          void refreshHeroes();
        }
      } else if (snapshot.kind === 'loot') {
        store.setLootError(getApiErrorMessage(error.code, error.message));
      }
    },
    onUncertain: () => {
      rollbackOptimisticSnapshot(optimisticSnapshotRef.current);
      optimisticSnapshotRef.current = null;
    },
    refreshAfterSuccess: async (kind) => {
      if (kind === 'loot') {
        const result = await refreshHeroes();
        if (!result.ok) {
          rollbackOptimisticSnapshot(optimisticSnapshotRef.current, {
            heroes: true,
            menu: false,
          });
        }
        optimisticSnapshotRef.current = null;
        return result.ok;
      }
      const result = await refreshAll();
      if (!result.heroes.ok || !result.menu.ok) {
        rollbackOptimisticSnapshot(optimisticSnapshotRef.current, {
          heroes: !result.heroes.ok,
          menu: !result.menu.ok,
        });
      }
      optimisticSnapshotRef.current = null;
      return result.heroes.ok && result.menu.ok;
    },
    refreshAfterCancel: async () => {
      optimisticSnapshotRef.current = null;
      await refreshAll();
    },
  });

  const {
    status: commandStatus,
    activeKind: commandActiveKind,
    uncertainReason,
    isBusy,
    isRefreshing,
    submitNew,
    retryPending,
    cancelPending,
    retryRefresh,
  } = command;

  const isConfirmedRefreshFailed = commandStatus === 'confirmed_refresh_failed';
  const operationsDisabled =
    heroesStatus !== 'ready' || heroes.length === 0 || isBusy;

  const heroesRef = useRef(heroes);
  heroesRef.current = heroes;
  const menuRef = useRef(menu);
  menuRef.current = menu;
  const isBusyRef = useRef(isBusy);
  isBusyRef.current = isBusy;
  const submitLockRef = useRef(false);

  const isBalanceOptimistic =
    optimisticHeroId !== null &&
    selectedHeroId !== null &&
    optimisticHeroId === selectedHeroId;

  const handleRefreshAll = useCallback(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleRefreshMenu = useCallback(() => {
    void refreshMenu();
  }, [refreshMenu]);

  const handleRefreshHeroes = useCallback(() => {
    void refreshHeroes();
  }, [refreshHeroes]);

  const handleOrderSubmit = useCallback(
    (payload: OrderFormSubmitPayload) => {
      if (isBusyRef.current || submitLockRef.current) {
        return;
      }

      submitLockRef.current = true;
      useTavernCounterStore.getState().setOrderError(null);

      const currentHeroes = heroesRef.current;
      const currentMenu = menuRef.current;
      const hero =
        currentHeroes.find((h) => h.id === payload.adventurerId) ?? null;
      const item = currentMenu.find((i) => i.id === payload.itemId) ?? null;
      const priceCheck = canApplyOptimisticOrder(hero, item, payload.quantity);

      if (priceCheck !== null) {
        optimisticSnapshotRef.current = applyOptimisticDelta({
          kind: 'order',
          adventurerId: payload.adventurerId,
          itemId: payload.itemId,
          quantity: payload.quantity,
          totalGp: priceCheck.totalGp,
        });
      } else {
        optimisticSnapshotRef.current = null;
      }

      const promise = submitNew({
        kind: 'order',
        path: ORDERS_PATH,
        payload: {
          adventurer_id: payload.adventurerId,
          item_id: payload.itemId,
          quantity: payload.quantity,
        },
        meta: {
          itemName: payload.itemName,
        },
      });

      void promise.finally(() => {
        submitLockRef.current = false;
      });
    },
    [applyOptimisticDelta, submitNew],
  );

  const handleLootSubmit = useCallback(
    (payload: LootFormSubmitPayload) => {
      if (isBusyRef.current || submitLockRef.current) {
        return;
      }

      submitLockRef.current = true;
      useTavernCounterStore.getState().setLootError(null);

      const currentHeroes = heroesRef.current;
      const hero =
        currentHeroes.find((h) => h.id === payload.adventurerId) ?? null;

      if (canApplyOptimisticLoot(hero, payload.goldEarned)) {
        optimisticSnapshotRef.current = applyOptimisticDelta({
          kind: 'loot',
          adventurerId: payload.adventurerId,
          goldEarned: payload.goldEarned,
        });
      } else {
        optimisticSnapshotRef.current = null;
      }

      const promise = submitNew({
        kind: 'loot',
        path: lootPath(payload.adventurerId),
        payload: {
          gold_earned: payload.goldEarned,
        },
        meta: {
          heroName: payload.heroName,
        },
      });

      void promise.finally(() => {
        submitLockRef.current = false;
      });
    },
    [applyOptimisticDelta, submitNew],
  );

  const handleRetryPost = useCallback(() => {
    const store = useTavernCounterStore.getState();
    store.setOrderError(null);
    store.setLootError(null);
    optimisticSnapshotRef.current = null;
    void retryPending();
  }, [retryPending]);

  const handleCancelPending = useCallback(() => {
    const store = useTavernCounterStore.getState();
    store.setOrderError(null);
    store.setLootError(null);
    optimisticSnapshotRef.current = null;
    cancelPending();
  }, [cancelPending]);

  const handleRetryRefresh = useCallback(() => {
    void retryRefresh();
  }, [retryRefresh]);

  return (
    <div className="min-h-screen flex flex-col">
      <HeaderBar
        showRefreshButton={!isConfirmedRefreshFailed}
        disabled={isBusy}
        onRefreshAll={handleRefreshAll}
      />

      <main className="w-full max-w-[1160px] mx-auto flex-1 px-4 py-6 sm:px-6">
        <UncertainBanner
          status={commandStatus}
          activeKind={commandActiveKind}
          reason={uncertainReason}
          isRefreshing={isRefreshing}
          onRetryPost={handleRetryPost}
          onCancelPending={handleCancelPending}
          onRetryRefresh={handleRetryRefresh}
        />

        <div className="grid grid-cols-1 min-[960px]:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)] gap-6 items-start">
          <div className="min-w-0 flex flex-col gap-5">
            <MenuPanel
              menu={menu}
              status={menuStatus}
              error={isConfirmedRefreshFailed ? null : menuError}
              isLoading={isMenuLoading}
              selectedHeroClass={selectedHero?.character_class ?? null}
              selectedItemId={selectedItemId}
              optimisticItemId={optimisticItemId}
              disabled={isBusy}
              onSelectItem={selectItem}
              onRetry={handleRefreshMenu}
            />

            <LootCounterSection
              selectedHeroId={selectedHeroId}
              selectedHeroName={selectedHero?.name ?? null}
              disabled={operationsDisabled}
              submitting={
                commandStatus === 'submitting' && commandActiveKind === 'loot'
              }
              onSubmit={handleLootSubmit}
            />
          </div>

          <div className="min-w-0 flex flex-col gap-5">
            <HeroPanel
              heroes={heroes}
              status={heroesStatus}
              error={isConfirmedRefreshFailed ? null : heroesError}
              isLoading={isHeroesLoading}
              selectedHeroId={selectedHeroId}
              selectedHero={selectedHero}
              isBalanceOptimistic={isBalanceOptimistic}
              disabled={isBusy}
              onSelectHero={selectHero}
              onRetry={handleRefreshHeroes}
            />

            <OrderCounterSection
              selectedHeroId={selectedHeroId}
              selectedItem={selectedItem}
              disabled={operationsDisabled}
              submitting={
                commandStatus === 'submitting' && commandActiveKind === 'order'
              }
              onSubmit={handleOrderSubmit}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
