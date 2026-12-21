import { memo } from 'react';
import type { CharacterClass } from '@/entities/adventurer';
import { MenuItemSlot, type MenuItem } from '@/entities/menu-item';
import type { ResourceStatus } from '@/shared/api';
import {
  Alert,
  AlertDescription,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/shared/ui';

export interface MenuPanelProps {
  menu: MenuItem[];
  status: ResourceStatus;
  error: string | null;
  isLoading: boolean;
  selectedHeroClass: CharacterClass | null;
  selectedItemId: number | null;
  optimisticItemId?: number | null;
  disabled?: boolean;
  onSelectItem: (itemId: number) => void;
  onRetry: () => void;
}

export const MenuPanel = memo(function MenuPanel({
  menu,
  status,
  error,
  isLoading,
  selectedHeroClass,
  selectedItemId,
  optimisticItemId = null,
  disabled = false,
  onSelectItem,
  onRetry,
}: MenuPanelProps) {
  return (
    <Card aria-labelledby="menu-heading" aria-busy={isLoading}>
      <CardHeader>
        <CardTitle id="menu-heading">Склад таверны</CardTitle>
        {status === 'ready' ? (
          <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
            Позиций: {menu.length}
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {status === 'loading' ? (
          <div
            className="border-2 border-dashed border-[var(--border-muted)] bg-[var(--bg-surface)] px-4 py-4 text-sm text-[var(--text-secondary)]"
            aria-live="polite"
          >
            Загрузка меню…
          </div>
        ) : null}

        {error ? (
          <Alert variant="destructive" role="alert" className="space-y-3">
            <AlertDescription>{error}</AlertDescription>
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
              disabled={isLoading || disabled}
            >
              Повторить загрузку
            </Button>
          </Alert>
        ) : null}

        {status === 'ready' && menu.length === 0 ? (
          <div
            className="border-2 border-dashed border-[var(--border-muted)] bg-[var(--bg-surface)] px-4 py-6 text-center space-y-1.5"
            aria-live="polite"
          >
            <p className="font-display text-xs text-[var(--text-primary)]">
              Склад пуст
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Сейчас нет товаров с положительным остатком.
            </p>
          </div>
        ) : null}

        {status === 'ready' && menu.length > 0 ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 list-none m-0 p-0">
            {menu.map((item) => {
              const isMagicLocked =
                item.category === 'scroll' &&
                selectedHeroClass !== null &&
                selectedHeroClass !== 'wizard';

              return (
                <MenuItemSlot
                  key={item.id}
                  item={item}
                  isSelected={item.id === selectedItemId}
                  isOptimistic={item.id === optimisticItemId}
                  isMagicLocked={isMagicLocked}
                  disabled={disabled}
                  onSelect={onSelectItem}
                />
              );
            })}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
});
