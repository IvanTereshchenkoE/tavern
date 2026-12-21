// Выполнять только на изолированной БД с демоданными. Тесты меняют баланс и остатки.
import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page, type Response } from 'playwright/test';

const baseURL = process.env.TAVERN_TEST_URL;
if (!baseURL) throw new Error('Задайте TAVERN_TEST_URL для отдельного тестового стенда.');
test.use({ baseURL });
test.describe.configure({ mode: 'default', retries: 0 });

const api = '/api/v1';
const orders = api + '/orders';
const loot = (hero: number) => api + '/adventurers/' + hero + '/loot';
const order = (hero: number, item: number, quantity: number, key: string = randomUUID()) => ({
  idempotency_key: key, adventurer_id: hero, item_id: item, quantity,
});
type Hero = { id: number; gold_pieces: number };
type Item = { id: number; stock: number };

async function state(request: APIRequestContext) {
  const [heroesResult, menuResult] = await Promise.all([
    request.get(api + '/adventurers'), request.get(api + '/menu'),
  ]);
  expect(heroesResult.status()).toBe(200);
  expect(menuResult.status()).toBe(200);
  const heroes: Hero[] = await heroesResult.json();
  const menu: Item[] = await menuResult.json();
  return {
    heroes, menu,
    gold(id: number) {
      const hero = heroes.find(h => h.id === id);
      if (!hero) throw new Error('Нет героя с id ' + id);
      return hero.gold_pieces;
    },
    stock(id: number) { return menu.find(item => item.id === id)?.stock ?? 0; },
  };
}

async function post(request: APIRequestContext, path: string, data: object) {
  const response = await request.post(path, { data });
  return { status: response.status(), body: await response.json() };
}

async function openCounter(page: Page, id: number) {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Герой', exact: true }).selectOption(String(id));
  await expect(page.getByTestId('item-1')).toBeVisible();
}

async function choose(page: Page, item: number, quantity: number) {
  await page.getByTestId('item-' + item).click();
  await page.getByLabel('Количество', { exact: true }).fill(String(quantity));
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const gp = (value: number) => new RegExp('^\\s*' + value + '\\s*gp\\s*$', 'i');
const isPost = (path: string) => (response: Response) =>
  response.request().method() === 'POST' && new URL(response.url()).pathname === path;

async function submit(page: Page, title: string, path: string) {
  const pending = page.waitForResponse(isPost(path));
  await button(page, title).click();
  return await pending;
}

test('Борин покупает три зелья со скидкой без перезагрузки', async ({ page, request }) => {
  await openCounter(page, 1);
  await expect(page.getByTestId('balance')).toHaveText(gp(100));
  await expect(page.getByTestId('stock-1')).toHaveText('10');
  await choose(page, 1, 3);
  await expect(page.getByTestId('preview-total')).toHaveText(gp(30));
  const navigations: string[] = [];
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame()) navigations.push(frame.url());
  });

  const response = await submit(page, 'Купить', orders);
  expect(response.status()).toBe(201);
  expect(response.request().postDataJSON()).toEqual({
    idempotency_key: expect.any(String), adventurer_id: 1, item_id: 1, quantity: 3,
  });
  expect(await response.json()).toMatchObject({
    order_id: expect.any(String), status: 'paid', subtotal_gp: 33,
    discount_gp: 3, total_gp: 30, gold_pieces: 70, stock: 7,
  });
  await expect(page.getByTestId('receipt-total')).toHaveText(gp(30));
  await expect(page.getByTestId('balance')).toHaveText(gp(70));
  await expect(page.getByTestId('stock-1')).toHaveText('7');
  expect(navigations).toEqual([]);
  const after = await state(request);
  expect([after.gold(1), after.stock(1)]).toEqual([70, 7]);
});

test('Воин получает отказ при покупке свитка, деньги и товар сохранены', async ({ page, request }) => {
  const before = await state(request);
  await openCounter(page, 1);
  await choose(page, 2, 1);
  const response = await submit(page, 'Купить', orders);
  expect(response.status()).toBe(403);
  expect(await response.json()).toMatchObject({ code: 'cannot_read_magic' });
  await expect(page.getByRole('alert').filter({ hasText: 'Только маг может купить свиток' })).toBeVisible();
  await expect(page.getByTestId('balance')).toHaveText(gp(before.gold(1)));
  await expect(page.getByTestId('stock-2')).toHaveText(String(before.stock(2)));
  const after = await state(request);
  expect(after.heroes).toEqual(before.heroes);
  expect(after.menu).toEqual(before.menu);
});

