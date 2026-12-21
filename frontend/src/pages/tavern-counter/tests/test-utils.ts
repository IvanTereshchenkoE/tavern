import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import { createElement, type ReactElement } from 'react';
import { createTavernQueryClient } from '@/shared/api';

export interface ParsedFetchCall {
  pathname: string;
  method: string;
  cache: RequestCache | undefined;
  signal: AbortSignal | null | undefined;
  readBody: () => Promise<string>;
}

export function parseFetchCall(
  input: RequestInfo | URL,
  init?: RequestInit,
): ParsedFetchCall {
  if (input instanceof Request) {
    return {
      pathname: new URL(input.url).pathname,
      method: input.method.toUpperCase(),
      cache: init?.cache ?? input.cache,
      signal: input.signal,
      readBody: () => input.clone().text(),
    };
  }

  return {
    pathname: new URL(String(input), 'http://localhost').pathname,
    method: (init?.method ?? 'GET').toUpperCase(),
    cache: init?.cache,
    signal: init?.signal,
    readBody: async () => (init?.body != null ? String(init.body) : ''),
  };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

export function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function renderWithQueryClient(
  ui: ReactElement,
  client: QueryClient = createTavernQueryClient(),
): RenderResult & { queryClient: QueryClient } {
  const result = render(
    createElement(QueryClientProvider, { client }, ui),
  );
  return {
    ...result,
    queryClient: client,
  };
}
