import { memo } from 'react';
import { cn, formatGp } from '@/shared/lib';
import {
  Badge,
  CategoryIcon,
  CoinIcon,
  ExclamationPixelIcon,
} from '@/shared/ui';
import { formatItemCategory, type MenuItem } from '../../model';

export interface MenuItemSlotProps {
  item: MenuItem;
  isSelected: boolean;
  isOptimistic: boolean;
  isMagicLocked?: boolean;
  disabled: boolean;
  onSelect: (id: number) => void;
}

export const MenuItemSlot = memo(function MenuItemSlot({
  item,
  isSelected,
  isOptimistic,
  isMagicLocked = false,
  disabled,
  onSelect,
}: MenuItemSlotProps) {
  const isButtonDisabled = disabled || isMagicLocked;
  const tooltipId = `item-lock-tooltip-${item.id}`;

  return (
    <li className="flex">
      <div
        className={cn(
          'relative group w-full flex',
          isMagicLocked &&
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-brass)]',
        )}
        tabIndex={isMagicLocked ? 0 : undefined}
        aria-describedby={isMagicLocked ? tooltipId : undefined}
      >
        <button
          type="button"
          data-testid={`item-${item.id}`}
          data-optimistic={isOptimistic ? 'true' : undefined}
          data-magic-locked={isMagicLocked ? 'true' : undefined}
          aria-pressed={isSelected}
          aria-disabled={isButtonDisabled}
          disabled={isButtonDisabled}
          onClick={() => onSelect(item.id)}
          className={cn(
            'w-full min-h-[112px] flex flex-col justify-between gap-3 p-3.5 text-left rounded-[0px]',
            'border-2 transition-[background-color,border-color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-snappy)]',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-brass)]',
            isMagicLocked
              ? 'cursor-not-allowed bg-[var(--bg-slot-locked)] border-dashed border-[var(--border-muted-strong)] shadow-[2px_2px_0_var(--border-muted)]'
              : 'cursor-pointer active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-60 disabled:cursor-not-allowed',
            !isMagicLocked &&
              (isSelected
                ? 'inventory-slot-active bg-[var(--bg-slot-active)] border-[var(--border-brass)] shadow-[3px_3px_0_var(--shadow-brass),inset_0_0_0_1px_var(--border-brass-light)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-wood-mid)] shadow-[2px_2px_0_var(--shadow-wood),inset_0_1px_0_var(--border-highlight-soft)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-brass-dark)]'),
            isOptimistic && 'rpg-optimistic-pending',
          )}
        >
          <div className={cn('flex items-start gap-2.5', isMagicLocked && 'pr-5')}>
            <span
              className={cn(
                'shrink-0 grid place-items-center size-9 bg-[var(--bg-oak)] border-2 shadow-[inset_1px_1px_0_var(--shadow-hard)]',
                isMagicLocked
                  ? 'border-[var(--border-muted-strong)] opacity-75'
                  : 'border-[var(--border-brass-dark)]',
              )}
            >
              <CategoryIcon category={item.category} size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <span
                className={cn(
                  'block text-sm font-bold leading-snug break-words',
                  isMagicLocked
                    ? 'text-[var(--text-secondary)]'
                    : 'text-[var(--text-primary)]',
                )}
              >
                {item.name}
              </span>
              <span
                className={cn(
                  'mt-1 inline-flex items-center gap-1 text-sm font-bold tabular-nums',
                  isMagicLocked
                    ? 'text-[var(--text-secondary)] opacity-85'
                    : 'text-[var(--text-brass-dark)]',
                )}
              >
                <CoinIcon size={14} />
                {formatGp(item.price_gp)}
              </span>
            </div>
          </div>

          <div
            className={cn(
              'flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-dashed',
              isMagicLocked
                ? 'border-[var(--border-muted)]'
                : 'border-[var(--border-parchment)]',
            )}
          >
            <Badge
              variant={item.category}
              className={isMagicLocked ? 'opacity-80' : undefined}
            >
              {formatItemCategory(item.category)}
            </Badge>
            <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
              Остаток:{' '}
              <strong
                data-testid={`stock-${item.id}`}
                data-optimistic={isOptimistic ? 'true' : undefined}
                className={cn(
                  'font-bold',
                  isMagicLocked
                    ? 'text-[var(--text-secondary)]'
                    : 'text-[var(--text-primary)]',
                  isOptimistic && 'text-[var(--text-brass-dark)]',
                )}
              >
                {item.stock}
              </strong>{' '}
              шт.
            </span>
          </div>
        </button>

        {isMagicLocked ? (
          <>
            <span
              data-testid={`item-lock-badge-${item.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -right-2 z-10 grid place-items-center size-6 bg-[var(--warning-accent)] text-[var(--border-dark)] border-2 border-[var(--border-dark)] shadow-[2px_2px_0_var(--border-dark)]"
            >
              <ExclamationPixelIcon size={12} />
            </span>

            <div
              role="tooltip"
              id={tooltipId}
              className={cn(
                'pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 z-30 w-max max-w-[240px]',
                'flex items-start gap-2 px-3 py-2',
                'bg-[var(--bg-tooltip)] text-[var(--text-on-dark)] border-2 border-[var(--border-brass)] shadow-[3px_3px_0_var(--shadow-hard)]',
                'text-xs font-semibold leading-snug',
                'opacity-0 translate-y-1 invisible',
                'transition-[opacity,transform,visibility] duration-[var(--duration-ui)] ease-[var(--ease-snappy)]',
                'group-hover:opacity-100 group-hover:translate-y-0 group-hover:visible',
                'group-focus-within:opacity-100 group-focus-within:translate-y-0 group-focus-within:visible',
              )}
            >
              <span
                className="shrink-0 mt-0.5 grid place-items-center size-4 bg-[var(--warning-accent)] text-[var(--border-dark)] border border-[var(--border-dark)]"
                aria-hidden="true"
              >
                <ExclamationPixelIcon size={10} />
              </span>
              <span>Магический предмет: купить может только маг</span>
              <span aria-hidden="true" className="rpg-tooltip-arrow" />
            </div>
          </>
        ) : null}
      </div>
    </li>
  );
});
