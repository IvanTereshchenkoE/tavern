import { API_BASE, isFiniteNumber, isPlainObject } from '@/shared/api';
import type { OrderReceipt } from '../model';

export const ORDERS_PATH = `${API_BASE}/orders`;

export function isOrderReceipt(data: unknown): data is OrderReceipt {
  if (!isPlainObject(data)) {
    return false;
  }
  return (
    typeof data.order_id === 'string' &&
    data.order_id.length > 0 &&
    data.status === 'paid' &&
    isFiniteNumber(data.adventurer_id) &&
    isFiniteNumber(data.item_id) &&
    isFiniteNumber(data.quantity) &&
    isFiniteNumber(data.unit_price_gp) &&
    isFiniteNumber(data.subtotal_gp) &&
    isFiniteNumber(data.discount_gp) &&
    isFiniteNumber(data.total_gp) &&
    isFiniteNumber(data.gold_pieces) &&
    isFiniteNumber(data.stock)
  );
}
