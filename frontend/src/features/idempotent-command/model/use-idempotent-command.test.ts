import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isLootResult, lootPath } from '@/entities/adventurer';
import {
  executePostSnapshot,
  getApiErrorMessage,
  type RequestSnapshot,
} from '@/shared/api';
import { useIdempotentCommand } from './use-idempotent-command';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function readFetchCall(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<{
  pathname: string;
  method: string;
  contentType: string | null;
  cache: RequestCache | undefined;
  signal: AbortSignal | null | undefined;
  body: string;
}> {
  if (input instanceof Request) {
    return {
      pathname: new URL(input.url).pathname,
      method: input.method.toUpperCase(),
      contentType: input.headers.get('content-type'),
      cache: init?.cache ?? input.cache,
      signal: input.signal,
      body: await input.clone().text(),
    };
  }
  const headers = new Headers(init?.headers);
  return {
    pathname: new URL(String(input), 'http://localhost').pathname,
    method: (init?.method ?? 'GET').toUpperCase(),
    contentType: headers.get('content-type'),
    cache: init?.cache,
    signal: init?.signal,
    body: init?.body != null ? String(init.body) : '',
  };
}

describe('executePostSnapshot', () => {
  const fetchMock = vi.fn<typeof fetch>();

  const sampleSnapshot: RequestSnapshot = Object.freeze({
    kind: 'order',
    method: 'POST',
    path: '/api/v1/orders',
    bodyJson: JSON.stringify({
      idempotency_key: 'key-1',
      adventurer_id: 1,
      item_id: 1,
      quantity: 3,
    }),
    idempotencyKey: 'key-1',
  });

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('классифицирует HTTP 201 с JSON-объектом как success', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ order_id: 'ord-1', total_gp: 30 }, 201),
    );

    const outcome = await executePostSnapshot(sampleSnapshot);

    expect(outcome).toEqual({
      outcome: 'success',
      status: 201,
      data: { order_id: 'ord-1', total_gp: 30 },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = await readFetchCall(
      fetchMock.mock.calls[0][0],
      fetchMock.mock.calls[0][1],
    );
    expect(call.pathname).toBe('/api/v1/orders');
    expect(call.method).toBe('POST');
    expect(call.contentType).toContain('application/json');
    expect(call.body).toBe(sampleSnapshot.bodyJson);
    expect(call.cache).toBe('no-store');
    expect(call.signal).toBeInstanceOf(AbortSignal);
  });

  it('классифицирует HTTP 2xx с непарсируемым или необъектным телом как uncertain', async () => {
    fetchMock.mockResolvedValueOnce(new Response('not-json', { status: 201 }));
    const brokenJson = await executePostSnapshot(sampleSnapshot);
    expect(brokenJson.outcome).toBe('uncertain');

    fetchMock.mockResolvedValueOnce(jsonResponse([1, 2, 3], 200));
    const arrayBody = await executePostSnapshot(sampleSnapshot);
    expect(arrayBody.outcome).toBe('uncertain');
  });

  it('классифицирует HTTP 4xx с телом ошибки как business_error', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          code: 'cannot_read_magic',
          message: 'Только маг может купить свиток.',
        },
        403,
      ),
    );

    const outcome = await executePostSnapshot(sampleSnapshot);

    expect(outcome).toEqual({
      outcome: 'business_error',
      status: 403,
      error: {
        code: 'cannot_read_magic',
        message: 'Только маг может купить свиток.',
      },
    });
  });

  it('классифицирует HTTP 4xx с нечитаемым телом как business_error с fallback http_4xx и сохраняет сообщение', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('Bad Request', { status: 400 }),
    );

    const outcome = await executePostSnapshot(sampleSnapshot);

    expect(outcome).toEqual({
      outcome: 'business_error',
      status: 400,
      error: {
        code: 'http_4xx',
        message: 'Запрос отклонен сервером (HTTP 400).',
      },
    });
    if (outcome.outcome === 'business_error') {
      expect(getApiErrorMessage(outcome.error.code, outcome.error.message)).toBe(
        'Запрос отклонен сервером (HTTP 400).',
      );
    }
  });

  it('lootPath и isLootResult корректно валидируют путь и ответ зачисления лута', () => {
    expect(lootPath(2)).toBe('/api/v1/adventurers/2/loot');
    expect(
      isLootResult({
        status: 'credited',
        adventurer_id: 1,
        gold_earned: 25,
        gold_pieces: 95,
      }),
    ).toBe(true);
    expect(
      isLootResult({
        status: 'paid',
        adventurer_id: 1,
        gold_earned: 25,
        gold_pieces: 95,
      }),
    ).toBe(false);
    expect(
      isLootResult({
        status: 'credited',
        adventurer_id: 1,
        gold_earned: 25.5,
        gold_pieces: 95,
      }),
    ).toBe(false);
    expect(
      isLootResult({
        status: 'credited',
        adventurer_id: 1,
        gold_earned: 25,
        gold_pieces: Number.POSITIVE_INFINITY,
      }),
    ).toBe(false);
    expect(isLootResult(null)).toBe(false);
  });

  it('классифицирует HTTP 5xx, сетевой обрыв и таймаут как uncertain', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 'internal_error' }, 500),
    );
    expect((await executePostSnapshot(sampleSnapshot)).outcome).toBe(
      'uncertain',
    );

    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect((await executePostSnapshot(sampleSnapshot)).outcome).toBe(
      'uncertain',
    );

    vi.useFakeTimers();
    fetchMock.mockImplementationOnce((input, init) => {
      const signal = input instanceof Request ? input.signal : init?.signal;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });

    const timeoutPromise = executePostSnapshot(sampleSnapshot, 500);
    await vi.advanceTimersByTimeAsync(500);
    const timeoutOutcome = await timeoutPromise;
    expect(timeoutOutcome.outcome).toBe('uncertain');
  });
});

