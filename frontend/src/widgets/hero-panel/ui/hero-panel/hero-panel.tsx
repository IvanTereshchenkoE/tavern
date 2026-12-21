import { memo, useEffect, useRef, useState } from 'react';
import {
  formatCharacterClass,
  getHeroSprite,
  HeroAvatarButton,
  type Adventurer,
} from '@/entities/adventurer';
import type { ResourceStatus } from '@/shared/api';
import { cn, formatGp } from '@/shared/lib';
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ClassIcon,
  CoinIcon,
  Label,
} from '@/shared/ui';

export interface HeroPanelProps {
  heroes: Adventurer[];
  status: ResourceStatus;
  error: string | null;
  isLoading: boolean;
  selectedHeroId: number | null;
  selectedHero: Adventurer | null;
  isBalanceOptimistic?: boolean;
  disabled?: boolean;
  onSelectHero: (heroId: number) => void;
  onRetry: () => void;
}

export const HeroPanel = memo(function HeroPanel({
  heroes,
  status,
  error,
  isLoading,
  selectedHeroId,
  selectedHero,
  isBalanceOptimistic = false,
  disabled = false,
  onSelectHero,
  onRetry,
}: HeroPanelProps) {
  const prevBalanceRef = useRef<{ heroId: number; gold: number } | null>(null);
  const [balanceFlashKey, setBalanceFlashKey] = useState(0);

  useEffect(() => {
    if (!selectedHero) {
      prevBalanceRef.current = null;
      return;
    }

    const prev = prevBalanceRef.current;
    if (
      prev !== null &&
      prev.heroId === selectedHero.id &&
      prev.gold !== selectedHero.gold_pieces
    ) {
      setBalanceFlashKey((n) => n + 1);
    }

    prevBalanceRef.current = {
      heroId: selectedHero.id,
      gold: selectedHero.gold_pieces,
    };
  }, [selectedHero]);

  const selectedSprite = selectedHero ? getHeroSprite(selectedHero) : null;

  return (
    <Card aria-labelledby="hero-heading" aria-busy={isLoading}>
      <CardHeader>
        <CardTitle id="hero-heading">Герой у стойки</CardTitle>
        {status === 'ready' && heroes.length > 1 ? (
          <div
            className="flex items-center gap-1.5"
            aria-label="Быстрый выбор портрета"
          >
            {heroes.map((hero) => (
              <HeroAvatarButton
                key={hero.id}
                hero={hero}
                isActive={hero.id === selectedHeroId}
                disabled={disabled}
                onSelect={onSelectHero}
              />
            ))}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {status === 'loading' ? (
          <div
            className="border-2 border-dashed border-[var(--border-muted)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-secondary)]"
            aria-live="polite"
          >
            Загрузка списка героев…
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

        {status === 'ready' && heroes.length === 0 ? (
          <div
            className="border-2 border-dashed border-[var(--border-muted)] bg-[var(--bg-surface)] px-4 py-4 space-y-1"
            aria-live="polite"
          >
            <p className="font-bold text-[var(--text-primary)]">
              Нет доступных героев
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Список героев пуст. Покупка и сдача лута временно недоступны.
            </p>
          </div>
        ) : null}

        {status === 'ready' && heroes.length > 0 ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="hero-select">Герой</Label>
              <select
                id="hero-select"
                className={cn(
                  'rpg-select w-full min-h-[44px] px-3 py-2 font-mono text-sm font-semibold',
                  'bg-[var(--bg-well)] text-[var(--text-primary)] border-2 border-[var(--border-wood-mid)] rounded-[0px]',
                  'shadow-[inset_2px_2px_0_var(--shadow-inset-select)] cursor-pointer',
                  'transition-[border-color,background-color] duration-[var(--duration-control)] ease-[var(--ease-snappy)]',
                  'hover:border-[var(--border-brass-dark)] hover:bg-[var(--bg-well-focus)]',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-brass)] focus-visible:border-[var(--border-brass-dark)]',
                  'disabled:opacity-60 disabled:bg-[var(--bg-input-disabled)] disabled:cursor-not-allowed',
                )}
                value={selectedHeroId !== null ? String(selectedHeroId) : ''}
                disabled={disabled}
                onChange={(event) => {
                  const nextId = Number(event.target.value);
                  if (!Number.isNaN(nextId)) {
                    onSelectHero(nextId);
                  }
                }}
              >
                {heroes.map((hero) => (
                  <option key={hero.id} value={String(hero.id)}>
                    {hero.name} ({formatCharacterClass(hero.character_class)})
                  </option>
                ))}
              </select>
            </div>

            {selectedHero && selectedSprite ? (
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 border-2 border-[var(--border-muted)] bg-[var(--bg-surface)] p-3 shadow-[inset_0_1px_0_var(--border-highlight-soft)]">
                <div className="rpg-portrait-frame shrink-0">
                  <img
                    key={selectedHero.id}
                    src={selectedSprite.src}
                    alt={selectedSprite.alt}
                    width={84}
                    height={84}
                    decoding="async"
                    className="pixel-sprite rpg-portrait-swap block size-[84px] aspect-square object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-sm leading-snug text-[var(--text-primary)] truncate">
                      {selectedHero.name}
                    </p>
                    <Badge variant={selectedHero.character_class}>
                      <ClassIcon
                        characterClass={selectedHero.character_class}
                        size={14}
                      />
                      {formatCharacterClass(selectedHero.character_class)}
                    </Badge>
                  </div>

                  <div
                    key={balanceFlashKey}
                    data-optimistic={isBalanceOptimistic ? 'true' : undefined}
                    className={cn(
                      'flex items-center justify-between gap-2 px-3 py-2 border-2 border-[var(--border-brass-dark)] bg-[var(--bg-oak)] text-[var(--text-on-dark)]',
                      'shadow-[inset_2px_2px_0_var(--border-dark)]',
                      balanceFlashKey > 0 && 'rpg-gold-flash',
                      isBalanceOptimistic && 'rpg-optimistic-pending',
                    )}
                  >
                    <span className="text-xs font-medium text-[var(--text-on-dark-muted)]">
                      Кошелёк
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CoinIcon size={16} />
                      <span
                        data-testid="balance"
                        data-optimistic={
                          isBalanceOptimistic ? 'true' : undefined
                        }
                        className={cn(
                          'font-display text-xs leading-none text-[var(--text-gold)] tabular-nums',
                          isBalanceOptimistic && 'opacity-85',
                        )}
                      >
                        {formatGp(selectedHero.gold_pieces)}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
});
