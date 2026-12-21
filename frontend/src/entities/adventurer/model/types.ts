export type CharacterClass = 'fighter' | 'wizard' | 'rogue';

export interface Adventurer {
  id: number;
  name: string;
  character_class: CharacterClass;
  gold_pieces: number;
}

export interface LootRequest {
  idempotency_key: string;
  gold_earned: number;
}

export interface LootResult {
  status: 'credited';
  adventurer_id: number;
  gold_earned: number;
  gold_pieces: number;
}

export interface LootConfirmationView {
  result: LootResult;
  heroName: string;
}
