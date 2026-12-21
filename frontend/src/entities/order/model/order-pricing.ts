import type { PriceBreakdown } from './types';

export type OrderPricePreview = PriceBreakdown;

export function calculateOrderPrice(
  unitPriceGp: number,
  quantity: number,
): PriceBreakdown {
  const unit = BigInt(unitPriceGp);
  const qty = BigInt(quantity);
  const subtotal = unit * qty;
  const hasDiscountTier = quantity >= 3;
  const discount = hasDiscountTier ? subtotal / 10n : 0n;
  const total = subtotal - discount;

  return {
    unitPriceGp: unit.toString(),
    quantity,
    subtotalGp: subtotal.toString(),
    discountGp: discount.toString(),
    totalGp: total.toString(),
    hasDiscountTier,
    zeroSavingsDueToRounding: hasDiscountTier && discount === 0n,
  };
}
