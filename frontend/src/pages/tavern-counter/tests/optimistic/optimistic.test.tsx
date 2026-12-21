import {
  Profiler,
  type ComponentType,
  type NamedExoticComponent,
} from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Adventurer, LootResult } from '@/entities/adventurer';
import type { MenuItem, MenuItemSlotProps } from '@/entities/menu-item';
import type { OrderReceipt } from '@/entities/order';
import type { OrderFormProps } from '@/features/purchase-item';
import type { LootFormProps } from '@/features/submit-loot';
import type { HeaderBarProps } from '@/widgets/header-bar';
import type { HeroPanelProps } from '@/widgets/hero-panel';
import type { MenuPanelProps } from '@/widgets/menu-panel';
import {
  createDeferred,
  jsonResponse,
  parseFetchCall,
  renderWithQueryClient,
} from '../test-utils';

const renderCounters = vi.hoisted(() => ({
  heroPanel: 0,
  menuPanel: 0,
  lootForm: 0,
  orderForm: 0,
  orderFormCommits: 0,
  headerBar: 0,
  menuSlots: new Map<number, number>(),
  reset() {
    this.heroPanel = 0;
    this.menuPanel = 0;
    this.lootForm = 0;
    this.orderForm = 0;
    this.orderFormCommits = 0;
    this.headerBar = 0;
    this.menuSlots.clear();
  },
  slotCount(itemId: number): number {
    return this.menuSlots.get(itemId) ?? 0;
  },
}));

function unwrapMemo<P extends object>(
  comp: NamedExoticComponent<P>,
): ComponentType<P> {
  const maybeMemo = comp as unknown as { type?: ComponentType<P> };
  if (typeof maybeMemo.type !== 'function') {
    throw new Error('Expected component wrapped in React.memo');
  }
  return maybeMemo.type;
}

vi.mock('@/widgets/hero-panel', async (importOriginal) => {
  const React = await import('react');
  const mod = await importOriginal<typeof import('@/widgets/hero-panel')>();
  const Inner = unwrapMemo<HeroPanelProps>(mod.HeroPanel);
  return {
    ...mod,
    HeroPanel: React.memo(function TrackedHeroPanel(props: HeroPanelProps) {
      renderCounters.heroPanel += 1;
      return React.createElement(Inner, props);
    }),
  };
});

vi.mock('@/widgets/menu-panel', async (importOriginal) => {
  const React = await import('react');
  const mod = await importOriginal<typeof import('@/widgets/menu-panel')>();
  const Inner = unwrapMemo<MenuPanelProps>(mod.MenuPanel);
  return {
    ...mod,
    MenuPanel: React.memo(function TrackedMenuPanel(props: MenuPanelProps) {
      renderCounters.menuPanel += 1;
      return React.createElement(Inner, props);
    }),
  };
});

vi.mock('@/entities/menu-item', async (importOriginal) => {
  const React = await import('react');
  const mod = await importOriginal<typeof import('@/entities/menu-item')>();
  const Inner = unwrapMemo<MenuItemSlotProps>(mod.MenuItemSlot);
  return {
    ...mod,
    MenuItemSlot: React.memo(function TrackedMenuItemSlot(
      props: MenuItemSlotProps,
    ) {
      renderCounters.menuSlots.set(
        props.item.id,
        (renderCounters.menuSlots.get(props.item.id) ?? 0) + 1,
      );
      return React.createElement(Inner, props);
    }),
  };
});

vi.mock('@/features/submit-loot', async (importOriginal) => {
  const React = await import('react');
  const mod = await importOriginal<typeof import('@/features/submit-loot')>();
  const Inner = unwrapMemo<LootFormProps>(mod.LootForm);
  return {
    ...mod,
    LootForm: React.memo(function TrackedLootForm(props: LootFormProps) {
      renderCounters.lootForm += 1;
      return React.createElement(Inner, props);
    }),
  };
});

vi.mock('@/features/purchase-item', async (importOriginal) => {
  const React = await import('react');
  const mod = await importOriginal<typeof import('@/features/purchase-item')>();
  const Inner = unwrapMemo<OrderFormProps>(mod.OrderForm);
  return {
    ...mod,
    OrderForm: React.memo(function TrackedOrderForm(props: OrderFormProps) {
      renderCounters.orderForm += 1;
      return React.createElement(
        React.Profiler,
        {
          id: 'order-form',
          onRender: () => {
            renderCounters.orderFormCommits += 1;
          },
        },
        React.createElement(Inner, props),
      );
    }),
  };
});

