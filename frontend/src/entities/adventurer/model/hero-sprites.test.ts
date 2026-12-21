import { describe, expect, it } from 'vitest';
import { BEHOLDER_CREST_SPRITE, getHeroSprite } from './hero-sprites';

describe('sprites', () => {
  it('возвращает спрайты по id для демо-героев', () => {
    expect(
      getHeroSprite({ id: 1, name: 'Борин', character_class: 'fighter' }),
    ).toEqual({
      src: '/sprites/hero-1-borin.png',
      alt: 'Портрет героя Борин (Воин)',
    });
    expect(
      getHeroSprite({ id: 2, name: 'Мира', character_class: 'wizard' }),
    ).toEqual({
      src: '/sprites/hero-2-mira.png',
      alt: 'Портрет героя Мира (Маг)',
    });
    expect(
      getHeroSprite({ id: 3, name: 'Лис', character_class: 'rogue' }),
    ).toEqual({
      src: '/sprites/hero-3-lis.png',
      alt: 'Портрет героя Лис (Плут)',
    });
  });

  it('использует fallback по character_class для неизвестного id', () => {
    expect(
      getHeroSprite({ id: 99, name: 'Элара', character_class: 'wizard' }).src,
    ).toBe('/sprites/hero-2-mira.png');
    expect(
      getHeroSprite({ id: 100, name: 'Тарг', character_class: 'fighter' }).src,
    ).toBe('/sprites/hero-1-borin.png');
    expect(
      getHeroSprite({ id: 101, name: 'Кай', character_class: 'rogue' }).src,
    ).toBe('/sprites/hero-3-lis.png');
  });

  it('экспортирует герб Бехолдера', () => {
    expect(BEHOLDER_CREST_SPRITE.src).toBe('/sprites/beholder-crest.png');
    expect(BEHOLDER_CREST_SPRITE.alt).toContain('Одноглазого Бехолдера');
  });
});
