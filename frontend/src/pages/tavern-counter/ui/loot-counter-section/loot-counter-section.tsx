import { memo } from 'react';
import { LootConfirmation } from '@/entities/adventurer';
import { LootForm, type LootFormSubmitPayload } from '@/features/submit-loot';
import { useTavernCounterStore } from '../../model';

export interface LootCounterSectionProps {
  selectedHeroId: number | null;
  selectedHeroName: string | null;
  disabled: boolean;
  submitting: boolean;
  onSubmit: (payload: LootFormSubmitPayload) => void;
}

export const LootCounterSection = memo(function LootCounterSection({
  selectedHeroId,
  selectedHeroName,
  disabled,
  submitting,
  onSubmit,
}: LootCounterSectionProps) {
  const lootError = useTavernCounterStore((s) => s.lootError);
  const lastLoot = useTavernCounterStore((s) => s.lastLoot);
  const lootResetKey = useTavernCounterStore((s) => s.lootResetKey);

  return (
    <>
      <LootForm
        selectedHeroId={selectedHeroId}
        selectedHeroName={selectedHeroName}
        disabled={disabled}
        submitting={submitting}
        error={lootError}
        resetKey={lootResetKey}
        onSubmit={onSubmit}
      />

      {lastLoot ? (
        <LootConfirmation
          key={`${lastLoot.result.adventurer_id}-${lastLoot.result.gold_pieces}-${lastLoot.result.gold_earned}`}
          lootView={lastLoot}
        />
      ) : null}
    </>
  );
});
