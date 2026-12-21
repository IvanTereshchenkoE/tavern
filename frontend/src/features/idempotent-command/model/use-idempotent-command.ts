import { useCallback, useEffect, useRef, useState } from 'react';
import {
  executePostSnapshot,
  type ApiErrorBody,
  type CommandKind,
  type RequestSnapshot,
} from '@/shared/api';

export type { CommandKind, RequestSnapshot } from '@/shared/api';

export type CommandStatus =
  | 'idle'
  | 'submitting'
  | 'unknown_outcome'
  | 'confirmed_refresh_failed';

export interface SubmitNewCommandParams {
  kind: CommandKind;
  path: string;
  payload: Record<string, unknown>;
  meta?: {
    itemName?: string;
    heroName?: string;
  };
}

export interface UseIdempotentCommandOptions {
  timeoutMs?: number;
  generateIdempotencyKey?: () => string;
  validateSuccessData?: (data: unknown, snapshot: RequestSnapshot) => boolean;
  onSuccess: (data: unknown, snapshot: RequestSnapshot) => void;
  onBusinessError: (error: ApiErrorBody, snapshot: RequestSnapshot) => void;
  onUncertain?: (reason: string, snapshot: RequestSnapshot) => void;
  refreshAfterSuccess: (kind: CommandKind) => Promise<boolean>;
  refreshAfterCancel: (kind: CommandKind) => Promise<void>;
}

export interface UseIdempotentCommandResult {
  status: CommandStatus;
  activeKind: CommandKind | null;
  pendingSnapshot: RequestSnapshot | null;
  uncertainReason: string | null;
  isBusy: boolean;
  isRefreshing: boolean;
  submitNew: (params: SubmitNewCommandParams) => Promise<boolean>;
  retryPending: () => Promise<void>;
  cancelPending: () => void;
  retryRefresh: () => Promise<void>;
}

function defaultGenerateIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function useIdempotentCommand(
  options: UseIdempotentCommandOptions,
): UseIdempotentCommandResult {
  const [status, setStatus] = useState<CommandStatus>('idle');
  const [activeKind, setActiveKind] = useState<CommandKind | null>(null);
  const [pendingSnapshot, setPendingSnapshot] =
    useState<RequestSnapshot | null>(null);
  const [uncertainReason, setUncertainReason] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const inFlightRef = useRef<boolean>(false);
  const statusRef = useRef<CommandStatus>('idle');
  const pendingSnapshotRef = useRef<RequestSnapshot | null>(null);
  const confirmedKindRef = useRef<CommandKind | null>(null);
  const mountedRef = useRef<boolean>(true);
  const optionsRef = useRef<UseIdempotentCommandOptions>(options);
  optionsRef.current = options;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runPostSnapshot = useCallback(async (snapshot: RequestSnapshot) => {
    try {
      const outcome = await executePostSnapshot(
        snapshot,
        optionsRef.current.timeoutMs,
      );

      if (!mountedRef.current) {
        return;
      }

      if (outcome.outcome === 'success') {
        const validator = optionsRef.current.validateSuccessData;
        if (validator && !validator(outcome.data, snapshot)) {
          const invalidReason =
            'Сервер вернул неполный ответ. Результат операции неизвестен.';
          optionsRef.current.onUncertain?.(invalidReason, snapshot);
          statusRef.current = 'unknown_outcome';
          setStatus('unknown_outcome');
          setUncertainReason(invalidReason);
          return;
        }

        // POST confirmed: clear pending snapshot permanently so it can never be re-sent.
        pendingSnapshotRef.current = null;
        setPendingSnapshot(null);
        setUncertainReason(null);

        optionsRef.current.onSuccess(outcome.data, snapshot);

        let refreshed = false;
        try {
          refreshed = await optionsRef.current.refreshAfterSuccess(
            snapshot.kind,
          );
        } catch {
          refreshed = false;
        }

        if (!mountedRef.current) {
          return;
        }

        if (refreshed) {
          confirmedKindRef.current = null;
          statusRef.current = 'idle';
          setStatus('idle');
          setActiveKind(null);
        } else {
          confirmedKindRef.current = snapshot.kind;
          statusRef.current = 'confirmed_refresh_failed';
          setStatus('confirmed_refresh_failed');
        }
        return;
      }

      if (outcome.outcome === 'business_error') {
        pendingSnapshotRef.current = null;
        setPendingSnapshot(null);
        setUncertainReason(null);
        confirmedKindRef.current = null;

        optionsRef.current.onBusinessError(outcome.error, snapshot);

        statusRef.current = 'idle';
        setStatus('idle');
        setActiveKind(null);
        return;
      }

      // Uncertain outcome: keep pendingSnapshot immutable for safe manual retry.
      optionsRef.current.onUncertain?.(outcome.reason, snapshot);
      statusRef.current = 'unknown_outcome';
      setStatus('unknown_outcome');
      setUncertainReason(outcome.reason);
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  const submitNew = useCallback(
    async (params: SubmitNewCommandParams): Promise<boolean> => {
      if (inFlightRef.current || statusRef.current !== 'idle') {
        return false;
      }

      // Synchronous lock + snapshot creation BEFORE the first await.
      inFlightRef.current = true;
      statusRef.current = 'submitting';

      const generateKey =
        optionsRef.current.generateIdempotencyKey ??
        defaultGenerateIdempotencyKey;
      const idempotencyKey = generateKey();
      const bodyJson = JSON.stringify({
        idempotency_key: idempotencyKey,
        ...params.payload,
      });

      const snapshot: RequestSnapshot = Object.freeze({
        kind: params.kind,
        method: 'POST' as const,
        path: params.path,
        bodyJson,
        idempotencyKey,
        ...(params.meta ? { meta: Object.freeze({ ...params.meta }) } : {}),
      });

      pendingSnapshotRef.current = snapshot;
      confirmedKindRef.current = null;
      setPendingSnapshot(snapshot);
      setActiveKind(snapshot.kind);
      setUncertainReason(null);
      setStatus('submitting');

      await runPostSnapshot(snapshot);
      return true;
    },
    [runPostSnapshot],
  );

  const retryPending = useCallback(async (): Promise<void> => {
    if (inFlightRef.current || statusRef.current !== 'unknown_outcome') {
      return;
    }

    const snapshot = pendingSnapshotRef.current;
    if (!snapshot) {
      return;
    }

    inFlightRef.current = true;
    statusRef.current = 'submitting';
    setStatus('submitting');
    setUncertainReason(null);

    await runPostSnapshot(snapshot);
  }, [runPostSnapshot]);

  const cancelPending = useCallback((): void => {
    if (inFlightRef.current || statusRef.current !== 'unknown_outcome') {
      return;
    }

    const kind = pendingSnapshotRef.current?.kind ?? 'order';
    pendingSnapshotRef.current = null;
    confirmedKindRef.current = null;
    statusRef.current = 'idle';

    setPendingSnapshot(null);
    setUncertainReason(null);
    setStatus('idle');
    setActiveKind(null);

    void optionsRef.current.refreshAfterCancel(kind);
  }, []);

  const retryRefresh = useCallback(async (): Promise<void> => {
    if (
      inFlightRef.current ||
      statusRef.current !== 'confirmed_refresh_failed'
    ) {
      return;
    }

    inFlightRef.current = true;
    setIsRefreshing(true);

    try {
      const kind = confirmedKindRef.current ?? 'order';
      let refreshed = false;
      try {
        refreshed = await optionsRef.current.refreshAfterSuccess(kind);
      } catch {
        refreshed = false;
      }

      if (!mountedRef.current) {
        return;
      }

      if (refreshed) {
        confirmedKindRef.current = null;
        statusRef.current = 'idle';
        setStatus('idle');
        setActiveKind(null);
      }
    } finally {
      if (mountedRef.current) {
        setIsRefreshing(false);
      }
      inFlightRef.current = false;
    }
  }, []);

  return {
    status,
    activeKind,
    pendingSnapshot,
    uncertainReason,
    isBusy: status !== 'idle',
    isRefreshing,
    submitNew,
    retryPending,
    cancelPending,
    retryRefresh,
  };
}
