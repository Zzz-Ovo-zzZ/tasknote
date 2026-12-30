import type { SupabaseClient } from '@supabase/supabase-js';

import type { OutboxMutation } from '@/core/storage/types';

import type {
  RemoteChange,
  RemoteDocument,
  SyncBackend,
  SyncPushResponse,
  SyncPushResult,
  SyncPullResult,
  SyncSnapshotResult,
  SyncRealtimeStatus,
  TimerRpcResult,
} from './backend';

type RpcDocument = {
  collection: string;
  doc_id: string;
  data: unknown;
  rev: number;
  deleted_at: string | null;
};

type RpcChange = {
  seq: number;
  collection: string;
  doc_id: string;
  rev: number;
  op: 'upsert' | 'delete';
  data: unknown;
  occurred_at: string;
};

type RpcPushMutation = {
  mutation_id: string;
  collection: string;
  doc_id: string;
  op: 'upsert' | 'delete';
  base_rev: number;
  data: unknown;
};

function mapDocument(doc: RpcDocument): RemoteDocument {
  return {
    collection: doc.collection,
    docId: doc.doc_id,
    data: doc.data,
    rev: doc.rev,
    deletedAt: doc.deleted_at,
  };
}

function mapPushResult(result: Record<string, unknown>): SyncPushResult {
  const status = result.status as SyncPushResult['status'];
  return {
    mutationId: String(result.mutation_id ?? ''),
    status,
    doc: result.doc ? mapDocument(result.doc as RpcDocument) : result.doc === null ? null : undefined,
    rev: typeof result.rev === 'number' ? result.rev : undefined,
    deleted: typeof result.deleted === 'boolean' ? result.deleted : undefined,
    code: typeof result.code === 'string' ? result.code : undefined,
    session: result.session ? mapDocument(result.session as RpcDocument) : undefined,
    active: result.active ? mapDocument(result.active as RpcDocument) : undefined,
  };
}

export function createSupabaseBackend(
  client: SupabaseClient,
  userId: string
): SyncBackend {
  const call = async <T>(name: string, args?: Record<string, unknown>): Promise<T> => {
    const { data, error } = await client.rpc(name, args ?? {});
    if (error) throw new Error(`${name} 失败：${error.message}`);
    return data as T;
  };

  return {
    async pull(since: number): Promise<SyncPullResult> {
      const data = await call<{ cursor: number; changes: RpcChange[]; requiresSnapshot?: boolean }>(
        'sync_pull',
        { p_since: since }
      );
      return {
        cursor: data.cursor,
        requiresSnapshot: data.requiresSnapshot,
        changes: (data.changes ?? []).map<RemoteChange>((change) => ({
          seq: change.seq,
          collection: change.collection,
          docId: change.doc_id,
          rev: change.rev,
          op: change.op,
          data: change.data,
          occurredAt: change.occurred_at,
        })),
      };
    },

    async snapshot(): Promise<SyncSnapshotResult> {
      const data = await call<{ cursor: number; documents: RpcDocument[] }>('sync_snapshot');
      return {
        cursor: data.cursor,
        documents: (data.documents ?? []).map(mapDocument),
      };
    },

    async push(mutations: OutboxMutation[]): Promise<SyncPushResponse> {
      const payload: RpcPushMutation[] = mutations
        .filter((mutation) => mutation.op === 'upsert' || mutation.op === 'delete')
        .map((mutation) => ({
          mutation_id: mutation.mutationId,
          collection: mutation.collection,
          doc_id: mutation.docId,
          op: mutation.op as 'upsert' | 'delete',
          base_rev: mutation.baseRev,
          data: mutation.data,
        }));
      const data = await call<{ results: Record<string, unknown>[]; cursor: number }>('sync_push', {
        p_mutations: payload,
      });
      return {
        cursor: data.cursor,
        results: (data.results ?? []).map(mapPushResult),
      };
    },

    async timerStart(mutation: OutboxMutation): Promise<TimerRpcResult> {
      const data = mutation.data as {
        taskId?: string;
        sessionId?: string;
        startedAt?: string;
      };
      const result = await call<Record<string, unknown>>('timer_start', {
        p_task_id: data.taskId,
        p_session_id: data.sessionId,
        p_started_at: data.startedAt,
        p_mutation_id: mutation.mutationId,
      });
      return mapPushResult({ ...result, mutation_id: mutation.mutationId });
    },

    async timerStop(mutation: OutboxMutation): Promise<TimerRpcResult> {
      const data = mutation.data as {
        taskId?: string;
        sessionId?: string;
        endedAt?: string;
      };
      const result = await call<Record<string, unknown>>('timer_stop', {
        p_task_id: data.taskId,
        p_session_id: data.sessionId,
        p_ended_at: data.endedAt,
        p_mutation_id: mutation.mutationId,
      });
      return mapPushResult({ ...result, mutation_id: mutation.mutationId });
    },

    subscribe(
      onChange: () => void,
      onStatus?: (status: SyncRealtimeStatus) => void
    ) {
      const channel = client
        .channel(`tasknote-change-log-${userId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'change_log',
            filter: `user_id=eq.${userId}`,
          },
          () => onChange()
        )
        .subscribe((status) => {
          if (__DEV__) {
            console.log(`[tasknote realtime] ${status}`);
          }
          if (status === 'SUBSCRIBED') onStatus?.('connected');
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onStatus?.('error');
          else if (status === 'CLOSED') onStatus?.('disconnected');
          else onStatus?.('connecting');
          // 订阅刚建立时拉一次，避免登录后到通道就绪之间的时间窗漏掉变更。
          if (status === 'SUBSCRIBED') onChange();
        });
      return () => {
        void client.removeChannel(channel);
      };
    },
  };
}
