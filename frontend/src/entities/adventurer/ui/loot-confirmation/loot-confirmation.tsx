import { memo } from 'react';
import { formatGp } from '@/shared/lib';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CoinIcon,
  LootSackIcon,
  Separator,
} from '@/shared/ui';
import type { LootConfirmationView } from '../../model';

export interface LootConfirmationProps {
  lootView: LootConfirmationView;
}

export const LootConfirmation = memo(function LootConfirmation({
  lootView,
}: LootConfirmationProps) {
  const { result, heroName } = lootView;

  return (
    <Card
      aria-labelledby="loot-confirmation-heading"
      aria-live="polite"
      data-testid="loot-confirmation"
      className="rpg-enter border-l-4 border-l-[var(--success-accent)] bg-[var(--bg-well)]"
    >
      <CardHeader>
        <div className="flex items-center gap-2">
          <LootSackIcon size={16} />
          <CardTitle id="loot-confirmation-heading">Зачисление лута</CardTitle>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--success-accent)]">
          <span
            className="inline-block size-2 bg-[var(--success-accent)]"
            aria-hidden="true"
          />
          Зачислено
        </span>
      </CardHeader>

      <CardContent className="space-y-3">
        <dl className="space-y-2 text-xs">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">Герой</dt>
            <dd className="font-bold text-[var(--text-primary)]">{heroName}</dd>
          </div>
        </dl>

        <Separator />

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-[var(--text-primary)]">
            Зачислено
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CoinIcon size={16} />
            <span className="font-display text-xs text-[var(--success-accent)] tabular-nums">
              +{formatGp(result.gold_earned)}
            </span>
          </span>
        </div>
      </CardContent>
    </Card>
  );
});
