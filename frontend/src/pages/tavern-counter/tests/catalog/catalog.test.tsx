import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Adventurer } from '@/entities/adventurer';
import type { MenuItem } from '@/entities/menu-item';
import { resetTavernCounterStore, TavernCounterPage } from '../..';
import {
  createDeferred,
  jsonResponse,
  parseFetchCall,
  renderWithQueryClient,
} from '../test-utils';

const DEMO_HEROES: Adventurer[] = [
  { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 100 },
  { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 150 },
  { id: 3, name: 'Лис', character_class: 'rogue', gold_pieces: 30 },
];

const DEMO_MENU: MenuItem[] = [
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

describe('App S1 — Выбрать героя и товар', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    resetTavernCounterStore();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('загружает героев и меню параллельно, блокирует свитки для воина/плута с жёлтым ! и тултипом и открывает их магу', async () => {
    const heroesDeferred = createDeferred<Response>();
    const menuDeferred = createDeferred<Response>();
    const calls: { pathname: string; method: string; cache?: RequestCache }[] =
      [];

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      calls.push({
        pathname: req.pathname,
        method: req.method,
        cache: req.cache,
      });
      if (req.pathname === '/api/v1/adventurers') {
        return heroesDeferred.promise;
      }
      if (req.pathname === '/api/v1/menu') {
        return menuDeferred.promise;
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(calls).toEqual(
      expect.arrayContaining([
        { pathname: '/api/v1/adventurers', method: 'GET', cache: 'no-store' },
        { pathname: '/api/v1/menu', method: 'GET', cache: 'no-store' },
      ]),
    );

    expect(screen.getByText('Загрузка списка героев…')).toBeInTheDocument();
    expect(screen.getByText('Загрузка меню…')).toBeInTheDocument();

    heroesDeferred.resolve(jsonResponse(DEMO_HEROES));
    menuDeferred.resolve(jsonResponse(DEMO_MENU));

    const heroSelect = await screen.findByRole('combobox', { name: 'Герой' });
    expect(heroSelect).toHaveValue('1');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^100 gp$/);

    expect(await screen.findByTestId('item-1')).toBeVisible();
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^10$/);
    expect(screen.getByTestId('stock-4')).toHaveTextContent(/^1$/);

    // Воин Борин: свиток задизейблен, есть жёлтый ! и тултип, а старой текстовой подсказки в форме нет
    const scrollButton = screen.getByTestId('item-2');
    expect(scrollButton).toBeDisabled();
    expect(scrollButton).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('item-lock-badge-2')).toBeInTheDocument();
    expect(screen.getByRole('tooltip')).toHaveTextContent(
      'Магический предмет: купить может только маг',
    );
    expect(
      screen.queryByText(/сервер вернёт проверку класса/i),
    ).not.toBeInTheDocument();

    // Пока товар не выбран — поле количества и кнопки −/+ заблокированы
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Уменьшить количество' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Увеличить количество' }),
    ).toBeDisabled();

    const user = userEvent.setup();
    await user.click(screen.getByTestId('item-1'));
    expect(screen.getByTestId('item-1')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Количество')).toBeEnabled();
    expect(screen.getByLabelText('Количество')).toHaveValue('1');
    expect(
      screen.getByRole('button', { name: 'Увеличить количество' }),
    ).toBeEnabled();
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^11 gp$/);

    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^30 gp$/);

    // Повторный клик по выбранному товару снимает выделение, сбрасывает количество и блокирует ввод
    await user.click(screen.getByTestId('item-1'));
    expect(screen.getByTestId('item-1')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByLabelText('Количество')).toHaveValue('1');
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Увеличить количество' }),
    ).toBeDisabled();
    expect(screen.queryByTestId('preview-total')).not.toBeInTheDocument();

    // Повторно выбираем товар для проверки невалидного ввода
    await user.click(screen.getByTestId('item-1'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^30 gp$/);

    // Невалидное количество блокирует отправку
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '1.5');
    expect(screen.getByRole('button', { name: 'Купить' })).toBeDisabled();

    // Плут Лис: свиток тоже заблокирован, а смена героя сбрасывает выбранный товар и количество в 1
    await user.selectOptions(heroSelect, '3');
    expect(screen.getByTestId('item-2')).toBeDisabled();
    expect(screen.getByTestId('item-lock-badge-2')).toBeInTheDocument();
    expect(screen.getByTestId('item-1')).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByLabelText('Количество')).toHaveValue('1');
    expect(screen.queryByTestId('preview-total')).not.toBeInTheDocument();

    // Маг Мира: свиток разблокирован, значок ! и тултип скрыты, товар можно выбрать
    await user.selectOptions(heroSelect, '2');
    expect(screen.getByTestId('item-2')).toBeEnabled();
    expect(screen.queryByTestId('item-lock-badge-2')).not.toBeInTheDocument();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('item-2'));
    expect(screen.getByTestId('item-2')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^40 gp$/);
    expect(screen.getByRole('button', { name: 'Купить' })).toBeEnabled();
  });

  it('при смене героя через мини-портрет сбрасывает товар и количество, а при фоновом обновлении сохраняет их', async () => {
    let heroesBalance = 150;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(
          jsonResponse(
            DEMO_HEROES.map((hero) =>
              hero.id === 2 ? { ...hero, gold_pieces: heroesBalance } : hero,
            ),
          ),
        );
      }
      if (req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(DEMO_MENU));
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('item-1');
    await user.click(screen.getByRole('button', { name: 'Выбрать: Мира' }));
    expect(screen.getByRole('combobox', { name: 'Герой' })).toHaveValue('2');

    await user.click(screen.getByTestId('item-2'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');
    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^108 gp$/);

    // Фоновое обновление списка героев (тот же герой Мира): товар и количество НЕ сбрасываются
    heroesBalance = 190;
    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));
    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^190 gp$/);
    });
    expect(screen.getByTestId('item-2')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Количество')).toHaveValue('3');

    // Смена героя через мини-портрет на Борина сбрасывает товар и количество в 1
    await user.click(screen.getByRole('button', { name: 'Выбрать: Борин' }));
    expect(screen.getByRole('combobox', { name: 'Герой' })).toHaveValue('1');
    expect(screen.getByTestId('item-2')).toBeDisabled();
    expect(screen.getByLabelText('Количество')).toHaveValue('1');
    expect(screen.queryByTestId('preview-total')).not.toBeInTheDocument();
  });

  it('показывает независимую ошибку GET и успешно повторяет загрузку по кнопке «Повторить загрузку»', async () => {
    let menuAttempts = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(DEMO_HEROES));
      }
      if (req.pathname === '/api/v1/menu') {
        menuAttempts += 1;
        if (menuAttempts === 1) {
          return Promise.resolve(jsonResponse({ code: 'internal_error' }, 500));
        }
        return Promise.resolve(jsonResponse(DEMO_MENU));
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);

    expect(await screen.findByRole('combobox', { name: 'Герой' })).toHaveValue(
      '1',
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Не удалось загрузить меню таверны/i);

    const retryButton = within(alert).getByRole('button', {
      name: 'Повторить загрузку',
    });
    const user = userEvent.setup();
    await user.click(retryButton);

    expect(await screen.findByTestId('item-1')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(menuAttempts).toBe(2);
  });

  it('показывает «Склад пуст», когда GET /api/v1/menu возвращает пустой массив', async () => {
    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(DEMO_HEROES));
      }
      if (req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse([]));
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);

    expect(await screen.findByText('Склад пуст')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Купить' })).toBeDisabled();
  });

  it('при отсутствии героев показывает пустое состояние и отключает обе операции', async () => {
    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse([]));
      }
      if (req.pathname === '/api/v1/menu') {
        return Promise.resolve(jsonResponse(DEMO_MENU));
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);

    expect(await screen.findByText('Нет доступных героев')).toBeInTheDocument();
    expect(screen.getByLabelText('Количество')).toBeDisabled();
    expect(screen.getByLabelText('Золото за лут')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Купить' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Сдать лут' })).toBeDisabled();
  });

  it('сохраняет выбранного героя при обновлении и сбрасывает выбор пропавшего из меню товара', async () => {
    let refreshCount = 0;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.pathname === '/api/v1/adventurers') {
        const heroes =
          refreshCount === 0
            ? DEMO_HEROES
            : [
                {
                  id: 1,
                  name: 'Борин',
                  character_class: 'fighter' as const,
                  gold_pieces: 70,
                },
                {
                  id: 2,
                  name: 'Мира',
                  character_class: 'wizard' as const,
                  gold_pieces: 175,
                },
                {
                  id: 3,
                  name: 'Лис',
                  character_class: 'rogue' as const,
                  gold_pieces: 30,
                },
              ];
        return Promise.resolve(jsonResponse(heroes));
      }
      if (req.pathname === '/api/v1/menu') {
        const menu =
          refreshCount === 0
            ? DEMO_MENU
            : DEMO_MENU.filter((item) => item.id !== 4);
        return Promise.resolve(jsonResponse(menu));
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    const heroSelect = await screen.findByRole('combobox', { name: 'Герой' });
    await user.selectOptions(heroSelect, '2');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^150 gp$/);

    await user.click(await screen.findByTestId('item-4'));
    expect(screen.getByTestId('item-4')).toHaveAttribute('aria-pressed', 'true');

    refreshCount = 1;
    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^175 gp$/);
    });
    expect(screen.getByRole('combobox', { name: 'Герой' })).toHaveValue('2');
    expect(screen.queryByTestId('item-4')).not.toBeInTheDocument();
    expect(screen.queryByTestId('preview-total')).not.toBeInTheDocument();
  });

  it('отменяет и игнорирует устаревший медленный GET через AbortSignal + React Query и не перетирает свежие данные', async () => {
    const heroesSlow = createDeferred<Response>();
    const menuSlow = createDeferred<Response>();
    const heroesFast = createDeferred<Response>();
    const menuFast = createDeferred<Response>();

    let heroesCall = 0;
    let menuCall = 0;
    let slowHeroesSignal: AbortSignal | null | undefined;
    let slowMenuSignal: AbortSignal | null | undefined;

    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.pathname === '/api/v1/adventurers') {
        heroesCall += 1;
        if (heroesCall === 1) {
          return Promise.resolve(jsonResponse(DEMO_HEROES));
        }
        if (heroesCall === 2) {
          slowHeroesSignal = req.signal;
          return heroesSlow.promise;
        }
        return heroesFast.promise;
      }
      if (req.pathname === '/api/v1/menu') {
        menuCall += 1;
        if (menuCall === 1) {
          return Promise.resolve(jsonResponse(DEMO_MENU));
        }
        if (menuCall === 2) {
          slowMenuSignal = req.signal;
          return menuSlow.promise;
        }
        return menuFast.promise;
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await screen.findByTestId('stock-1');

    // Запускаем медленное обновление #1, а затем перебиваем его обновлением #2
    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));
    await waitFor(() => {
      expect(heroesCall).toBe(2);
      expect(menuCall).toBe(2);
    });

    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));
    await waitFor(() => {
      expect(heroesCall).toBe(3);
      expect(menuCall).toBe(3);
    });

    expect(slowHeroesSignal?.aborted).toBe(true);
    expect(slowMenuSignal?.aborted).toBe(true);

    heroesFast.resolve(
      jsonResponse([
        { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 70 },
        { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 150 },
      ]),
    );
    menuFast.resolve(
      jsonResponse([
        {
          id: 1,
          name: 'Зелье лечения',
          category: 'potion',
          price_gp: 11,
          stock: 7,
        },
      ]),
    );

    await waitFor(() => {
      expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
      expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);
    });

    const heroSelect = screen.getByRole('combobox', { name: 'Герой' });
    await user.selectOptions(heroSelect, '2');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^150 gp$/);

    // Запоздалый ответ медленного запроса #1 не перетирает свежие данные
    heroesSlow.resolve(
      jsonResponse([
        { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 100 },
        { id: 2, name: 'Мира', character_class: 'wizard', gold_pieces: 999 },
      ]),
    );
    menuSlow.resolve(
      jsonResponse([
        {
          id: 1,
          name: 'Зелье лечения',
          category: 'potion',
          price_gp: 11,
          stock: 10,
        },
      ]),
    );

    await Promise.resolve();
    await Promise.resolve();

    expect(screen.getByRole('combobox', { name: 'Герой' })).toHaveValue('2');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^150 gp$/);
    expect(screen.getByTestId('stock-1')).toHaveTextContent(/^7$/);

    await user.selectOptions(heroSelect, '1');
    expect(screen.getByTestId('balance')).toHaveTextContent(/^70 gp$/);
  });

  it('поясняет округление при количестве от 3 шт. с нулевой экономией', async () => {
    fetchMock.mockImplementation((input, init) => {
      const req = parseFetchCall(input, init);
      if (req.pathname === '/api/v1/adventurers') {
        return Promise.resolve(jsonResponse(DEMO_HEROES));
      }
      if (req.pathname === '/api/v1/menu') {
        return Promise.resolve(
          jsonResponse([
            { id: 10, name: 'Кремень', category: 'gear', price_gp: 1, stock: 5 },
          ]),
        );
      }
      throw new Error(`Unexpected fetch URL: ${req.pathname}`);
    });

    renderWithQueryClient(<TavernCounterPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByTestId('item-10'));
    await user.clear(screen.getByLabelText('Количество'));
    await user.type(screen.getByLabelText('Количество'), '3');

    expect(screen.getByTestId('preview-total')).toHaveTextContent(/^3 gp$/);
    expect(
      screen.getByText(/экономия составила 0 gp/i),
    ).toBeInTheDocument();
  });
});