vi.mock('@/widgets/header-bar', async (importOriginal) => {
  const React = await import('react');
  const mod = await importOriginal<typeof import('@/widgets/header-bar')>();
  const Inner = unwrapMemo<HeaderBarProps>(mod.HeaderBar);
  return {
    ...mod,
    HeaderBar: React.memo(function TrackedHeaderBar(props: HeaderBarProps) {
      renderCounters.headerBar += 1;
      return React.createElement(Inner, props);
    }),
  };
});

import { resetTavernCounterStore, TavernCounterPage } from '../..';

const INITIAL_HEROES: Adventurer[] = [
  { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 100 },
  { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 150 },
  { id: 3, name: 'Лис', character_class: 'rogue', gold_pieces: 30 },
];

const INITIAL_MENU: MenuItem[] = [
  { id: 1, name: 'Зелье лечения', category: 'potion', price_gp: 11, stock: 10 },
  {
    id: 2,
    name: 'Свиток Огненного шара',
    category: 'scroll',
    price_gp: 40,
    stock: 4,
  },
  { id: 3, name: 'Факел', category: 'gear', price_gp: 5, stock: 12 },
  { id: 4, name: 'Канат', category: 'gear', price_gp: 7, stock: 1 },
];

function makeReceipt(overrides: Partial<OrderReceipt> = {}): OrderReceipt {
  return {
    order_id: '95502d48-6cf9-4571-b7e3-47a74c0414cd',
    status: 'paid',
    adventurer_id: 1,
    item_id: 1,
    quantity: 3,
    unit_price_gp: 11,
    subtotal_gp: 33,
    discount_gp: 3,
    total_gp: 30,
    gold_pieces: 70,
    stock: 7,
    ...overrides,
  };
}

function makeLootResult(overrides: Partial<LootResult> = {}): LootResult {
  return {
    status: 'credited',
    adventurer_id: 1,
    gold_earned: 25,
    gold_pieces: 125,
    ...overrides,
  };
}