describe('useIdempotentCommand', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('синхронно блокирует двойную отправку до первого await через inFlightRef', async () => {
    const postDeferred = createDeferred<Response>();
    fetchMock.mockReturnValue(postDeferred.promise);

    let keySeq = 0;
    const generateKey = vi.fn(() => `uuid-${++keySeq}`);
    const onSuccess = vi.fn();
    const onBusinessError = vi.fn();
    const refreshAfterSuccess = vi.fn(async () => true);
    const refreshAfterCancel = vi.fn(async () => undefined);

    const { result } = renderHook(() =>
      useIdempotentCommand({
        generateIdempotencyKey: generateKey,
        onSuccess,
        onBusinessError,
        refreshAfterSuccess,
        refreshAfterCancel,
      }),
    );

    await act(async () => {
      const p1 = result.current.submitNew({
        kind: 'order',
        path: '/api/v1/orders',
        payload: { adventurer_id: 1, item_id: 1, quantity: 3 },
      });
      const p2 = result.current.submitNew({
        kind: 'order',
        path: '/api/v1/orders',
        payload: { adventurer_id: 1, item_id: 1, quantity: 3 },
      });
      await Promise.resolve();
      expect(generateKey).toHaveBeenCalledTimes(1);

      postDeferred.resolve(
        jsonResponse({ order_id: 'ord-1', total_gp: 30 }, 201),
      );
      await Promise.all([p1, p2]);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('idle');
    expect(result.current.pendingSnapshot).toBeNull();
  });

  it('сохраняет неизменяемый снимок при uncertain, повторяет его же и выдает новый ключ после успеха', async () => {
    let keySeq = 0;
    const generateKey = vi.fn(() => `uuid-${++keySeq}`);
    const onSuccess = vi.fn();
    const onBusinessError = vi.fn();
    const onUncertain = vi.fn();
    const refreshAfterSuccess = vi.fn(async () => true);
    const refreshAfterCancel = vi.fn(async () => undefined);

    const capturedCalls: { pathname: string; body: string }[] = [];
    let attempt = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const call = await readFetchCall(input, init);
      capturedCalls.push({ pathname: call.pathname, body: call.body });
      attempt += 1;
      if (attempt === 1) {
        throw new TypeError('network down');
      }
      if (attempt === 2) {
        return jsonResponse({ order_id: 'ord-1', total_gp: 5 }, 201);
      }
      return jsonResponse({ order_id: 'ord-2', total_gp: 5 }, 201);
    });

    const { result } = renderHook(() =>
      useIdempotentCommand({
        generateIdempotencyKey: generateKey,
        onSuccess,
        onBusinessError,
        onUncertain,
        refreshAfterSuccess,
        refreshAfterCancel,
      }),
    );

    await act(async () => {
      await result.current.submitNew({
        kind: 'order',
        path: '/api/v1/orders',
        payload: { adventurer_id: 2, item_id: 3, quantity: 1 },
        meta: { itemName: 'Факел' },
      });
    });

    expect(result.current.status).toBe('unknown_outcome');
    expect(result.current.isBusy).toBe(true);
    expect(result.current.pendingSnapshot?.idempotencyKey).toBe('uuid-1');
    expect(onUncertain).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.submitNew({
        kind: 'order',
        path: '/api/v1/orders',
        payload: { adventurer_id: 1, item_id: 1, quantity: 9 },
      });
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.retryPending();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(capturedCalls[1]).toEqual(capturedCalls[0]);
    expect(generateKey).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe('idle');
    expect(result.current.pendingSnapshot).toBeNull();

    await act(async () => {
      await result.current.submitNew({
        kind: 'order',
        path: '/api/v1/orders',
        payload: { adventurer_id: 2, item_id: 3, quantity: 1 },
      });
    });

    expect(generateKey).toHaveBeenCalledTimes(2);
    const thirdBody = JSON.parse(capturedCalls[2].body) as {
      idempotency_key: string;
    };
    expect(thirdBody.idempotency_key).toBe('uuid-2');
    expect(result.current.status).toBe('idle');
  });

  it('при сбое GET после 201 переходит в confirmed_refresh_failed и retryRefresh повторяет только GET', async () => {
    const onSuccess = vi.fn();
    const onBusinessError = vi.fn();
    let refreshAttempts = 0;
    const refreshAfterSuccess = vi.fn(async () => {
      refreshAttempts += 1;
      return refreshAttempts >= 2;
    });
    const refreshAfterCancel = vi.fn(async () => undefined);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ order_id: 'ord-1', total_gp: 30 }, 201),
    );

    const { result } = renderHook(() =>
      useIdempotentCommand({
        generateIdempotencyKey: () => 'uuid-fixed',
        onSuccess,
        onBusinessError,
        refreshAfterSuccess,
        refreshAfterCancel,
      }),
    );

    await act(async () => {
      await result.current.submitNew({
        kind: 'order',
        path: '/api/v1/orders',
        payload: { adventurer_id: 1, item_id: 1, quantity: 3 },
      });
    });

    expect(result.current.status).toBe('confirmed_refresh_failed');
    expect(result.current.pendingSnapshot).toBeNull();
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.retryPending();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.retryRefresh();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(refreshAfterSuccess).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('idle');
  });

  it('cancelPending очищает снимок, сбрасывает в idle и вызывает refreshAfterCancel', async () => {
    const onSuccess = vi.fn();
    const onBusinessError = vi.fn();
    const refreshAfterSuccess = vi.fn(async () => true);
    const refreshAfterCancel = vi.fn(async () => undefined);

    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 'boom' }, 503));

    const { result } = renderHook(() =>
      useIdempotentCommand({
        generateIdempotencyKey: () => 'uuid-cancel',
        onSuccess,
        onBusinessError,
        refreshAfterSuccess,
        refreshAfterCancel,
      }),
    );

    await act(async () => {
      await result.current.submitNew({
        kind: 'order',
        path: '/api/v1/orders',
        payload: { adventurer_id: 1, item_id: 1, quantity: 1 },
      });
    });

    expect(result.current.status).toBe('unknown_outcome');

    act(() => {
      result.current.cancelPending();
    });

    expect(result.current.status).toBe('idle');
    expect(result.current.pendingSnapshot).toBeNull();
    expect(refreshAfterCancel).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
