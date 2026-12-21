export type ApiErrorCode =
  | 'validation_error'
  | 'not_enough_gold'
  | 'balance_overflow'
  | 'cannot_read_magic'
  | 'adventurer_not_found'
  | 'item_not_found'
  | 'out_of_stock'
  | 'idempotency_conflict';

export interface ApiErrorBody {
  code: string;
  message?: string;
  field?: string;
}

export type CommandKind = 'order' | 'loot';

export type RequestSnapshot = Readonly<{
  kind: CommandKind;
  method: 'POST';
  path: string;
  bodyJson: string;
  idempotencyKey: string;
  meta?: Readonly<{
    itemName?: string;
    heroName?: string;
  }>;
}>;

export type PostExecutionOutcome =
  | { outcome: 'success'; status: number; data: unknown }
  | { outcome: 'business_error'; status: number; error: ApiErrorBody }
  | { outcome: 'uncertain'; reason: string };

export type ResourceStatus = 'loading' | 'ready' | 'error';

export interface ResourceRefreshResult {
  ok: boolean;
  stale: boolean;
  error?: string;
}
