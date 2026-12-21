import { memo } from 'react';
import { formatGp } from '@/shared/lib';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CoinIcon,
  ReceiptIcon,
  Separator,
} from '@/shared/ui';
import type { OrderReceiptView } from '../../model';

export interface ReceiptCardProps {
  receiptView: OrderReceiptView;
}

export const ReceiptCard = memo(function ReceiptCard({
  receiptView,
}: ReceiptCardProps) {
  const { receipt, itemName } = receiptView;

  return (
    <Card
      aria-labelledby="receipt-heading"
      aria-live="polite"
      className="rpg-enter border-l-4 border-l-[var(--success-accent)] bg-[var(--bg-well)]"
    >
      <CardHeader>
        <div className="flex items-center gap-2">
          <ReceiptIcon size={16} />
          <CardTitle id="receipt-heading">Чек оплаты</CardTitle>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--success-accent)]">
          <span
            className="inline-block size-2 bg-[var(--success-accent)]"
            aria-hidden="true"
          />
          Оплачено
        </span>
      </CardHeader>

      <CardContent className="space-y-3">
        <dl className="space-y-2 text-xs">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--text-secondary)] shrink-0">
              Номер заказа
            </dt>
            <dd className="font-mono text-[11px] text-[var(--text-primary)] tabular-nums break-all text-right">
              {receipt.order_id}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--text-secondary)] shrink-0">Товар</dt>
            <dd className="font-bold text-[var(--text-primary)] text-right">
              {itemName}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">Количество</dt>
            <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
              {receipt.quantity}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">Цена за шт.</dt>
            <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
              {formatGp(receipt.unit_price_gp)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">Подытог</dt>
            <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
              {formatGp(receipt.subtotal_gp)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">Скидка</dt>
            <dd className="font-semibold text-[var(--success-accent)] tabular-nums">
              {receipt.discount_gp > 0
                ? `−${formatGp(receipt.discount_gp)}`
                : formatGp(0)}
            </dd>
          </div>
        </dl>

        <Separator />

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-[var(--text-primary)]">
            Итого по чеку
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CoinIcon size={16} />
            <span
              data-testid="receipt-total"
              className="font-display text-xs text-[var(--success-accent)] tabular-nums"
            >
              {formatGp(receipt.total_gp)}
            </span>
          </span>
        </div>
      </CardContent>
    </Card>
  );
});
