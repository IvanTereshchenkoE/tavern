import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Adventurer, LootResult } from '@/entities/adventurer';
import type { MenuItem } from '@/entities/menu-item';
import { resetTavernCounterStore, TavernCounterPage } from '../..';
import {
  createDeferred,
  jsonResponse,
  parseFetchCall,
  renderWithQueryClient,
} from '../test-utils';

const INITIAL_HEROES: Adventurer[] = [
  { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 70 },
  { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 150 },
  { id: 3, name: 'Лис', character_class: 'rogue', gold_pieces: 30 },
];

const INITIAL_MENU: MenuItem[] = [
  { id: 1, name: 'Зелье лечения', category: 'potion', price_gp: 11, stock: 7 },
  {
    id: 2,
    name: 'Свиток Огненного шара',
    category: 'scroll',
    price_gp: 40,
    stock: 4,
  },
  { id: 3, name: 'Факел', category: 'gear', price_gp: 5, stock: 12 },
];

function makeLootResult(overrides: Partial<LootResult> = {}): LootResult {
  return {
    status: 'credited',
    adventurer_id: 1,
    gold_earned: 25,
    gold_pieces: 95,
    ...overrides,
  };
}

describe('App S3 — Принять лут', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    resetTavernCounterStore();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('принимает лут 25 gp, проверяет URL и тело, обновляет баланс через свежий GET (даже при историческом gold_pieces) и выдает новый ключ далее', async () => {
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    const postCalls: {
      url: string;
      method: string;
      body: Record<string, unknown>;
    }[] = [];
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
        return jsonResponse(INITIAL_MENU);
      }
      if (
        req.method === 'POST' &&
        req.pathname === '/api/v1/adventurers/1/loot'
      ) {
        const body = JSON.parse(await req.readBody()) as Record<
          string,
          unknown
        >;
        postCalls.push({ url: req.pathname, method: req.method, body });

        if (postCalls.length === 1) {
          heroesState = heroesState.map((h) =>
            h.id === 1 ? { ...h, gold_pieces: 95 } : h,
          );
          return jsonResponse(
            makeLootResult({ gold_earned: 25, gold_pieces: 80 }),
            200,
          );
        }

        heroesState = heroesState.map((h) =>
          h.id === 1 ? { ...h, gold_pieces: 105 } : h,
        );
        return jsonResponse(
          makeLootResult({ gold_earned: 10, gold_pieces: 105 }),
          200,
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);

    const lootInput = screen.getByLabelText('Золото за лут');
    await user.type(lootInput, '25');
    await user.click(screen.getByRole('button', { name: 'Сдать лут' }));

    const confirmation = await screen.findByTestId('loot-confirmation');
    expect(confirmation).toHaveTextContent('+25 gp');
    expect(confirmation).toHaveTextContent('Борин');

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^95 gp$/);
    });

    expect(postCalls).toHaveLength(1);
    expect(postCalls[0].url).toBe('/api/v1/adventurers/1/loot');
    expect(postCalls[0].method).toBe('POST');
    expect(Object.keys(postCalls[0].body).sort()).toEqual([
      'gold_earned',
      'idempotency_key',
    ]);
    expect(postCalls[0].body).toEqual({
      idempotency_key: expect.stringMatching(/\S+/),
      gold_earned: 25,
    });
    expect(getHeroesCount).toBe(2);
    expect(getMenuCount).toBe(1);

    await user.clear(lootInput);
    await user.type(lootInput, '10');
    await user.click(screen.getByRole('button', { name: 'Сдать лут' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^105 gp$/);
    });
    expect(screen.getByTestId('loot-confirmation')).toHaveTextContent('+10 gp');
    expect(postCalls).toHaveLength(2);
    expect(postCalls[1].body.idempotency_key).not.toBe(
      postCalls[0].body.idempotency_key,
    );
    expect(postCalls[1].body.gold_earned).toBe(10);
  });

  it('при потере ответа на сдаче лута показывает «Результат операции неизвестен», блокирует UI, повторяет тот же снимок и затем выдает новый ключ', async () => {
    let heroesState = INITIAL_HEROES.map((h) => ({ ...h }));
    const postAttempts: { url: string; method: string; body: string }[] = [];

    fetchMock.mockImplementation(async (input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return jsonResponse(heroesState);
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return jsonResponse(INITIAL_MENU);
      }
      if (
        req.method === 'POST' &&
        req.pathname === '/api/v1/adventurers/2/loot'
      ) {
        postAttempts.push({
          url: req.pathname,
          method: req.method,
          body: await req.readBody(),
        });

        if (postAttempts.length === 1) {
          heroesState = heroesState.map((h) =>
            h.id === 2 ? { ...h, gold_pieces: 159 } : h,
          );
          throw new TypeError('Failed to fetch');
        }
        if (postAttempts.length === 2) {
          return jsonResponse(
            makeLootResult({
              adventurer_id: 2,
              gold_earned: 9,
              gold_pieces: 159,
            }),
            200,
          );
        }

        heroesState = heroesState.map((h) =>
          h.id === 2 ? { ...h, gold_pieces: 168 } : h,
        );
        return jsonResponse(
          makeLootResult({
            adventurer_id: 2,
            gold_earned: 9,
            gold_pieces: 168,
          }),
          200,
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    const heroSelect = await screen.findByRole('combobox', { name: 'Герой' });
    await user.selectOptions(heroSelect, '2');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^150 gp$/);

    const lootInput = screen.getByLabelText('Золото за лут');
    await user.type(lootInput, '9');
    await user.click(screen.getByRole('button', { name: 'Сдать лут' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Результат операции неизвестен');
    expect(
      screen.getByRole('button', { name: 'Повторить запрос' }),
    ).toBeVisible();

    expect(heroSelect).toBeDisabled();
    expect(lootInput).toBeDisabled();
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    expect(screen.getByTestId('item-1')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Купить' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Сдать лут' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Повторить запрос' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^159 gp$/);
    });
    expect(screen.getByTestId('loot-confirmation')).toHaveTextContent('+9 gp');
    expect(screen.getByTestId('loot-confirmation')).toHaveTextContent('Мира');
    expect(postAttempts).toHaveLength(2);
    expect(postAttempts[1]).toEqual(postAttempts[0]);
    expect(heroSelect).toBeEnabled();
    expect(lootInput).toBeEnabled();

    await user.clear(lootInput);
    await user.type(lootInput, '9');
    await user.click(screen.getByRole('button', { name: 'Сдать лут' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^168 gp$/);
    });
    expect(postAttempts).toHaveLength(3);
    const firstData = JSON.parse(postAttempts[0].body) as {
      idempotency_key: string;
      gold_earned: number;
    };
    const thirdData = JSON.parse(postAttempts[2].body) as {
      idempotency_key: string;
      gold_earned: number;
    };
    expect(thirdData.idempotency_key).not.toBe(firstData.idempotency_key);
    expect(thirdData.gold_earned).toBe(9);
  });

  it('при сбое GET /adventurers после HTTP 200 на луте сохраняет подтверждение, скрывает «Повторить запрос» и «Обновить данные» шлет только GET', async () => {
    let postCount = 0;
    let getHeroesCount = 0;
    let getMenuCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        getHeroesCount += 1;
        if (getHeroesCount === 2) {
          return Promise.resolve(jsonResponse({ code: 'internal_error' }, 500));
        }
        const heroes =
          getHeroesCount === 1
            ? INITIAL_HEROES
            : INITIAL_HEROES.map((h) =>
                h.id === 1 ? { ...h, gold_pieces: 95 } : h,
              );
        return Promise.resolve(jsonResponse(heroes));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        getMenuCount += 1;
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (
        req.method === 'POST' &&
        req.pathname === '/api/v1/adventurers/1/loot'
      ) {
        postCount += 1;
        return Promise.resolve(jsonResponse(makeLootResult(), 200));
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    await user.type(screen.getByLabelText('Золото за лут'), '25');
    await user.click(screen.getByRole('button', { name: 'Сдать лут' }));

    const confirmation = await screen.findByTestId('loot-confirmation');
    expect(confirmation).toHaveTextContent('+25 gp');
    expect(confirmation).toHaveTextContent('Борин');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Операция подтверждена/i);
    expect(alert).toHaveTextContent(/повторять сдачу лута не нужно/i);
    expect(
      screen.queryByRole('button', { name: 'Повторить запрос' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeDisabled();
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    expect(screen.getByLabelText('Золото за лут')).toBeDisabled();
    expect(postCount).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^95 gp$/);
    });
    expect(screen.getByTestId('loot-confirmation')).toHaveTextContent('+25 gp');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeEnabled();
    expect(postCount).toBe(1);
    expect(getHeroesCount).toBe(3);
    expect(getMenuCount).toBe(1);
  });

  it('при 400 balance_overflow показывает alert «Сумма превысит допустимый баланс.» и завершает попытку', async () => {
    let postCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(INITIAL_HEROES));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (
        req.method === 'POST' &&
        req.pathname === '/api/v1/adventurers/1/loot'
      ) {
        postCount += 1;
        return Promise.resolve(
          jsonResponse(
            {
              code: 'balance_overflow',
              message: 'Сумма превысит допустимый баланс.',
            },
            400,
          ),
        );
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    const lootInput = screen.getByLabelText('Золото за лут');
    await user.type(lootInput, '2147483647');
    await user.click(screen.getByRole('button', { name: 'Сдать лут' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Сумма превысит допустимый баланс.');
    expect(
      screen.queryByRole('button', { name: 'Повторить запрос' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeEnabled();
    expect(lootInput).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Сдать лут' })).toBeEnabled();
    expect(postCount).toBe(1);
  });

  it('сохраняет сообщение сервера при не-JSON 4xx (fallback-код http_4xx)', async () => {
    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(INITIAL_HEROES));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (
        req.method === 'POST' &&
        req.pathname === '/api/v1/adventurers/1/loot'
      ) {
        return Promise.resolve(new Response('Bad Request', { status: 400 }));
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    await user.type(screen.getByLabelText('Золото за лут'), '15');
    await user.click(screen.getByRole('button', { name: 'Сдать лут' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Запрос отклонен сервером (HTTP 400).');
  });

  it('валидация «Золото за лут»: пустое, 0, -5, 1.5 и 2147483648 не позволяют отправить POST', async () => {
    let postCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.method === 'GET' && req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(INITIAL_HEROES));
      }
      if (req.method === 'GET' && req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(INITIAL_MENU));
      }
      if (req.method === 'POST') {
        postCount += 1;
        return Promise.resolve(jsonResponse(makeLootResult(), 200));
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    const lootInput = screen.getByLabelText('Золото за лут');
    const submitButton = screen.getByRole('button', { name: 'Сдать лут' });
    const form = submitButton.closest('form');
    expect(form).not.toBeNull();

    const invalidValues = ['', '0', '-5', '1.5', '2147483648'];
    for (const invalidValue of invalidValues) {
      await user.clear(lootInput);
      if (invalidValue.length > 0) {
        await user.type(lootInput, invalidValue);
      }
      expect(submitButton).toBeDisabled();
      fireEvent.submit(form!);
      expect(postCount).toBe(0);
    }
  });

  it('блокирует двойную отправку на отложенном ответе для «Сдать лут» (ровно один POST)', async () => {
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
      if (
        req.method === 'POST' &&
        req.pathname === '/api/v1/adventurers/1/loot'
      ) {
        postCount += 1;
        return postDeferred.promise;
      }
      throw new Error(`Unexpected request: ${req.method} ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    const lootInput = screen.getByLabelText('Золото за лут');
    await user.type(lootInput, '25');
    const lootButton = screen.getByRole('button', { name: 'Сдать лут' });
    const form = lootButton.closest('form');
    expect(form).not.toBeNull();

    fireEvent.click(lootButton);
    fireEvent.click(lootButton);
    fireEvent.submit(form!);

    await waitFor(() => {
      expect(postCount).toBe(1);
    });
    expect(lootButton).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Герой' })).toBeDisabled();
    expect(screen.getByTestId('item-1')).toBeDisabled();
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Купить' })).toBeDisabled();

    postDeferred.resolve(jsonResponse(makeLootResult(), 200));

    expect(await screen.findByTestId('loot-confirmation')).toHaveTextContent(
      '+25 gp',
    );
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Герой' })).toBeEnabled();
    });
    expect(postCount).toBe(1);
  });
});
