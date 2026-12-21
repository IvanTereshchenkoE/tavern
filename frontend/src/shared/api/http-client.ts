import axios, { AxiosError, isAxiosError } from 'axios';
import { ApiHttpError, getApiErrorMessage } from './errors';
import type {
  ApiErrorBody,
  PostExecutionOutcome,
  RequestSnapshot,
} from './types';

export const API_BASE = '/api/v1';

const DEFAULT_TIMEOUT_MS = 15_000;

function resolveBaseURL(): string {
  if (
    typeof window !== 'undefined' &&
    typeof window.location?.origin === 'string' &&
    window.location.origin !== 'null' &&
    /^https?:\/\//.test(window.location.origin)
  ) {
    return window.location.origin;
  }
  return 'http://localhost';
}

export const apiClient = axios.create({
  baseURL: resolveBaseURL(),
  adapter: 'fetch',
  fetchOptions: {
    cache: 'no-store',
  },
  headers: {
    Accept: 'application/json',
  },
  timeout: DEFAULT_TIMEOUT_MS,
});

export interface FetchJsonGetOptions {
  signal?: AbortSignal;
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isFiniteInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value)
  );
}

function extractApiErrorBody(data: unknown): ApiErrorBody | null {
  if (
    isPlainObject(data) &&
    'code' in data &&
    typeof data.code === 'string'
  ) {
    return {
      code: data.code,
      message: typeof data.message === 'string' ? data.message : undefined,
      field: typeof data.field === 'string' ? data.field : undefined,
    };
  }
  return null;
}

export async function fetchJsonGet<T>(
  path: string,
  resourceLabel: string,
  options?: FetchJsonGetOptions,
): Promise<T[]> {
  let response;
  try {
    response = await apiClient.get<unknown>(path, {
      signal: options?.signal,
      validateStatus: () => true,
    });
  } catch (err) {
    if (isAxiosError(err) && err.code === AxiosError.ERR_CANCELED) {
      throw err;
    }
    throw new Error(
      `Не удалось загрузить ${resourceLabel}: соединение с сервером прервано.`,
    );
  }

  if (response.status < 200 || response.status >= 300) {
    const body = extractApiErrorBody(response.data);
    const fallbackMessage = `Не удалось загрузить ${resourceLabel} (HTTP ${response.status}).`;
    const message = getApiErrorMessage(
      body?.code,
      body?.message || fallbackMessage,
    );
    throw new ApiHttpError(response.status, body, message);
  }

  if (typeof response.data === 'string') {
    throw new Error(
      `Сервер вернул некорректный ответ при загрузке ${resourceLabel}.`,
    );
  }

  if (!Array.isArray(response.data)) {
    throw new Error(
      `Неожиданный формат данных при загрузке ${resourceLabel}.`,
    );
  }

  return response.data as T[];
}

export async function executePostSnapshot(
  snapshot: RequestSnapshot,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<PostExecutionOutcome> {
  let response;
  try {
    response = await apiClient.request<unknown>({
      method: snapshot.method,
      url: snapshot.path,
      data: snapshot.bodyJson,
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: timeoutMs,
      transformRequest: [(data: unknown) => data],
      validateStatus: () => true,
    });
  } catch (err) {
    const isTimeout =
      (isAxiosError(err) &&
        (err.code === AxiosError.ETIMEDOUT ||
          err.code === AxiosError.ECONNABORTED)) ||
      (typeof err === 'object' &&
        err !== null &&
        'name' in err &&
        (err as { name: unknown }).name === 'AbortError');
    if (isTimeout) {
      return {
        outcome: 'uncertain',
        reason: 'Превышено время ожидания ответа от сервера.',
      };
    }
    return {
      outcome: 'uncertain',
      reason: 'Соединение с сервером было прервано до получения ответа.',
    };
  }

  if (response.status >= 200 && response.status < 300) {
    if (!isPlainObject(response.data)) {
      return {
        outcome: 'uncertain',
        reason:
          typeof response.data === 'string'
            ? 'Не удалось прочитать ответ сервера после отправки операции.'
            : 'Сервер вернул некорректный формат успешного ответа.',
      };
    }
    return {
      outcome: 'success',
      status: response.status,
      data: response.data,
    };
  }

  if (response.status >= 400 && response.status < 500) {
    const errorBody = extractApiErrorBody(response.data);
    if (errorBody) {
      return {
        outcome: 'business_error',
        status: response.status,
        error: errorBody,
      };
    }
    return {
      outcome: 'business_error',
      status: response.status,
      error: {
        code: 'http_4xx',
        message: `Запрос отклонен сервером (HTTP ${response.status}).`,
      },
    };
  }

  return {
    outcome: 'uncertain',
    reason: `Сервер вернул ошибку HTTP ${response.status}.`,
  };
}
