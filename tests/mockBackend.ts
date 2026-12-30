import { newId } from '@/core/domain/ids';
import { nowIso, secondsBetween } from '@/core/domain/time';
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
} from '@/core/sync/backend';

const ACTIVE = 'current';

function keyOf(collection: string, docId: string) {
  return `${collection}\u0000${docId}`;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

/** 服务端行为的内存模拟，只用于单元测试。 */
export class MockBackend implements SyncBackend {
  readonly documents = new Map<string, RemoteDocument>();
  readonly changes: RemoteChange[] = [];
  readonly pushBatches: string[][] = [];
  readonly callLog: string[] = [];
  private readonly results = new Map<string, SyncPushResult>();
  private seq = 0;
  private realtimeStatusListener?: (status: SyncRealtimeStatus) => void;

  private getDocument(collection: string, docId: string) {
    return this.documents.get(keyOf(collection, docId));
  }

  private putDocument(collection: string, docId: string, data: unknown, rev: number, deletedAt: string | null = null) {
    const document: RemoteDocument = {
      collection,
      docId,
      data: clone(data),
      rev,
      deletedAt,
      updatedAt: nowIso(),
    };
    this.documents.set(keyOf(collection, docId), document);
    return document;
  }

  private appendChange(
    op: 'upsert' | 'delete',
    collection: string,
    docId: string,
    rev: number,
    data: unknown
  ) {
    this.seq += 1;
    this.changes.push({
      seq: this.seq,
      collection,
      docId,
      rev,
      op,
      data: op === 'delete' ? null : clone(data),
      occurredAt: nowIso(),
    });
  }

  private remember(mutationId: string, result: SyncPushResult) {
    if (!mutationId) return result;
    this.results.set(mutationId, result);
    return result;
  }

  async pull(since: number): Promise<SyncPullResult> {
    return {
      cursor: this.seq,
      changes: this.changes
        .filter((change) => change.seq > since)
        .map((change) => ({ ...change, data: change.data === null ? null : clone(change.data) })),
    };
  }

  async snapshot(): Promise<SyncSnapshotResult> {
    return {
      cursor: this.seq,
      documents: [...this.documents.values()]
        .filter((document) => !document.deletedAt)
        .map((document) => ({ ...document, data: clone(document.data) })),
    };
  }

  private applyGeneric(mutation: OutboxMutation): SyncPushResult {
    const existing = this.getDocument(mutation.collection, mutation.docId);
    const newRev = (existing?.rev ?? 0) + 1;

    if (mutation.op === 'delete') {
      if (!existing) {
        return { mutationId: mutation.mutationId, status: 'applied', deleted: true };
      }
      if (mutation.baseRev !== existing.rev) {
        return {
          mutationId: mutation.mutationId,
          status: 'conflict',
          doc: { ...existing, data: clone(existing.data) },
        };
      }
      const doc = this.putDocument(mutation.collection, mutation.docId, existing.data, newRev, nowIso());
      this.appendChange('delete', mutation.collection, mutation.docId, newRev, null);
      return { mutationId: mutation.mutationId, status: 'applied', rev: doc.rev };
    }

    if (mutation.baseRev !== (existing?.rev ?? 0)) {
      return {
        mutationId: mutation.mutationId,
        status: 'conflict',
        doc: existing ? { ...existing, data: clone(existing.data) } : null,
      };
    }

    const doc = this.putDocument(mutation.collection, mutation.docId, mutation.data, newRev);
    this.appendChange('upsert', mutation.collection, mutation.docId, newRev, doc.data);
    return {
      mutationId: mutation.mutationId,
      status: 'applied',
      doc: { ...doc, data: clone(doc.data) },
    };
  }

  async push(mutations: OutboxMutation[]): Promise<SyncPushResponse> {
    this.pushBatches.push(
      mutations.map((mutation) => `${mutation.op}:${mutation.collection}:${mutation.docId}`)
    );
    this.callLog.push(
      `push:${mutations
        .map((mutation) => `${mutation.op}:${mutation.collection}:${mutation.docId}`)
        .join(',')}`
    );
    const results: SyncPushResult[] = [];
    for (const mutation of mutations) {
      const stored = this.results.get(mutation.mutationId);
      if (stored) {
        results.push(clone(stored));
        continue;
      }
      const result = this.remember(mutation.mutationId, this.applyGeneric(mutation));
      results.push(clone(result));
    }
    return { results, cursor: this.seq };
  }

  async timerStart(mutation: OutboxMutation): Promise<TimerRpcResult> {
    this.callLog.push(`timer_start:${(mutation.data as { taskId?: string } | null)?.taskId ?? ''}`);
    const stored = this.results.get(mutation.mutationId);
    if (stored) return clone(stored);

    const data = mutation.data as { taskId: string; sessionId: string; startedAt: string };
    const task = this.getDocument('tasks', data.taskId);
    if (!task || task.deletedAt) {
      return this.remember(mutation.mutationId, {
        mutationId: mutation.mutationId,
        status: 'error',
        code: 'task_not_found',
      });
    }

    const active = this.getDocument('timer_active', ACTIVE);
    if (active && !active.deletedAt) {
      return this.remember(mutation.mutationId, {
        mutationId: mutation.mutationId,
        status: 'conflict',
        code: 'timer_already_running',
        doc: { ...active, data: clone(active.data) },
      });
    }

    const next = this.putDocument(
      'timer_active',
      ACTIVE,
      { taskId: data.taskId, sessionId: data.sessionId, startedAt: data.startedAt },
      (active?.rev ?? 0) + 1
    );
    this.appendChange('upsert', 'timer_active', ACTIVE, next.rev, next.data);
    return this.remember(mutation.mutationId, {
      mutationId: mutation.mutationId,
      status: 'applied',
      doc: { ...next, data: clone(next.data) },
    });
  }

  async timerStop(mutation: OutboxMutation): Promise<TimerRpcResult> {
    this.callLog.push(`timer_stop:${(mutation.data as { taskId?: string } | null)?.taskId ?? ''}`);
    const stored = this.results.get(mutation.mutationId);
    if (stored) return clone(stored);

    const active = this.getDocument('timer_active', ACTIVE);
    if (!active || active.deletedAt) {
      return this.remember(mutation.mutationId, {
        mutationId: mutation.mutationId,
        status: 'error',
        code: 'no_active_timer',
      });
    }
    const activeData = active.data as {
      taskId: string;
      sessionId: string;
      startedAt: string;
    };
    const data = mutation.data as { taskId: string; endedAt: string };
    if (activeData.taskId !== data.taskId) {
      return this.remember(mutation.mutationId, {
        mutationId: mutation.mutationId,
        status: 'conflict',
        code: 'active_timer_different_task',
        doc: { ...active, data: clone(active.data) },
      });
    }

    const endedAt = new Date(data.endedAt).toISOString();
    const durationSeconds = secondsBetween(activeData.startedAt, endedAt);
    const session = this.putDocument(
      'timer_sessions',
      activeData.sessionId,
      {
        taskId: activeData.taskId,
        startedAt: activeData.startedAt,
        endedAt,
        durationSeconds,
      },
      1
    );
    this.appendChange('upsert', 'timer_sessions', session.docId, session.rev, session.data);

    const deletedActive = this.putDocument(
      'timer_active',
      ACTIVE,
      activeData,
      active.rev + 1,
      nowIso()
    );
    this.appendChange('delete', 'timer_active', ACTIVE, deletedActive.rev, null);

    return this.remember(mutation.mutationId, {
      mutationId: mutation.mutationId,
      status: 'applied',
      session: { ...session, data: clone(session.data) },
      active: { ...deletedActive, data: clone(deletedActive.data) },
    });
  }

  subscribe(_onChange: () => void, onStatus?: (status: SyncRealtimeStatus) => void) {
    this.realtimeStatusListener = onStatus;
    onStatus?.('connected');
    return () => {
      if (this.realtimeStatusListener === onStatus) this.realtimeStatusListener = undefined;
    };
  }

  setRealtimeStatus(status: SyncRealtimeStatus) {
    this.realtimeStatusListener?.(status);
  }

  /** 测试辅助：模拟另一台设备直接写服务端。 */
  async remoteUpsert(collection: string, docId: string, data: unknown) {
    const current = this.getDocument(collection, docId);
    return this.push([
      {
        mutationId: newId(),
        collection,
        docId,
        op: 'upsert',
        baseRev: current?.rev ?? 0,
        data,
        createdAt: nowIso(),
      },
    ]);
  }
}
