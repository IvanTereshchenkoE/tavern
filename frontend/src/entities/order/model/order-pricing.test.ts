import { describe, expect, it } from 'vitest';
import { calculateOrderPrice } from './order-pricing';

describe('calculateOrderPrice', () => {
  it.each([
    {
      unitPriceGp: 11,
      quantity: 1,
      subtotalGp: '11',
      discountGp: '0',
      totalGp: '11',
      hasDiscountTier: false,
      zeroSavingsDueToRounding: false,
    },
    {
      unitPriceGp: 11,
      quantity: 2,
      subtotalGp: '22',
      discountGp: '0',
      totalGp: '22',
      hasDiscountTier: false,
      zeroSavingsDueToRounding: false,
    },
    {
      unitPriceGp: 11,
      quantity: 3,
      subtotalGp: '33',
      discountGp: '3',
      totalGp: '30',
      hasDiscountTier: true,
      zeroSavingsDueToRounding: false,
    },
    {
      unitPriceGp: 5,
      quantity: 3,
      subtotalGp: '15',
      discountGp: '1',
      totalGp: '14',
      hasDiscountTier: true,
      zeroSavingsDueToRounding: false,
    },
    {
      unitPriceGp: 10,
      quantity: 3,
      subtotalGp: '30',
      discountGp: '3',
      totalGp: '27',
      hasDiscountTier: true,
      zeroSavingsDueToRounding: false,
    },
    {
      unitPriceGp: 1,
      quantity: 3,
      subtotalGp: '3',
      discountGp: '0',
      totalGp: '3',
      hasDiscountTier: true,
      zeroSavingsDueToRounding: true,
    },
    {
      unitPriceGp: 11,
      quantity: 10,
      subtotalGp: '110',
      discountGp: '11',
      totalGp: '99',
      hasDiscountTier: true,
      zeroSavingsDueToRounding: false,
    },
  ])(
    'вычисляет цену $unitPriceGp gp × $quantity шт. = $totalGp gp (скидка $discountGp gp)',
    ({
      unitPriceGp,
      quantity,
      subtotalGp,
      discountGp,
      totalGp,
      hasDiscountTier,
      zeroSavingsDueToRounding,
    }) => {
      const result = calculateOrderPrice(unitPriceGp, quantity);

      expect(result).toEqual({
        unitPriceGp: String(unitPriceGp),
        quantity,
        subtotalGp,
        discountGp,
        totalGp,
        hasDiscountTier,
        zeroSavingsDueToRounding,
      });
    },
  );

  it('вычисляет большие произведения > 2^31-1 точно через BigInt без потери точности', () => {
    const int32Overflow = calculateOrderPrice(2147483647, 3);
    expect(int32Overflow.subtotalGp).toBe('6442450941');
    expect(int32Overflow.discountGp).toBe('644245094');
    expect(int32Overflow.totalGp).toBe('5798205847');
    expect(int32Overflow.hasDiscountTier).toBe(true);
    expect(int32Overflow.zeroSavingsDueToRounding).toBe(false);

    const beyondSafeInteger = calculateOrderPrice(2147483647, 2147483647);
    expect(beyondSafeInteger.subtotalGp).toBe('4611686014132420609');
    expect(beyondSafeInteger.discountGp).toBe('461168601413242060');
    expect(beyondSafeInteger.totalGp).toBe('4150517412719178549');
  });

  it('выставляет флаг нулевой экономии при округлении вверх для qty >= 3 и subtotal < 10', () => {
    const oneByThree = calculateOrderPrice(1, 3);
    expect(oneByThree.hasDiscountTier).toBe(true);
    expect(oneByThree.discountGp).toBe('0');
    expect(oneByThree.zeroSavingsDueToRounding).toBe(true);

    const threeByThree = calculateOrderPrice(3, 3);
    expect(threeByThree.subtotalGp).toBe('9');
    expect(threeByThree.discountGp).toBe('0');
    expect(threeByThree.totalGp).toBe('9');
    expect(threeByThree.zeroSavingsDueToRounding).toBe(true);
  });
});