describe('App — Optimistic UI (React Query cache + Zustand)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    resetTavernCounterStore();
    fetchMock.mockReset();
    renderCounters.reset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('мгновенно показывает оптимистичный баланс (70 gp) и остаток (7) до ответа POST и чисто синхронизируется после 201 + GET', async () => {
    const postDeferred = createDeferred<Response>();
    const refreshMenuDeferred = createDeferred<Response>();
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    let menuState = INITIAL_MENU.map((m) => ({ ...m }));
    let getMenuCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(heroesState));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        getMenuCount += 1;
        if (getMenuCount === 2) {
          return refreshMenuDeferred.promise;
        }
        return Promise.resolve(jsonResponse(menuState));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        return postDeferred.promise;
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^100 gp$/);
    expect(screen.getByTestId('balance')).not.toHaveAttribute('data-optimistic');
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^10$/);

    await user.click(screen.getByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^30 gp$/);

    fireEvent.click(screen.getByRole('button', { name: 'Купить' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
    });
    expect(screen.getByTestId('balance')).toHaveAttribute(
      'data-optimistic',
      'true',
    );
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);
    expect(screen.getByTestId('stock-1')).toHaveAttribute(
      'data-optimistic',
      'true',
    );
    expect(screen.getByTestId('item-1')).toHaveAttribute(
      'data-optimistic',
      'true',
    );
    expect(screen.getByTestId('item-2')).not.toHaveAttribute('data-optimistic');

    heroesState = heroesState.map((h) =>
      h.id === 1 ? { ...h, gold_pieces: 70 } : h,
    );
    menuState = menuState.map((m) => (m.id === 1 ? { ...m, stock: 7 } : m));
    postDeferred.resolve(jsonResponse(makeReceipt(), 201));

    expect(await screen.findByTestId('receipt-total')).toHaveTextContent(
      /^30 gp$/,
    );
    await waitFor(() => {
      expect(screen.getByTestId('balance')).not.toHaveAttribute(
        'data-optimistic',
      );
    });
    expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);

    refreshMenuDeferred.resolve(jsonResponse(menuState));

    await waitFor(() => {
      expect(screen.getByTestId('stock-1')).not.toHaveAttribute(
        'data-optimistic',
      );
    });
    expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);
    expect(screen.getByTestId('item-1')).not.toHaveAttribute('data-optimistic');
  });

  it('откатывает Optimistic UI при 409 out_of_stock и при сетевом обрыве (unknown_outcome), а при «Повторить запрос» не списывает повторно', async () => {
    const firstPost = createDeferred<Response>();
    const secondPost = createDeferred<Response>();
    const retryPost = createDeferred<Response>();
    let postCall = 0;
    let getMenuCount = 0;
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    let menuState = INITIAL_MENU.map((m) => ({ ...m }));

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(heroesState));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        getMenuCount += 1;
        return Promise.resolve(jsonResponse(menuState));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        postCall += 1;
        if (postCall === 1) {
          return firstPost.promise;
        }
        if (postCall === 2) {
          return secondPost.promise;
        }
        return retryPost.promise;
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    fireEvent.click(screen.getByRole('button', { name: 'Купить' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
    });
    expect(screen.getByTestId('balance')).toHaveAttribute(
      'data-optimistic',
      'true',
    );
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);

    menuState = menuState.map((m) => (m.id === 1 ? { ...m, stock: 2 } : m));
    firstPost.resolve(
      jsonResponse(
        { code: 'out_of_stock', message: 'На складе недостаточно товара.' },
        409,
      ),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'На складе недостаточно товара.',
    );
    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^100 gp$/);
      expect(screen.getByTestId('stock-1')).toHaveTextContent(/^2$/);
    });
    expect(screen.getByTestId('balance')).not.toHaveAttribute('data-optimistic');
    expect(screen.getByTestId('stock-1')).not.toHaveAttribute('data-optimistic');
    expect(getMenuCount).toBe(2);

    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '1');
    fireEvent.click(screen.getByRole('button', { name: 'Купить' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^89 gp$/);
      expect(screen.getByTestId('stock-1')).toHaveTextContent(/^1$/);
    });
    expect(screen.getByTestId('balance')).toHaveAttribute(
      'data-optimistic',
      'true',
    );

    secondPost.reject(new TypeError('Failed to fetch'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Результат операции неизвестен');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^100 gp$/);
    expect(screen.getByTestId('balance')).not.toHaveAttribute('data-optimistic');
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^2$/);
    expect(screen.getByTestId('stock-1')).not.toHaveAttribute('data-optimistic');

    fireEvent.click(screen.getByRole('button', { name: 'Повторить запрос' }));
    await waitFor(() => {
      expect(postCall).toBe(3);
    });
    expect(screen.getByTestId('balance')).toHaveTextContent(/^100 gp$/);
    expect(screen.getByTestId('balance')).not.toHaveAttribute('data-optimistic');
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^2$/);
    expect(screen.getByTestId('stock-1')).not.toHaveAttribute('data-optimistic');

    heroesState = heroesState.map((h) =>
      h.id === 1 ? { ...h, gold_pieces: 89 } : h,
    );
    menuState = menuState.map((m) => (m.id === 1 ? { ...m, stock: 1 } : m));
    retryPost.resolve(
      jsonResponse(
        makeReceipt({
          quantity: 1,
          subtotal_gp: 11,
          discount_gp: 0,
          total_gp: 11,
          gold_pieces: 89,
          stock: 1,
        }),
        201,
      ),
    );

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^89 gp$/);
      expect(screen.getByTestId('stock-1')).toHaveTextContent(/^1$/);
    });
  });

  it('мгновенно показывает оптимистичный баланс при сдаче лута (+25 gp) и не мигает при 400 balance_overflow', async () => {
    const lootDeferred = createDeferred<Response>();
    const overflowDeferred = createDeferred<Response>();
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    let lootCall = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(heroesState));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (
        req.method === 'POST' &&
        req.pathname === '/api/v1/adventurers/1/loot'
      ) {
        lootCall += 1;
        return lootCall === 1 ? lootDeferred.promise : overflowDeferred.promise;
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    const lootInput = screen.getByLabelText('Золото за лут');
    await user.type(lootInput, '25');
    fireEvent.click(screen.getByRole('button', { name: 'Сдать лут' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^125 gp$/);
    });
    expect(screen.getByTestId('balance')).toHaveAttribute(
      'data-optimistic',
      'true',
    );
    expect(screen.getByTestId('item-1')).not.toHaveAttribute('data-optimistic');

    heroesState = heroesState.map((h) =>
      h.id === 1 ? { ...h, gold_pieces: 125 } : h,
    );
    lootDeferred.resolve(jsonResponse(makeLootResult(), 200));

    expect(await screen.findByTestId('loot-confirmation')).toHaveTextContent(
      '+25 gp',
    );
    await waitFor(() => {
      expect(screen.getByTestId('balance')).not.toHaveAttribute(
        'data-optimistic',
      );
    });
    expect(screen.getByTestId('balance')).toHaveTextContent(/^125 gp$/);

    await user.type(lootInput, '2147483647');
    fireEvent.click(screen.getByRole('button', { name: 'Сдать лут' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Сдать лут' })).toBeDisabled();
    });
    expect(screen.getByTestId('balance')).toHaveTextContent(/^125 gp$/);
    expect(screen.getByTestId('balance')).not.toHaveAttribute('data-optimistic');

    overflowDeferred.resolve(
      jsonResponse(
        {
          code: 'balance_overflow',
          message: 'Сумма превысит допустимый баланс.',
        },
        400,
      ),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Сумма превысит допустимый баланс.',
    );
    expect(screen.getByTestId('balance')).toHaveTextContent(/^125 gp$/);
  });
});

