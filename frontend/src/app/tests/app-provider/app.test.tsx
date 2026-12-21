import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Adventurer } from '@/entities/adventurer';
import type { MenuItem } from '@/entities/menu-item';
import { resetTavernCounterStore } from '@/pages/tavern-counter';
import { App } from '../..';

const HEROES_RUN_1: Adventurer[] = [
  { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 100 },
];

const HEROES_RUN_2: Adventurer[] = [
  { id: 1, name: 'Борин', character_class: 'fighter', gold_pieces: 250 },
];

const MENU: MenuItem[] = [
  { id: 1, name: 'Зелье лечения', category: 'potion', price_gp: 11, stock: 10 },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('App + QueryProvider + Axios fetch adapter', () => {
  beforeEach(() => {
    resetTavernCounterStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('работает с vi.spyOn(globalThis, "fetch"), дедуплицирует параллельный refetch на старте и изолирует кэш React Query между рендерами <App />', async () => {
    let resolveHeroes!: (res: Response) => void;
    let resolveMenu!: (res: Response) => void;
    let heroesCalls = 0;
    let menuCalls = 0;

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((input) => {
        const pathname =
          input instanceof Request
            ? new URL(input.url).pathname
            : new URL(String(input), 'http://localhost').pathname;

        if (pathname === '/api/v1/adventurers') {
          heroesCalls += 1;
          if (heroesCalls === 1) {
            return new Promise<Response>((resolve) => {
              resolveHeroes = resolve;
            });
          }
          return Promise.resolve(jsonResponse(HEROES_RUN_2));
        }

        if (pathname === '/api/v1/menu') {
          menuCalls += 1;
          if (menuCalls === 1) {
            return new Promise<Response>((resolve) => {
              resolveMenu = resolve;
            });
          }
          return Promise.resolve(jsonResponse(MENU));
        }

        throw new Error(`Unexpected request: ${pathname}`);
      });

    const firstRender = render(<App />);
    const user = userEvent.setup();

    await waitFor(() => {
      expect(heroesCalls).toBe(1);
      expect(menuCalls).toBe(1);
    });

    // Параллельный refetch пока первичная загрузка ещё в полёте дедуплицируется
    await user.click(screen.getByRole('button', { name: 'Обновить данные' }));
    expect(heroesCalls).toBe(1);
    expect(menuCalls).toBe(1);

    resolveHeroes(jsonResponse(HEROES_RUN_1));
    resolveMenu(jsonResponse(MENU));

    expect(await screen.findByTestId('balance')).toHaveTextContent(/^100 gp$/);
    firstRender.unmount();

    // Новый render(<App />) получает полностью изолированный QueryClient
    resetTavernCounterStore();
    render(<App />);

    expect(await screen.findByTestId('balance')).toHaveTextContent(/^250 gp$/);
    expect(heroesCalls).toBe(2);
    expect(menuCalls).toBe(2);
    expect(fetchSpy).toHaveBeenCalled();
  });
});
