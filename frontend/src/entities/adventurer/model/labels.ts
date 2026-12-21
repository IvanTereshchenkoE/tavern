import type { CharacterClass } from './types';

export const CHARACTER_CLASS_LABELS: Record<CharacterClass, string> = {
  fighter: 'Воин',
  wizard: 'Маг',
  rogue: 'Плут',
};

export function formatCharacterClass(characterClass: CharacterClass): string {
  return CHARACTER_CLASS_LABELS[characterClass];
}
