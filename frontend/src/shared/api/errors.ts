import type { ApiErrorBody, ApiErrorCode } from './types';

export const API_ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  cannot_read_magic: 'Только маг может купить свиток.',
  out_of_stock: 'На складе недостаточно товара.',
  not_enough_gold: 'У героя недостаточно золота.',
  balance_overflow: 'Сумма превысит допустимый баланс.',
  adventurer_not_found: 'Герой не найден.',
  item_not_found: 'Товар не найден.',
  idempotency_conflict: 'Этот ключ уже использован для другой операции.',
  validation_error: 'Проверьте корректность введенных данных.',
};

export function isKnownApiErrorCode(
  code: string | undefined,
): code is ApiErrorCode {
  return (
    typeof code === 'string' &&
    Object.prototype.hasOwnProperty.call(API_ERROR_MESSAGES, code)
  );
}

export function getApiErrorMessage(
  code: string | undefined,
  fallback?: string,
): string {
  if (isKnownApiErrorCode(code)) {
    return API_ERROR_MESSAGES[code];
  }
  if (fallback && fallback.trim().length > 0) {
    return fallback;
  }
  return 'Не удалось выполнить запрос к серверу.';
}

export class ApiHttpError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly field: string | undefined;
  readonly body: ApiErrorBody | null;

  constructor(status: number, body: ApiErrorBody | null, message?: string) {
    const resolvedMessage =
      message ?? getApiErrorMessage(body?.code, body?.message);
    super(resolvedMessage);
    this.name = 'ApiHttpError';
    this.status = status;
    this.code = body?.code;
    this.field = body?.field;
    this.body = body;
  }
}
