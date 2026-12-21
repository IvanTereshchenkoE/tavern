import { formatCharacterClass } from './labels';
import type { Adventurer, CharacterClass } from './types';

export interface SpriteAsset {
  src: string;
  alt: string;
}

export const BEHOLDER_CREST_SPRITE: SpriteAsset = {
  src: '/sprites/beholder-crest.png',
  alt: 'Герб таверны «У Одноглазого Бехолдера»',
};

const HERO_SPRITES_BY_ID: Record<number, string> = {
  1: '/sprites/hero-1-borin.png',
  2: '/sprites/hero-2-mira.png',
  3: '/sprites/hero-3-lis.png',
};

const HERO_SPRITES_BY_CLASS: Record<CharacterClass, string> = {
  fighter: '/sprites/hero-1-borin.png',
  wizard: '/sprites/hero-2-mira.png',
  rogue: '/sprites/hero-3-lis.png',
};

export function getHeroSprite(
  hero: Pick<Adventurer, 'id' | 'name' | 'character_class'>,
): SpriteAsset {
  const src =
    HERO_SPRITES_BY_ID[hero.id] ?? HERO_SPRITES_BY_CLASS[hero.character_class];
  return {
    src,
    alt: `Портрет героя ${hero.name} (${formatCharacterClass(hero.character_class)})`,
  };
}
