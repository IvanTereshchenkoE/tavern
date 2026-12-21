import { memo, type FormEvent } from 'react';
import type { MenuItem } from '@/entities/menu-item';
import { calculateOrderPrice } from '@/entities/order';
import {
  formatGp,
  getPositiveInt32ValidationError,
  MAX_INT32,
  parsePositiveInt32,
} from '@/shared/lib';
import {
  Alert,
  AlertDescription,
  AlertPixelIcon,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CategoryIcon,
  CoinIcon,
  Input,
  Label,
  Separator,
} from '@/shared/ui';

export interface OrderFormSubmitPayload {
  adventurerId: number;
  itemId: number;
  itemName: string;
  quantity: number;
}

export interface OrderFormProps {
  selectedHeroId: number | null;
  selectedItem: MenuItem | null;
  quantityInput: string;
  onQuantityChange: (value: string) => void;
  disabled?: boolean;
  submitting?: boolean;
  error?: string | null;
  onSubmit?: (payload: OrderFormSubmitPayload) => void;
}

export const OrderForm = memo(function OrderForm({
  selectedHeroId,
  selectedItem,
  quantityInput,
  onQuantityChange,
  disabled = false,
  submitting = false,
  error = null,
  onSubmit,
}: OrderFormProps) {
  const isDisabled = disabled || selectedHeroId === null;
  const isQuantityDisabled = isDisabled || submitting || selectedItem === null;
  const parsedQuantity = parsePositiveInt32(quantityInput);
  const validationError = !isQuantityDisabled
    ? getPositiveInt32ValidationError(quantityInput)
    : null;

  const pricePreview =
    selectedItem !== null && parsedQuantity !== null
      ? calculateOrderPrice(selectedItem.price_gp, parsedQuantity)
      : null;

  const canSubmit = !isQuantityDisabled && parsedQuantity !== null;

  function handleDecrement() {
    if (isQuantityDisabled) {
      return;
    }
    if (parsedQuantity !== null && parsedQuantity > 1) {
      onQuantityChange(String(parsedQuantity - 1));
    }
  }

  function handleIncrement() {
    if (isQuantityDisabled) {
      return;
    }
    if (parsedQuantity === null) {
      onQuantityChange('1');
      return;
    }
    if (parsedQuantity < MAX_INT32) {
      onQuantityChange(String(parsedQuantity + 1));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !canSubmit ||
      selectedHeroId === null ||
      !selectedItem ||
      parsedQuantity === null
    ) {
      return;
    }
    onSubmit?.({
      adventurerId: selectedHeroId,
      itemId: selectedItem.id,
      itemName: selectedItem.name,
      quantity: parsedQuantity,
    });
  }

  return (
    <Card aria-labelledby="order-heading" aria-busy={submitting}>
      <CardHeader className="py-2.5">
        <CardTitle id="order-heading">Прилавок продажи</CardTitle>
      </CardHeader>

      <CardContent className="py-3.5">
        <form className="space-y-3" onSubmit={handleSubmit} noValidate>
          <div className="flex items-center gap-3 border-2 border-[var(--border-muted)] bg-[var(--bg-surface)] px-3 py-2">
            {selectedItem ? (
              <span className="shrink-0 grid place-items-center size-8 bg-[var(--bg-oak)] border border-[var(--border-brass-dark)]">
                <CategoryIcon category={selectedItem.category} size={18} />
              </span>
            ) : null}
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Выбранный товар
              </span>
              <strong className="block text-sm font-bold text-[var(--text-primary)] break-words">
                {selectedItem
                  ? selectedItem.name
                  : 'Выберите позицию на складе слева'}
              </strong>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="order-quantity">Количество</Label>
            <div className="flex items-stretch gap-2">
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Уменьшить количество"
                disabled={
                  isQuantityDisabled ||
                  parsedQuantity === null ||
                  parsedQuantity <= 1
                }
                onClick={handleDecrement}
              >
                −
              </Button>
              <Input
                id="order-quantity"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                className="text-center"
                value={quantityInput}
                disabled={isQuantityDisabled}
                aria-invalid={validationError !== null}
                aria-describedby={
                  validationError ? 'order-quantity-error' : undefined
                }
                onChange={(event) => onQuantityChange(event.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Увеличить количество"
                disabled={
                  isQuantityDisabled ||
                  (parsedQuantity !== null && parsedQuantity >= MAX_INT32)
                }
                onClick={handleIncrement}
              >
                +
              </Button>
            </div>
            {validationError ? (
              <p
                id="order-quantity-error"
                className="text-xs font-semibold text-[var(--danger-accent)]"
              >
                {validationError}
              </p>
            ) : null}
          </div>

          {pricePreview ? (
            <div className="border-2 border-[var(--border-parchment)] bg-[var(--bg-well)] p-2.5 space-y-2 shadow-[inset_0_1px_0_var(--border-highlight-pure)]">
              <dl className="space-y-1 text-xs">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">
                    Цена за единицу
                  </dt>
                  <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatGp(pricePreview.unitPriceGp)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Количество</dt>
                  <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {pricePreview.quantity}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[var(--text-secondary)]">Подытог</dt>
                  <dd className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatGp(pricePreview.subtotalGp)}
                  </dd>
                </div>
                {pricePreview.hasDiscountTier ? (
                  <div className="flex items-baseline justify-between gap-3 text-[var(--success-accent)]">
                    <dt className="font-semibold">Скидка 10%</dt>
                    <dd className="font-bold tabular-nums">
                      −{formatGp(pricePreview.discountGp)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <Separator />

              <div className="flex items-center justify-between gap-3 pt-0.5">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  Итого к оплате
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CoinIcon size={16} />
                  <span
                    data-testid="preview-total"
                    className="font-display text-xs text-[var(--text-brass-dark)] tabular-nums"
                  >
                    {formatGp(pricePreview.totalGp)}
                  </span>
                </span>
              </div>

              {pricePreview.hasDiscountTier ? (
                <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {pricePreview.zeroSavingsDueToRounding
                    ? 'Скидка 10% действует от 3 шт., но после округления итога вверх экономия составила 0 gp.'
                    : 'Скидка 10% применена от 3 шт. с округлением итога вверх.'}
                </p>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <Alert
              variant="destructive"
              role="alert"
              className="flex items-start gap-2.5"
            >
              <AlertPixelIcon size={16} className="shrink-0 mt-0.5" />
              <AlertDescription className="font-semibold">
                {error}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="brass"
              disabled={!canSubmit}
              className="flex-1 sm:flex-none sm:min-w-[160px]"
            >
              <CoinIcon size={16} />
              Купить
            </Button>
            {submitting ? (
              <span
                className="text-xs font-semibold text-[var(--text-secondary)]"
                role="status"
                aria-live="polite"
              >
                Выполняется продажа…
              </span>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
});