describe('App — Изоляция ререндеров (Structural Sharing + Zustand + React.memo)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    resetTavernCounterStore();
    fetchMock.mockReset();
    renderCounters.reset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('исключает лишние ререндеры при выборе товара, смене героя, вводе количества и частичном обновлении GET /menu и GET /adventurers', async () => {
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    let menuState = INITIAL_MENU.map((m) => ({ ...m }));
    const onProfilerRender = vi.fn();

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(heroesState));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(menuState));
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(
      <Profiler id="tavern-app" onRender={onProfilerRender}>
        <TavernCounterPage />
      </Profiler>,
    );
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    await user.click(screen.getByTestId('item-1'));
    expect(screen.getByTestId('item-1')).toHaveAttribute('aria-pressed', 'true');

    // 1) Выбор другого товара (item-1 -> item-3):
    // 0 лишних ререндеров HeroPanel, LootForm, HeaderBar и незатронутых слотов item-2, item-4
    renderCounters.reset();
    await user.click(screen.getByTestId('item-3'));
    expect(screen.getByTestId('item-3')).toHaveAttribute('aria-pressed', 'true');

    expect(renderCounters.heroPanel).toBe(0);
    expect(renderCounters.lootForm).toBe(0);
    expect(renderCounters.headerBar).toBe(0);
    expect(renderCounters.slotCount(1)).toBe(1);
    expect(renderCounters.slotCount(3)).toBe(1);
    expect(renderCounters.slotCount(2)).toBe(0);
    expect(renderCounters.slotCount(4)).toBe(0);

    // 2) Смена героя (Борин -> Мира):
    // item-3 снимает выделение, item-2 (свиток) разблокируется, а незатронутые слоты item-1 и item-4 и HeaderBar имеют 0 ререндеров
    renderCounters.reset();
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Герой' }),
      '2',
    );
    expect(screen.getByTestId('balance')).toHaveTextContent(/^150 gp$/);

    expect(renderCounters.headerBar).toBe(0);
    expect(renderCounters.slotCount(1)).toBe(0);
    expect(renderCounters.slotCount(2)).toBe(1);
    expect(renderCounters.slotCount(3)).toBe(1);
    expect(renderCounters.slotCount(4)).toBe(0);

    // Мира выбирает свиток
    await user.click(screen.getByTestId('item-2'));
    expect(screen.getByTestId('item-2')).toHaveAttribute('aria-pressed', 'true');

    // 3) Ввод числа в OrderForm («Количество») через Zustand atomic selector:
    // 0 лишних ререндеров MenuPanel, HeroPanel, LootForm, HeaderBar
    renderCounters.reset();
    const quantityInput = screen.getByLabelText('Количество');
    await user.clear(quantityInput);
    await user.type(quantityInput, '3');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^108 gp$/);

    expect(renderCounters.menuPanel).toBe(0);
    expect(renderCounters.heroPanel).toBe(0);
    expect(renderCounters.lootForm).toBe(0);
    expect(renderCounters.headerBar).toBe(0);
    expect(renderCounters.orderFormCommits).toBeGreaterThan(0);

    // 4) Обновление GET /menu, где изменился ТОЛЬКО stock у item-1 (10 -> 8):
    // 0 лишних ререндеров у MenuItemSlot для item-2, item-3, item-4 (structural sharing + React.memo)
    menuState = menuState.map((m) => (m.id === 1 ? { ...m, stock: 8 } : { ...m }));
    renderCounters.reset();

    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));
    await waitFor(() => {
      expect(screen.getByTestId('stock-1')).toHaveTextContent(/^8$/);
    });

    expect(renderCounters.slotCount(1)).toBe(1);
    expect(renderCounters.slotCount(2)).toBe(0);
    expect(renderCounters.slotCount(3)).toBe(0);
    expect(renderCounters.slotCount(4)).toBe(0);

    // 5) Обновление GET /adventurers, где изменился ТОЛЬКО баланс Миры (150 -> 175):
    // Узкие пропсы OrderForm и LootForm дают 0 ререндеров обеих форм
    heroesState = heroesState.map((h) =>
      h.id === 2 ? { ...h, gold_pieces: 175 } : { ...h },
    );
    renderCounters.reset();

    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));
    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^175 gp$/);
    });

    expect(renderCounters.orderForm).toBe(0);
    expect(renderCounters.lootForm).toBe(0);
    expect(onProfilerRender).toHaveBeenCalled();
  });
});
