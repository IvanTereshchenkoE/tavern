import { describe, expect, it } from 'vitest';
import {
  getPositiveInt32ValidationError,
  parsePositiveInt32,
} from './positive-int32';

describe('parsePositiveInt32', () => {
  it.each([
    { raw: '1', expected: 1 },
    { raw: '3', expected: 3 },
    { raw: '25', expected: 25 },
    { raw: '2147483647', expected: 2147483647 },
  ])('принимает валидное целое $raw -> $expected', ({ raw, expected }) => {
    expect(parsePositiveInt32(raw)).toBe(expected);
    expect(getPositiveInt32ValidationError(raw)).toBeNull();
  });

  it.each([
    ['пустая строка', ''],
    ['только пробелы', '   '],
    ['пробел в начале', ' 1'],
    ['пробел в конце', '1 '],
    ['ноль', '0'],
    ['ведущий ноль', '01'],
    ['отрицательное число', '-1'],
    ['плюс перед числом', '+1'],
    ['дробь с точкой', '1.5'],
    ['дробь .0', '1.0'],
    ['дробь с запятой', '1,5'],
    ['экспоненциальная запись', '1e2'],
    ['экспонента заглавная', '1E2'],
    ['буквы', 'abc'],
    ['число с буквами', '12px'],
    ['больше MAX_INT32', '2147483648'],
    ['слишком длинное число', '99999999999'],
  ])('отклоняет невалидное значение: %s (%j)', (_label, raw) => {
    expect(parsePositiveInt32(raw)).toBeNull();
    expect(getPositiveInt32ValidationError(raw)).toBeTruthy();
  });
});
