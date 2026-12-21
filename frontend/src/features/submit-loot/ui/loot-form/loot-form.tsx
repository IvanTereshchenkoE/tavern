import { memo, useEffect, useState, type FormEvent } from 'react';
import {
  getPositiveInt32ValidationError,
  parsePositiveInt32,
} from '@/shared/lib';
import {
  Alert,
  AlertDescription,
  AlertPixelIcon,
  Button,
  Card,
  CardContent,
  CardTitle,
  Input,
  Label,
  LootSackIcon,
} from '@/shared/ui';

export interface LootFormSubmitPayload {
  adventurerId: number;
  heroName: string;
  goldEarned: number;
}

export interface LootFormProps {
  selectedHeroId: number | null;
  selectedHeroName: string | null;
  disabled?: boolean;
  submitting?: boolean;
  error?: string | null;
  resetKey?: number;
  onSubmit?: (payload: LootFormSubmitPayload) => void;
}

export const LootForm = memo(function LootForm({
  selectedHeroId,
  selectedHeroName,
  disabled = false,
  submitting = false,
  error = null,
  resetKey = 0,
  onSubmit,
}: LootFormProps) {
  const [goldInput, setGoldInput] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (resetKey > 0) {
      setGoldInput('');
      setTouched(false);
    }
  }, [resetKey]);

  const isDisabled = disabled || selectedHeroId === null;
  const parsedGold = parsePositiveInt32(goldInput);
  const showValidation = !isDisabled && (touched || goldInput.length > 0);
  const validationError = showValidation
    ? getPositiveInt32ValidationError(goldInput)
    : null;

  const canSubmit = !isDisabled && !submitting && parsedGold !== null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (
      !canSubmit ||
      selectedHeroId === null ||
      selectedHeroName === null ||
      parsedGold === null
    ) {
      return;
    }
    onSubmit?.({
      adventurerId: selectedHeroId,
      heroName: selectedHeroName,
      goldEarned: parsedGold,
    });
  }

  return (
    <Card aria-labelledby="loot-heading" aria-busy={submitting}>
      <CardContent className="py-3.5 px-4">
        <form className="space-y-2.5" onSubmit={handleSubmit} noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
            <CardTitle id="loot-heading" className="shrink-0">
              Приём лута
            </CardTitle>

            <div className="min-w-0">
              <Label htmlFor="loot-gold" className="sr-only">
                Золото за лут
              </Label>
              <Input
                id="loot-gold"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Например, 25"
                value={goldInput}
                disabled={isDisabled || submitting}
                aria-invalid={validationError !== null}
                aria-describedby={
                  validationError ? 'loot-gold-error' : undefined
                }
                onChange={(event) => setGoldInput(event.target.value)}
                onBlur={() => setTouched(true)}
              />
            </div>

            <Button
              type="submit"
              variant="secondary"
              disabled={!canSubmit}
              className="w-full sm:w-auto sm:min-w-[150px] shrink-0"
            >
              <LootSackIcon size={16} />
              Сдать лут
            </Button>
          </div>

          {validationError ? (
            <p
              id="loot-gold-error"
              className="text-xs font-semibold text-[var(--danger-accent)]"
            >
              {validationError}
            </p>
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

          {submitting ? (
            <span
              className="block text-xs font-semibold text-[var(--text-secondary)]"
              role="status"
              aria-live="polite"
            >
              Зачисление лута…
            </span>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
});
