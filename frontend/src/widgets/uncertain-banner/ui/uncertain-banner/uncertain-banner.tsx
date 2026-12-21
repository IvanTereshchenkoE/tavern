import { memo } from 'react';
import type { CommandStatus } from '@/features/idempotent-command';
import type { CommandKind } from '@/shared/api';
import {
  Alert,
  AlertDescription,
  AlertPixelIcon,
  AlertTitle,
  Button,
  RefreshIcon,
} from '@/shared/ui';

export interface UncertainBannerProps {
  status: CommandStatus;
  activeKind: CommandKind | null;
  reason: string | null;
  isRefreshing: boolean;
  onRetryPost: () => void;
  onCancelPending: () => void;
  onRetryRefresh: () => void;
}

export const UncertainBanner = memo(function UncertainBanner({
  status,
  activeKind,
  reason,
  isRefreshing,
  onRetryPost,
  onCancelPending,
  onRetryRefresh,
}: UncertainBannerProps) {
  if (status === 'unknown_outcome') {
    const operationLabel = activeKind === 'loot' ? 'приёма лута' : 'покупки';
    return (
      <Alert
        variant="warning"
        role="alert"
        className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <AlertPixelIcon size={18} className="shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <AlertTitle>Результат операции неизвестен</AlertTitle>
            {reason ? (
              <AlertDescription className="font-semibold">
                {reason}
              </AlertDescription>
            ) : null}
            <AlertDescription>
              Операция {operationLabel} могла уже пройти на сервере. Нажмите
              «Повторить запрос», чтобы безопасно отправить тот же запрос с тем
              же ключом, или отмените повтор и обновите данные.
            </AlertDescription>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button variant="brass" onClick={onRetryPost}>
            <RefreshIcon size={14} />
            Повторить запрос
          </Button>
          <Button variant="outline" onClick={onCancelPending}>
            Отменить и обновить данные
          </Button>
        </div>
      </Alert>
    );
  }

  if (status === 'confirmed_refresh_failed') {
    const refreshMessage =
      activeKind === 'loot'
        ? 'Зачисление лута уже подтверждено сервером — повторять сдачу лута не нужно. Обновите данные о балансе, чтобы продолжить работу.'
        : 'Покупка уже подтверждена сервером и чек сохранён — повторять покупку не нужно. Обновите баланс и меню, чтобы продолжить работу.';

    return (
      <Alert
        variant="info"
        role="alert"
        className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <AlertPixelIcon size={18} className="shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <AlertTitle>
              Операция подтверждена, но обновить данные не удалось
            </AlertTitle>
            <AlertDescription>{refreshMessage}</AlertDescription>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="brass"
            onClick={onRetryRefresh}
            disabled={isRefreshing}
          >
            <RefreshIcon size={14} />
            Обновить данные
          </Button>
        </div>
      </Alert>
    );
  }

  return null;
});