for (const kind of ['Покупка', 'Лут'] as const) {
  test(kind + '. Сервер принял запрос, первый ответ потерян', async ({ page, request }) => {
    const buying = kind === 'Покупка';
    const path = buying ? orders : loot(2);
    const action = buying ? 'Купить' : 'Сдать лут';
    const status = buying ? 201 : 200;
    const before = await state(request);
    const delta = buying ? -5 : 9;
    const fill = async () => {
      if (buying) await choose(page, 3, 1);
      else await page.getByLabel('Золото за лут', { exact: true }).fill('9');
    };
    await openCounter(page, 2);
    await expect(page.getByTestId('balance')).toHaveText(gp(before.gold(2)));
    await fill();

    // Оборвать доставку ответа только после завершения реального POST на сервере.
    const attempts: { url: string; method: string; body: string | null }[] = [];
    let saved: unknown;
    let originalStatus = 0;
    await page.route('**' + path, async route => {
      const req = route.request();
      attempts.push({ url: req.url(), method: req.method(), body: req.postData() });
      if (attempts.length > 1) return route.continue();
      const original = await route.fetch();
      originalStatus = original.status();
      saved = await original.json();
      await route.abort('failed');
    });
    await button(page, action).click();
    await expect(button(page, 'Повторить запрос')).toBeVisible();
    expect(originalStatus).toBe(status);
    expect(attempts).toHaveLength(1);
    const firstData = JSON.parse(attempts[0].body ?? '{}');
    expect(firstData.idempotency_key).toEqual(expect.stringMatching(/\S+/));
    const committed = await state(request);
    expect(committed.gold(2)).toBe(before.gold(2) + delta);
    expect(committed.stock(3)).toBe(before.stock(3) - Number(buying));

    const replay = await submit(page, 'Повторить запрос', path);
    expect(attempts).toHaveLength(2);
    expect(attempts[1]).toEqual(attempts[0]);
    expect(replay.status()).toBe(status);
    expect(await replay.json()).toEqual(saved);
    await expect(page.getByTestId('balance')).toHaveText(gp(committed.gold(2)));
    if (buying) await expect(page.getByTestId('stock-3')).toHaveText(String(committed.stock(3)));
    const after = await state(request);
    expect(after.heroes).toEqual(committed.heroes);
    expect(after.menu).toEqual(committed.menu);

    // Явно подтвержденное новое действие с теми же данными получает другой ключ.
    await fill();
    const next = await submit(page, action, path);
    expect(next.status()).toBe(status);
    const nextData = next.request().postDataJSON();
    expect(nextData.idempotency_key).toEqual(expect.stringMatching(/\S+/));
    expect(nextData.idempotency_key).not.toBe(firstData.idempotency_key);
    expect(nextData).toEqual({ ...firstData, idempotency_key: nextData.idempotency_key });
    await expect(page.getByTestId('balance')).toHaveText(gp(before.gold(2) + 2 * delta));
    expect(attempts).toHaveLength(3);
  });
}

test('Меню обновляется после 409 при изменении остатка другой кассой', async ({ page, request }) => {
  const before = await state(request);
  const available = before.stock(3);
  expect(available).toBeGreaterThan(1);
  await openCounter(page, 2);
  await expect(page.getByTestId('stock-3')).toHaveText(String(available));
  await choose(page, 3, available);
  const other = await post(request, orders, order(1, 3, 1));
  expect(other.status).toBe(201);
  const response = await submit(page, 'Купить', orders);
  expect(response.status()).toBe(409);
  expect(await response.json()).toMatchObject({ code: 'out_of_stock' });
  await expect(page.getByRole('alert').filter({ hasText: 'На складе недостаточно товара' })).toBeVisible();
  await expect(page.getByTestId('stock-3')).toHaveText(String(available - 1));
  const after = await state(request);
  expect(after.gold(2)).toBe(before.gold(2));
  expect(after.stock(3)).toBe(available - 1);
});

