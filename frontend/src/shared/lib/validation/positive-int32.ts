export const MAX_INT32 = 2147483647;
const MAX_INT32_BIGINT = 2147483647n;
const POSITIVE_INT32_PATTERN = /^[1-9]\d{0,9}$/;

export function parsePositiveInt32(raw: string): number | null {
  if (!POSITIVE_INT32_PATTERN.test(raw)) {
    return null;
  }

  const parsed = BigInt(raw);
  if (parsed > MAX_INT32_BIGINT) {
    return null;
  }

  return Number(parsed);
}

export function getPositiveInt32ValidationError(raw: string): string | null {
  if (parsePositiveInt32(raw) !== null) {
    return null;
  }

  if (raw.length === 0) {
    return 'Введите целое положительное число.';
  }

  if (/\s/.test(raw)) {
    return 'Уберите пробелы и введите целое число без лишних символов.';
  }

  if (/^\d+$/.test(raw)) {
    if (BigInt(raw) === 0n) {
      return 'Значение должно быть больше нуля.';
    }
    if (raw.startsWith('0')) {
      return 'Уберите ведущие нули.';
    }
    if (BigInt(raw) > MAX_INT32_BIGINT) {
      return `Максимальное допустимое значение — ${MAX_INT32}.`;
    }
  }

  return 'Введите целое положительное число от 1 до 2147483647.';
}
