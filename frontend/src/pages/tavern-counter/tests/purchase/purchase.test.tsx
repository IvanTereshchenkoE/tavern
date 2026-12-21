import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Adventurer } from '@/entities/adventurer';
import type { MenuItem } from '@/entities/menu-item';
import type { OrderReceipt } from '@/entities/order';
import { resetTavernCounterStore, TavernCounterPage } from '../..';
import {
  createDeferred,
  jsonResponse,
  parseFetchCall,
  renderWithQueryClient,
} from '../test-utils';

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

describe('App S2 — Провести продажу', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    resetTavernCounterStore();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('проводит покупку 3 зелий, показывает чек, обновляет GET и выдает новый ключ при следующей покупке', async () => {
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    let menuState = INITIAL_MENU.map((m) => ({ ...m }));
    const postCalls: { url: string; body: Record<string, unknown> }[] = [];
    let getHeroesCount = 0;
    let getMenuCount = 0;

    fetchMock.mockImplementation(async (input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        getHeroesCount += 1;
        return jsonResponse(heroesState);
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        getMenuCount += 1;
        return jsonResponse(menuState);
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        const body = JSON.parse(await req.readBody()) as Record<
          string,
          unknown
        >;
        postCalls.push({ url: req.pathname, body });

        if (postCalls.length === 1) {
          heroesState = heroesState.map((h) =>
            h.id === 1 ? { ...h, gold_pieces: 70 } : h,
          );
          menuState = menuState.map((m) =>
            m.id === 1 ? { ...m, stock: 7 } : m,
          );
          return jsonResponse(makeReceipt(), 201);
        }

        heroesState = heroesState.map((h) =>
          h.id === 1 ? { ...h, gold_pieces: 59 } : h,
        );
        menuState = menuState.map((m) => (m.id === 1 ? { ...m, stock: 6 } : m));
        return jsonResponse(
          makeReceipt({
            order_id: '22222222-6cf9-4571-b7e3-47a74c0414cd',
            quantity: 1,
            subtotal_gp: 11,
            discount_gp: 0,
            total_gp: 11,
            gold_pieces: 59,
            stock: 6,
          }),
          201,
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    await user.click(screen.getByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^30 gp$/);

    await user.click(screen.getByRole('button', { name: 'Купить' }));

    expect(await screen.findByTestId('receipt-total')).toHaveTextContent(
      /^30 gp$/,
    );
    expect(
      screen.getByText('95502d48-6cf9-4571-b7e3-47a74c0414cd'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);

    expect(postCalls).toHaveLength(1);
    expect(Object.keys(postCalls[0].body).sort()).toEqual([
      'adventurer_id',
      'idempotency_key',
      'item_id',
      'quantity',
    ]);
    expect(postCalls[0].body).toEqual({
      idempotency_key: expect.stringMatching(/\S+/),
      adventurer_id: 1,
      item_id: 1,
      quantity: 3,
    });
    expect(getHeroesCount).toBe(2);
    expect(getMenuCount).toBe(2);

    expect(screen.getByTestId('item-1')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    await user.click(screen.getByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '1');
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    await waitFor(() => {
      expect(screen.getByTestId('receipt-total')).toHaveTextContent(/^11 gp$/);
    });
    expect(postCalls).toHaveLength(2);
    expect(postCalls[1].body.idempotency_key).not.toBe(
      postCalls[0].body.idempotency_key,
    );
    expect(screen.getByTestId('balance')).toHaveTextContent(/^59 gp$/);
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^6$/);
  });

  it('использует серверный итог в чеке (total_gp: 42 при локальном превью 30 gp)', async () => {
    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(INITIAL_HEROES));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        return Promise.resolve(jsonResponse(makeReceipt({ total_gp: 42 }), 201));
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^30 gp$/);

    await user.click(screen.getByRole('button', { name: 'Купить' }));

    expect(await screen.findByTestId('receipt-total')).toHaveTextContent(
      /^42 gp$/,
    );
  });

  it('блокирует двойную отправку на отложенном ответе (ровно один POST)', async () => {
    const postDeferred = createDeferred<Response>();
    let postCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(INITIAL_HEROES));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        postCount += 1;
        return postDeferred.promise;
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-1'));
    const buyButton = screen.getByRole('button', { name: 'Купить' });
    const form = buyButton.closest('form');
    expect(form).not.toBeNull();

    fireEvent.click(buyButton);
    fireEvent.click(buyButton);
    fireEvent.submit(form!);

    await waitFor(() => {
      expect(postCount).toBe(1);
    });
    expect(buyButton).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeDisabled();
    expect(screen.getByTestId('item-1')).toBeDisabled();

    postDeferred.resolve(
      jsonResponse(makeReceipt({ quantity: 1, total_gp: 11 }), 201),
    );

    expect(await screen.findByTestId('receipt-total')).toHaveTextContent(
      /^11 gp$/,
    );
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Герой' })).toBeEnabled();
    });
    expect(postCount).toBe(1);
  });

  it('при потере ответа показывает «Результат операции неизвестен», блокирует форму и безопасно повторяет тот же снимок', async () => {
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    let menuState = INITIAL_MENU.map((m) => ({ ...m }));
    const postAttempts: { url: string; method: string; body: string }[] = [];

    fetchMock.mockImplementation(async (input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return jsonResponse(heroesState);
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return jsonResponse(menuState);
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        postAttempts.push({
          url: req.pathname,
          method: req.method,
          body: await req.readBody(),
        });
        if (postAttempts.length === 1) {
          heroesState = heroesState.map((h) =>
            h.id === 2 ? { ...h, gold_pieces: 145 } : h,
          );
          menuState = menuState.map((m) =>
            m.id === 3 ? { ...m, stock: 11 } : m,
          );
          throw new TypeError('Failed to fetch');
        }
        if (postAttempts.length === 2) {
          return jsonResponse(
            makeReceipt({
              order_id: 'aaaa1111-0000-4000-8000-000000000001',
              adventurer_id: 2,
              item_id: 3,
              quantity: 1,
              unit_price_gp: 5,
              subtotal_gp: 5,
              discount_gp: 0,
              total_gp: 5,
              gold_pieces: 145,
              stock: 11,
            }),
            201,
          );
        }
        heroesState = heroesState.map((h) =>
          h.id === 2 ? { ...h, gold_pieces: 140 } : h,
        );
        menuState = menuState.map((m) =>
          m.id === 3 ? { ...m, stock: 10 } : m,
        );
        return jsonResponse(
          makeReceipt({
            order_id: 'bbbb2222-0000-4000-8000-000000000002',
            adventurer_id: 2,
            item_id: 3,
            quantity: 1,
            unit_price_gp: 5,
            subtotal_gp: 5,
            discount_gp: 0,
            total_gp: 5,
            gold_pieces: 140,
            stock: 10,
          }),
          201,
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    const heroSelect = await screen.findByRole('combobox', { name: 'Герой' });
    await user.selectOptions(heroSelect, '2');
    await user.click(screen.getByTestId('item-3'));
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Результат операции неизвестен');
    expect(
      screen.getByRole('button', { name: 'Повторить запрос' }),
    ).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeDisabled();
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    expect(screen.getByTestId('item-3')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Купить' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Повторить запрос' }));

    expect(await screen.findByTestId('receipt-total')).toHaveTextContent(
      /^5 gp$/,
    );
    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^145 gp$/);
    });
    expect(screen.getByTestId('stock-3')).toHaveTextContent(/^11$/);
    expect(postAttempts).toHaveLength(2);
    expect(postAttempts[1]).toEqual(postAttempts[0]);

    await user.click(screen.getByTestId('item-3'));
    await user.click(screen.getByRole('button', { name: 'Купить' }));
    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^140 gp$/);
    });
    expect(postAttempts).toHaveLength(3);
    const firstKey = (
      JSON.parse(postAttempts[0].body) as { idempotency_key: string }
    ).idempotency_key;
    const thirdKey = (
      JSON.parse(postAttempts[2].body) as { idempotency_key: string }
    ).idempotency_key;
    expect(thirdKey).not.toBe(firstKey);
  });

  it('явная отмена из unknown_outcome разблокирует формы и обновляет данные через GET без повтора POST', async () => {
    let postCount = 0;
    let getHeroesCount = 0;
    let getMenuCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        getHeroesCount += 1;
        const heroes =
          getHeroesCount === 1
            ? INITIAL_HEROES
            : INITIAL_HEROES.map((h) =>
                h.id === 1 ? { ...h, gold_pieces: 89 } : h,
              );
        return Promise.resolve(jsonResponse(heroes));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        getMenuCount += 1;
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        postCount += 1;
        return Promise.resolve(jsonResponse({ code: 'internal_error' }, 500));
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-1'));
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Результат операции неизвестен');
    expect(alert).toHaveTextContent(/могла уже пройти на сервере/i);

    await user.click(
      screen.getByRole('button', { name: 'Отменить и обновить данные' }),
    );

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^89 gp$/);
    });
    expect(
      screen.queryByRole('button', { name: 'Повторить запрос' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeEnabled();
    expect(postCount).toBe(1);
    expect(getHeroesCount).toBe(2);
    expect(getMenuCount).toBe(2);
  });

  it('при сбое GET после HTTP 201 сохраняет чек, скрывает «Повторить запрос», и «Обновить данные» отправляет только GET', async () => {
    let postCount = 0;
    let getMenuCount = 0;
    let getHeroesCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        getHeroesCount += 1;
        const heroes =
          getHeroesCount === 1
            ? INITIAL_HEROES
            : INITIAL_HEROES.map((h) =>
                h.id === 1 ? { ...h, gold_pieces: 70 } : h,
              );
        return Promise.resolve(jsonResponse(heroes));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        getMenuCount += 1;
        if (getMenuCount === 2) {
          return Promise.resolve(jsonResponse({ code: 'internal_error' }, 500));
        }
        const menu =
          getMenuCount === 1
            ? INITIAL_MENU
            : INITIAL_MENU.map((m) => (m.id === 1 ? { ...m, stock: 7 } : m));
        return Promise.resolve(jsonResponse(menu));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        postCount += 1;
        return Promise.resolve(jsonResponse(makeReceipt(), 201));
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    expect(await screen.findByTestId('receipt-total')).toHaveTextContent(
      /^30 gp$/,
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/повторять покупку не нужно/i);
    expect(
      screen.queryByRole('button', { name: 'Повторить запрос' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeDisabled();
    // При сбое GET /menu оптимистический остаток откачен до серверного снимка (10)
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^10$/);
    expect(screen.getByTestId('stock-1')).not.toHaveAttribute('data-optimistic');
    expect(postCount).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));

    await waitFor(() => {
      expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);
    });
    expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
    expect(screen.getByTestId('receipt-total')).toHaveTextContent(/^30 gp$/);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeEnabled();
    expect(postCount).toBe(1);
    expect(getMenuCount).toBe(3);
  });

  it('при 400 not_enough_gold показывает alert, обновляет баланс через GET и не скрывает alert', async () => {
    let getHeroesCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        getHeroesCount += 1;
        const heroes =
          getHeroesCount === 1
            ? INITIAL_HEROES
            : INITIAL_HEROES.map((h) =>
                h.id === 3 ? { ...h, gold_pieces: 12 } : h,
              );
        return Promise.resolve(jsonResponse(heroes));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        return Promise.resolve(
          jsonResponse(
            { code: 'not_enough_gold', message: 'У героя недостаточно золота.' },
            400,
          ),
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    const heroSelect = await screen.findByRole('combobox', { name: 'Герой' });
    await user.selectOptions(heroSelect, '3');
    await user.click(screen.getByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '5');
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('У героя недостаточно золота.');

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^12 gp$/);
    });
    expect(getHeroesCount).toBe(2);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'У героя недостаточно золота.',
    );
  });

  it('при 409 out_of_stock показывает alert, обновляет меню и не скрывает alert; маг Мира успешно покупает свиток', async () => {
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    let menuState = INITIAL_MENU.map((m) => ({ ...m }));
    let getMenuCount = 0;
    let postCall = 0;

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
          menuState = menuState.map((m) =>
            m.id === 3 ? { ...m, stock: 11 } : m,
          );
          return Promise.resolve(
            jsonResponse(
              { code: 'out_of_stock', message: 'На складе недостаточно товара.' },
              409,
            ),
          );
        }
        heroesState = heroesState.map((h) =>
          h.id === 2 ? { ...h, gold_pieces: 110 } : h,
        );
        menuState = menuState.map((m) => (m.id === 2 ? { ...m, stock: 3 } : m));
        return Promise.resolve(
          jsonResponse(
            makeReceipt({
              order_id: 'dddd4444-0000-4000-8000-000000000004',
              adventurer_id: 2,
              item_id: 2,
              quantity: 1,
              unit_price_gp: 40,
              subtotal_gp: 40,
              discount_gp: 0,
              total_gp: 40,
              gold_pieces: 110,
              stock: 3,
            }),
            201,
          ),
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-3'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '12');
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'На складе недостаточно товара.',
    );
    await waitFor(() => {
      expect(screen.getByTestId('stock-3')).toHaveTextContent(/^11$/);
    });
    expect(getMenuCount).toBe(2);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'На складе недостаточно товара.',
    );

    // Смена героя на мага Миру очищает ошибку, сбрасывает количество в 1 и разблокирует свиток
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Герой' }),
      '2',
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Количество')).toHaveValue('1');

    await user.click(screen.getByTestId('item-2'));
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    expect(await screen.findByTestId('receipt-total')).toHaveTextContent(
      /^40 gp$/,
    );
    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^110 gp$/);
      expect(screen.getByTestId('stock-2')).toHaveTextContent(/^3$/);
    });
  });

  it('после покупки последней единицы товар исчезает из меню, выбор сбрасывается, а чек остается видимым', async () => {
    let boughtLastRope = false;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        const heroes = boughtLastRope
          ? INITIAL_HEROES.map((h) =>
              h.id === 1 ? { ...h, gold_pieces: 93 } : h,
            )
          : INITIAL_HEROES;
        return Promise.resolve(jsonResponse(heroes));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        const menu = boughtLastRope
          ? INITIAL_MENU.filter((m) => m.id !== 4)
          : INITIAL_MENU;
        return Promise.resolve(jsonResponse(menu));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        boughtLastRope = true;
        return Promise.resolve(
          jsonResponse(
            makeReceipt({
              order_id: 'cccc3333-0000-4000-8000-000000000003',
              adventurer_id: 1,
              item_id: 4,
              quantity: 1,
              unit_price_gp: 7,
              subtotal_gp: 7,
              discount_gp: 0,
              total_gp: 7,
              gold_pieces: 93,
              stock: 0,
            }),
            201,
          ),
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-4'));
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^7 gp$/);

    await user.click(screen.getByRole('button', { name: 'Купить' }));

    await waitFor(() => {
      expect(screen.queryByTestId('item-4')).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('preview-total')).not.toBeInTheDocument();
    expect(screen.getByTestId('balance')).toHaveTextContent(/^93 gp$/);
    expect(screen.getByTestId('receipt-total')).toHaveTextContent(/^7 gp$/);
    expect(screen.getByText('Канат')).toBeInTheDocument();
  });

  it('при ответе сервера 403 cannot_read_magic показывает alert «Только маг может купить свиток.» без изменения баланса и остатка', async () => {
    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(INITIAL_HEROES));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (req.method === 'POST' && req.pathname === '/api/v1/orders') {
        return Promise.resolve(
          jsonResponse(
            {
              code: 'cannot_read_magic',
              message: 'Только маг может купить свиток.',
            },
            403,
          ),
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    // Воин Борин не может выбрать свиток в UI (карточка задизейблена с жёлтым ! и тултипом)
    const scrollSlot = await screen.findByTestId('item-2');
    expect(scrollSlot).toBeDisabled();
    expect(screen.getByTestId('item-lock-badge-2')).toBeInTheDocument();

    // Если сервер всё же вернул 403 cannot_read_magic (например, при рассинхронизации класса), UI показывает понятный alert и не меняет баланс/остаток
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Герой' }),
      '2',
    );
    await user.click(screen.getByTestId('item-2'));
    await user.click(screen.getByRole('button', { name: 'Купить' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Только маг может купить свиток.',
    );
    expect(screen.getByTestId('balance')).toHaveTextContent(/^150 gp$/);
    expect(screen.getByTestId('stock-2')).toHaveTextContent(/^4$/);
  });
});
