import { memo } from 'react';
import { Button, RefreshIcon } from '@/shared/ui';
import { BeholderLogo } from '../beholder-logo';

export interface HeaderBarProps {
  showRefreshButton: boolean;
  disabled: boolean;
  onRefreshAll: () => void;
}

export const HeaderBar = memo(function HeaderBar({
  showRefreshButton,
  disabled,
  onRefreshAll,
}: HeaderBarProps) {
  return (
    <header className="bg-[var(--bg-oak)] text-[var(--text-on-dark)] border-b-[3px] border-[var(--border-brass)] shadow-[0_4px_0_var(--shadow-hard),inset_0_-2px_0_var(--border-brass-dark)]">
      <div className="max-w-[1160px] mx-auto px-4 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <BeholderLogo />
          <div className="min-w-0">
            <h1 className="font-display text-[13px] sm:text-[15px] md:text-[17px] leading-[1.45] text-[var(--text-on-dark)]">
              У Одноглазого Бехолдера
            </h1>
            <p className="mt-1 text-xs font-medium text-[var(--text-on-dark-muted)]">
              Касса таверны
            </p>
          </div>
        </div>

        {showRefreshButton ? (
          <Button variant="ghost" disabled={disabled} onClick={onRefreshAll}>
            <RefreshIcon size={14} />
            Обновить данные
          </Button>
        ) : null}
      </div>
    </header>
  );
});
