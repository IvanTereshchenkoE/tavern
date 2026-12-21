import { memo } from 'react';
import { cn } from '@/shared/lib';
import {
  formatCharacterClass,
  getHeroSprite,
  type Adventurer,
} from '../../model';

export interface HeroAvatarButtonProps {
  hero: Adventurer;
  isActive: boolean;
  disabled: boolean;
  onSelect: (id: number) => void;
}

export const HeroAvatarButton = memo(function HeroAvatarButton({
  hero,
  isActive,
  disabled,
  onSelect,
}: HeroAvatarButtonProps) {
  const sprite = getHeroSprite(hero);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(hero.id)}
      aria-label={`Выбрать: ${hero.name}`}
      aria-pressed={isActive}
      title={`${hero.name} (${formatCharacterClass(hero.character_class)})`}
      className={cn(
        'relative inline-flex items-center justify-center min-w-[44px] min-h-[44px] p-1 bg-[var(--bg-frame)] border-2 cursor-pointer transition-[border-color,transform] duration-[var(--duration-avatar)] ease-[var(--ease-snappy)]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-brass)]',
        'active:translate-y-[1px] disabled:opacity-50 disabled:cursor-not-allowed',
        isActive
          ? 'border-[var(--border-brass)] shadow-[2px_2px_0_var(--shadow-brass)]'
          : 'border-[var(--text-secondary)] opacity-75 hover:opacity-100 hover:border-[var(--border-brass-dark)]',
      )}
    >
      <img
        src={sprite.src}
        alt=""
        width={32}
        height={32}
        decoding="async"
        className="pixel-sprite block size-8 aspect-square object-cover"
      />
    </button>
  );
});
