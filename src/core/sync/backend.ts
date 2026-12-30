import type { LocalDocument, OutboxMutation } from '@/core/storage/types';

export type RemoteDocument = {
  collection: string;
  docId: string;
  data: unknown;
  rev: number;
  deletedAt: string | null;
  updatedAt?: string;
};

export type RemoteChange = {
  seq: number;
  collection: string;
  docId: string;
  rev: number;
  op: 'upsert' | 'delete';
  data: unknown;
  occurredAt: string;
};

export type SyncPullResult = {
  cursor: number;
  changes: RemoteChange[];
  requiresSnapshot?: boolean;
};

export type SyncSnapshotResult = {
  cursor: number;
  documents: RemoteDocument[];
};

export type SyncPushResult = {
  mutationId: string;
  status: 'applied' | 'conflict' | 'error';
  doc?: RemoteDocument | null;
  rev?: number;
  deleted?: boolean;
  code?: string;
  session?: RemoteDocument;
  active?: RemoteDocument;
};

export type SyncPushResponse = {
  results: SyncPushResult[];
  cursor: number;
};

export type TimerRpcResult = SyncPushResult;

export type SyncRealtimeStatus = 'connected' | 'connecting' | 'disconnected' | 'error';

export type SyncBackend = {
  pull(since: number): Promise<SyncPullResult>;
  snapshot(): Promise<SyncSnapshotResult>;
  push(mutations: OutboxMutation[]): Promise<SyncPushResponse>;
  timerStart(mutation: OutboxMutation): Promise<TimerRpcResult>;
  timerStop(mutation: OutboxMutation): Promise<TimerRpcResult>;
  subscribe(
    onChange: () => void,
    onStatus?: (status: SyncRealtimeStatus) => void
  ): () => void;
};

export type SyncMutationInput = Pick<
  OutboxMutation,
  'mutationId' | 'collection' | 'docId' | 'op' | 'baseRev' | 'data'
>;

export function remoteDocumentToLocal(
  remote: RemoteDocument,
  fallbackUpdatedAt = new Date().toISOString()
): LocalDocument {
  return {
    collection: remote.collection,
    docId: remote.docId,
    data: remote.data,
    rev: remote.rev,
    deletedAt: remote.deletedAt,
    updatedAt: remote.updatedAt ?? fallbackUpdatedAt,
  };
}
