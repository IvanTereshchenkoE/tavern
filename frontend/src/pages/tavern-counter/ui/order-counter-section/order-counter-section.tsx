import { memo } from 'react';
import type { MenuItem } from '@/entities/menu-item';
import { ReceiptCard } from '@/entities/order';
import {
  OrderForm,
  type OrderFormSubmitPayload,
} from '@/features/purchase-item';
import { useTavernCounterStore } from '../../model';

export interface OrderCounterSectionProps {
  selectedHeroId: number | null;
  selectedItem: MenuItem | null;
  disabled: boolean;
  submitting: boolean;
  onSubmit: (payload: OrderFormSubmitPayload) => void;
}

export const OrderCounterSection = memo(function OrderCounterSection({
  selectedHeroId,
  selectedItem,
  disabled,
  submitting,
  onSubmit,
}: OrderCounterSectionProps) {
  const quantityInput = useTavernCounterStore((s) => s.quantityInput);
  const orderError = useTavernCounterStore((s) => s.orderError);
  const lastReceipt = useTavernCounterStore((s) => s.lastReceipt);
  const setQuantityInput = useTavernCounterStore((s) => s.setQuantityInput);

  return (
    <>
      <OrderForm
        selectedHeroId={selectedHeroId}
        selectedItem={selectedItem}
        quantityInput={quantityInput}
        onQuantityChange={setQuantityInput}
        disabled={disabled}
        submitting={submitting}
        error={orderError}
        onSubmit={onSubmit}
      />

      {lastReceipt ? (
        <ReceiptCard
          key={lastReceipt.receipt.order_id}
          receiptView={lastReceipt}
        />
      ) : null}
    </>
  );
});