test.describe('REST API', () => {
  test('Последний канат уходит ровно одному герою', async ({ request }) => {
    const before = await state(request);
    expect(before.stock(4)).toBe(1);
    const commands = [order(1, 4, 1), order(2, 4, 1)];
    const replies = await Promise.all(commands.map(cmd => post(request, orders, cmd)));
    expect(replies.map(r => r.status).sort()).toEqual([201, 409]);
    const winner = replies.findIndex(r => r.status === 201);
    expect(replies[1 - winner].body.code).toBe('out_of_stock');
    expect(replies[winner].body).toMatchObject({ total_gp: 7, stock: 0, status: 'paid' });
    const after = await state(request);
    expect(after.menu.some(item => item.id === 4)).toBe(false);
    for (const [i, cmd] of commands.entries()) {
      expect(after.gold(cmd.adventurer_id)).toBe(before.gold(cmd.adventurer_id) - (i === winner ? 7 : 0));
    }
    expect(await post(request, orders, commands[winner])).toEqual(replies[winner]);
  });

  test('Один кошелек не позволяет потратить 45 gp при балансе 30 gp', async ({ request }) => {
    const before = await state(request);
    expect(before.gold(3)).toBe(30);
    expect(before.stock(1)).toBeGreaterThanOrEqual(2);
    expect(before.stock(3)).toBeGreaterThanOrEqual(5);
    const [potions, torches] = await Promise.all([
      post(request, orders, order(3, 1, 2)), post(request, orders, order(3, 3, 5)),
    ]);
    expect([potions.status, torches.status].sort()).toEqual([201, 400]);
    const wonPotions = potions.status === 201;
    expect((wonPotions ? torches : potions).body.code).toBe('not_enough_gold');
    const after = await state(request);
    expect(after.gold(3)).toBe(wonPotions ? 8 : 7);
    expect(after.stock(1)).toBe(before.stock(1) - (wonPotions ? 2 : 0));
    expect(after.stock(3)).toBe(before.stock(3) - (wonPotions ? 0 : 5));
  });

  test('Параллельный дубль покупки и попытка подменить параметры', async ({ request }) => {
    const before = await state(request);
    const cmd = order(1, 1, 1);
    const [a, b] = await Promise.all([post(request, orders, cmd), post(request, orders, cmd)]);
    expect(a.status).toBe(201);
    expect(a.body.order_id).toEqual(expect.any(String));
    expect(b).toEqual(a);
    for (const change of [{ quantity: 2 }, { item_id: 3 }, { adventurer_id: 2 }]) {
      expect(await post(request, orders, { ...cmd, ...change })).toMatchObject({
        status: 409, body: { code: 'idempotency_conflict' },
      });
    }
    const reordered = { quantity: 1, item_id: 1, adventurer_id: 1, idempotency_key: cmd.idempotency_key };
    expect(await post(request, orders, reordered)).toEqual(a);
    const after = await state(request);
    expect(after.gold(1)).toBe(before.gold(1) - 11);
    expect(after.gold(2)).toBe(before.gold(2));
    expect(after.stock(1)).toBe(before.stock(1) - 1);
    expect(after.stock(3)).toBe(before.stock(3));
  });

  test('Лут начисляется один раз, старый ответ не меняется после нового начисления', async ({ request }) => {
    const before = await state(request);
    const cmd = { idempotency_key: randomUUID(), gold_earned: 13 };
    const [a, b] = await Promise.all([post(request, loot(2), cmd), post(request, loot(2), cmd)]);
    expect(a).toMatchObject({ status: 200, body: { status: 'credited', gold_pieces: before.gold(2) + 13 } });
    expect(b).toEqual(a);
    const more = await post(request, loot(2), { idempotency_key: randomUUID(), gold_earned: 4 });
    expect(more.status).toBe(200);
    for (const result of [
      await post(request, loot(1), cmd),
      await post(request, loot(2), { ...cmd, gold_earned: 14 }),
      await post(request, orders, order(2, 1, 1, cmd.idempotency_key)),
    ]) {
      expect(result).toMatchObject({ status: 409, body: { code: 'idempotency_conflict' } });
    }
    expect(await post(request, loot(2), cmd)).toEqual(a);
    const after = await state(request);
    expect(after.gold(2)).toBe(before.gold(2) + 17);
    expect(after.gold(1)).toBe(before.gold(1));
    expect(after.menu).toEqual(before.menu);
  });

  test('Пустой склад важнее класса, класс важнее баланса', async ({ request }) => {
    const before = await state(request);
    expect(before.gold(3)).toBeLessThan(40);
    expect(before.stock(2)).toBeGreaterThan(0);
    expect(await post(request, orders, order(3, 2, before.stock(2) + 1))).toMatchObject({
      status: 409, body: { code: 'out_of_stock' },
    });
    expect(await post(request, orders, order(3, 2, 1))).toMatchObject({
      status: 403, body: { code: 'cannot_read_magic' },
    });
    expect(await post(request, orders, order(1, 5, 1))).toMatchObject({
      status: 409, body: { code: 'out_of_stock' },
    });
    const after = await state(request);
    expect(after.heroes).toEqual(before.heroes);
    expect(after.menu).toEqual(before.menu);
  });
});
