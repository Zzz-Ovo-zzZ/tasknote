import { useDataStore } from '@/core/data/dataStore';
import { newId } from '@/core/domain/ids';
import {
  ACTIVE_TIMER_DOC_ID,
  activeTimerFromDocument,
  COLLECTIONS,
  taskCompletionDocId,
} from '@/core/domain/models';
import { dateKeyInTimeZone, nowIso, secondsBetween } from '@/core/domain/time';
import type { LocalDocument, LocalStore, OutboxMutation } from '@/core/storage/types';

import {
  remoteDocumentToLocal,
  type RemoteChange,
  type RemoteDocument,
  type SyncBackend,
  type SyncPushResult,
  type SyncRealtimeStatus,
} from './backend';
import { useSyncStore, type SyncDiagnostics, type SyncStatus } from './syncStore';

const META_CURSOR = 'syncCursor';
const META_OWNER = 'ownerId';
const NORMAL_BATCH_SIZE = 20;

function documentKey(collection: string, docId: string) {
  return `${collection}\u0000${docId}`;
}

function isNetworkError(message: string) {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('network') ||
    normalized.includes('fetch') ||
    normalized.includes('timeout') ||
    normalized.includes('offline')
  );
}

export class SyncEngine {
  private readonly local: LocalStore;
  private readonly backend: SyncBackend;
  private readonly userId: string;
  private readonly pollIntervalMs: number;
  private readonly fallbackPollIntervalMs: number;

  private started = false;
  private syncing = false;
  private syncRequested = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private unsubscribeRealtime: (() => void) | null = null;
  private realtimeStatus: SyncRealtimeStatus = 'connecting';
  private readonly inFlightMutationIds = new Set<string>();

  constructor(options: {
    local: LocalStore;
    backend: SyncBackend;
    userId: string;
    pollIntervalMs?: number;
    fallbackPollIntervalMs?: number;
  }) {
    this.local = options.local;
    this.backend = options.backend;
    this.userId = options.userId;
    this.pollIntervalMs = options.pollIntervalMs ?? 15_000;
    this.fallbackPollIntervalMs = options.fallbackPollIntervalMs ?? 5_000;
  }

  private setStatus(patch: {
    status?: SyncStatus;
    error?: string | null;
    lastSyncedAt?: string | null;
    realtimeStatus?: SyncRealtimeStatus;
    diagnostics?: SyncDiagnostics | null;
  }) {
    useSyncStore.getState().patch(patch);
  }

  private async refreshCounters() {
    const [outbox, conflicts] = await Promise.all([
      this.local.listOutbox(),
      this.local.listConflicts(),
    ]);
    useSyncStore.getState().patch({
      pendingCount: outbox.length,
      conflictsCount: conflicts.length,
    });
  }

  private async loadAllLocalDocuments() {
    const collections = await this.local.listCollections();
    const groups = await Promise.all(
      collections.map((collection) => this.local.getAll(collection, true))
    );
    return groups.flat();
  }

  private toLocal(remote: RemoteDocument, fallbackUpdatedAt?: string): LocalDocument {
    return remoteDocumentToLocal(remote, fallbackUpdatedAt ?? nowIso());
  }

  private schedulePoll() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (!this.started) return;
    const interval =
      this.realtimeStatus === 'connected'
        ? this.pollIntervalMs
        : this.fallbackPollIntervalMs;
    this.pollTimer = setInterval(() => {
      if (this.started) void this.syncNow();
    }, interval);
  }

  private handleRealtimeStatus(status: SyncRealtimeStatus) {
    const previous = this.realtimeStatus;
    this.realtimeStatus = status;
    this.setStatus({ realtimeStatus: status });
    if (!this.started) return;
    if ((previous === 'connected') !== (status === 'connected')) {
      this.schedulePoll();
      console.log(
        `[tasknote sync] realtime ${status}，兜底轮询调整为 ${
          status === 'connected' ? this.pollIntervalMs : this.fallbackPollIntervalMs
        }ms`
      );
    }
    if (status === 'connected' && previous !== 'connected') {
      this.requestSync();
    }
  }

  async start() {
    if (this.started) return;
    this.started = true;

    await this.local.init();

    const ownerId = await this.local.getMeta(META_OWNER);
    if (ownerId && ownerId !== this.userId) {
      await this.local.clearAll();
      useDataStore.getState().clear();
    }
    await this.local.setMeta(META_OWNER, this.userId);

    const localDocuments = await this.loadAllLocalDocuments();
    useDataStore.getState().setDocuments(localDocuments);
    await this.refreshCounters();

    this.realtimeStatus = 'connecting';
    this.setStatus({ realtimeStatus: 'connecting' });
    this.unsubscribeRealtime = this.backend.subscribe(
      () => {
        this.requestSync();
      },
      (status) => this.handleRealtimeStatus(status)
    );

    this.schedulePoll();

    await this.syncNow();
  }

  async stop() {
    this.started = false;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.inFlightMutationIds.clear();
    if (this.unsubscribeRealtime) {
      this.unsubscribeRealtime();
      this.unsubscribeRealtime = null;
    }
    await this.local.close();
  }

  requestSync() {
    if (!this.started) return;
    if (this.syncing) {
      this.syncRequested = true;
      return;
    }
    void this.syncNow();
  }

  async syncNow() {
    if (!this.started) return;
    if (this.syncing) {
      this.syncRequested = true;
      return;
    }

    this.syncing = true;
    this.setStatus({ status: 'syncing', error: null });
    const startedAtMs = Date.now();
    const startedAt = nowIso();
    let pullMs = 0;
    let pushMs = 0;
    let pullCount = 0;
    let pushCount = 0;
    let batchCount = 0;

    try {
      let phaseStarted = Date.now();
      pullCount += await this.pullRemote();
      pullMs += Date.now() - phaseStarted;
      phaseStarted = Date.now();
      const pushStats = await this.pushOutbox();
      pushCount += pushStats.count;
      batchCount += pushStats.batchCount;
      pushMs += Date.now() - phaseStarted;
      phaseStarted = Date.now();
      pullCount += await this.pullRemote();
      pullMs += Date.now() - phaseStarted;
      await this.refreshCounters();
      const diagnostics: SyncDiagnostics = {
        durationMs: Date.now() - startedAtMs,
        pullMs,
        pushMs,
        pullCount,
        pushCount,
        batchCount,
        startedAt,
      };
      this.setStatus({
        status: 'idle',
        error: null,
        lastSyncedAt: nowIso(),
        diagnostics,
      });
      console.log(
        `[tasknote sync] 完成 ${diagnostics.durationMs}ms：拉取${pullCount}条/${pullMs}ms，推送${pushCount}条/${pushMs}ms，批次${batchCount}`
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.refreshCounters().catch(() => undefined);
      this.setStatus({
        status: isNetworkError(message) ? 'offline' : 'error',
        error: message,
        diagnostics: {
          durationMs: Date.now() - startedAtMs,
          pullMs,
          pushMs,
          pullCount,
          pushCount,
          batchCount,
          startedAt,
        },
      });
      console.log(`[tasknote sync] 失败 ${Date.now() - startedAtMs}ms：${message}`);
    } finally {
      this.syncing = false;
      if (this.syncRequested) {
        this.syncRequested = false;
        void this.syncNow();
      }
    }
  }

  private async pullRemote(): Promise<number> {
    const cursorRaw = await this.local.getMeta(META_CURSOR);
    const cursor = cursorRaw === null ? null : Number(cursorRaw);

    if (cursor === null || !Number.isFinite(cursor)) {
      return this.applySnapshot();
    }

    const result = await this.backend.pull(cursor);
    if (result.requiresSnapshot) {
      return this.applySnapshot();
    }

    const applied = await this.applyChanges(result.changes);
    await this.local.setMeta(META_CURSOR, String(Math.max(cursor, result.cursor)));
    return applied;
  }

  private async applySnapshot(): Promise<number> {
    const snapshot = await this.backend.snapshot();
    const pending = await this.local.listOutbox();
    const pendingKeys = new Set(
      pending.map((mutation) => documentKey(mutation.collection, mutation.docId))
    );
    const remoteByKey = new Map(
      snapshot.documents.map((document) => [
        documentKey(document.collection, document.docId),
        document,
      ])
    );
    const localDocuments = await this.loadAllLocalDocuments();

    for (const localDocument of localDocuments) {
      const key = documentKey(localDocument.collection, localDocument.docId);
      // 本地回收站里的软删除记录要保留，不因快照里没有就删掉
      if (!remoteByKey.has(key) && !pendingKeys.has(key) && !localDocument.deletedAt) {
        await this.local.remove(localDocument.collection, localDocument.docId);
        useDataStore.getState().removeDocument(localDocument.collection, localDocument.docId);
      }
    }

    const updates: LocalDocument[] = [];
    for (const remote of snapshot.documents) {
      const key = documentKey(remote.collection, remote.docId);
      if (pendingKeys.has(key)) continue;
      updates.push(this.toLocal(remote));
    }
    if (updates.length > 0) {
      await this.local.putMany(updates);
      useDataStore.getState().applyDocuments(updates);
    }

    await this.local.setMeta(META_CURSOR, String(snapshot.cursor));
    return updates.length;
  }

  private async applyChanges(changes: RemoteChange[]): Promise<number> {
    if (changes.length === 0) return 0;
    const pending = await this.local.listOutbox();
    const pendingKeys = new Set(
      pending.map((mutation) => documentKey(mutation.collection, mutation.docId))
    );
    const updates: LocalDocument[] = [];

    for (const change of changes) {
      const key = documentKey(change.collection, change.docId);
      if (pendingKeys.has(key)) continue;

      const existing = await this.local.get(change.collection, change.docId);
      const updatedAt = change.occurredAt || nowIso();

      if (change.op === 'delete') {
        if (!existing) continue;
        updates.push({
          ...existing,
          rev: change.rev,
          deletedAt: change.occurredAt || nowIso(),
          updatedAt,
        });
      } else {
        updates.push({
          collection: change.collection,
          docId: change.docId,
          data: change.data ?? {},
          rev: change.rev,
          deletedAt: null,
          updatedAt,
        });
      }
    }

    if (updates.length > 0) {
      await this.local.putMany(updates);
      useDataStore.getState().applyDocuments(updates);
    }
    return updates.length;
  }

  private async pushOutbox(): Promise<{ count: number; batchCount: number }> {
    let count = 0;
    let batchCount = 0;

    while (this.started) {
      const outbox = await this.local.listOutbox();
      if (outbox.length === 0) break;

      // 计时开始/结束优先处理，但若对应任务还在待上传队列里，先把该任务推上去。
      const pendingTaskUpserts = outbox.filter(
        (mutation) =>
          mutation.op === 'upsert' &&
          mutation.collection === COLLECTIONS.tasks &&
          !this.inFlightMutationIds.has(mutation.mutationId)
      );
      const timerMutation = outbox.find(
        (mutation) =>
          (mutation.op === 'timer_start' || mutation.op === 'timer_stop') &&
          !this.inFlightMutationIds.has(mutation.mutationId)
      );
      if (timerMutation) {
        const timerTaskId = (timerMutation.data as { taskId?: string } | null)?.taskId;
        const prerequisite = timerTaskId
          ? pendingTaskUpserts.find((mutation) => mutation.docId === timerTaskId)
          : undefined;
        const prioritised = prerequisite ?? timerMutation;
        this.inFlightMutationIds.add(prioritised.mutationId);
        try {
          const result =
            prioritised === timerMutation
              ? await this.sendMutation(timerMutation)
              : await this.sendSingleMutation(prioritised);
          count += 1;
          if (result.status === 'error') {
            if (prioritised === timerMutation) {
              await this.handleTimerError(timerMutation, result);
              continue;
            }
            throw new Error(`同步失败：${result.code ?? '服务端返回错误'}`);
          }
          if (result.status === 'conflict') {
            await this.handleConflict(prioritised, result);
          } else {
            await this.applyApplied(prioritised, result);
          }
        } finally {
          this.inFlightMutationIds.delete(prioritised.mutationId);
        }
        continue;
      }

      const normal = outbox.filter(
        (mutation) =>
          (mutation.op === 'upsert' || mutation.op === 'delete') &&
          !this.inFlightMutationIds.has(mutation.mutationId)
      );
      if (normal.length === 0) break;

      const batch: OutboxMutation[] = [];
      const seenKeys = new Set<string>();
      for (const mutation of normal) {
        const key = documentKey(mutation.collection, mutation.docId);
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        batch.push(mutation);
        if (batch.length >= NORMAL_BATCH_SIZE) break;
      }

      for (const mutation of batch) this.inFlightMutationIds.add(mutation.mutationId);
      try {
        const response = await this.backend.push(batch);
        batchCount += 1;
        const resultById = new Map(
          response.results.map((result) => [result.mutationId, result])
        );
        for (const mutation of batch) {
          const result = resultById.get(mutation.mutationId);
          if (!result) throw new Error('同步服务没有返回结果');
          if (result.status === 'error') {
            throw new Error(`同步失败：${result.code ?? '服务端返回错误'}`);
          }
          count += 1;
          if (result.status === 'conflict') {
            await this.handleConflict(mutation, result);
          } else {
            await this.applyApplied(mutation, result);
          }
        }
      } finally {
        for (const mutation of batch) this.inFlightMutationIds.delete(mutation.mutationId);
      }
    }

    await this.refreshCounters();
    return { count, batchCount };
  }

  private async sendSingleMutation(mutation: OutboxMutation): Promise<SyncPushResult> {
    const response = await this.backend.push([mutation]);
    const result =
      response.results.find((item) => item.mutationId === mutation.mutationId) ??
      response.results[0];
    if (!result) throw new Error('同步服务没有返回结果');
    return result;
  }

  private async sendMutation(mutation: OutboxMutation): Promise<SyncPushResult> {
    if (mutation.op === 'timer_start') return this.backend.timerStart(mutation);
    if (mutation.op === 'timer_stop') return this.backend.timerStop(mutation);
    return this.sendSingleMutation(mutation);
  }

  private async remainingForDocument(collection: string, docId: string) {
    const outbox = await this.local.listOutbox();
    return outbox.filter(
      (mutation) => mutation.collection === collection && mutation.docId === docId
    );
  }

  private async applyApplied(mutation: OutboxMutation, result: SyncPushResult) {
    await this.local.removeOutbox(mutation.mutationId);

    if (mutation.op === 'timer_start') {
      const active = await this.local.get(COLLECTIONS.timerActive, ACTIVE_TIMER_DOC_ID);
      if (result.doc) {
        if (active) {
          const next: LocalDocument = {
            ...active,
            rev: result.doc.rev,
            updatedAt: nowIso(),
          };
          await this.local.put(next);
          useDataStore.getState().applyDocument(next);
        } else {
          const next = this.toLocal(result.doc);
          await this.local.put(next);
          useDataStore.getState().applyDocument(next);
        }
      }
      return;
    }

    if (mutation.op === 'timer_stop') {
      if (result.session) {
        const existing = await this.local.get(result.session.collection, result.session.docId);
        const next: LocalDocument = existing
          ? { ...existing, rev: result.session.rev, updatedAt: nowIso() }
          : this.toLocal(result.session);
        await this.local.put(next);
        useDataStore.getState().applyDocument(next);
      }
      // 如果用户在离线期间已经又启动了下一次计时，不能让旧的 stop 结果覆盖本地新一轮计时。
      const pending = await this.local.listOutbox();
      const hasLaterStart = pending.some((item) => item.op === 'timer_start');
      if (result.active && !hasLaterStart) {
        const next = this.toLocal(result.active);
        await this.local.put(next);
        useDataStore.getState().applyDocument(next);
      }
      return;
    }

    const remaining = await this.remainingForDocument(mutation.collection, mutation.docId);
    const localDocument = await this.local.get(mutation.collection, mutation.docId);
    const newRev = result.doc?.rev ?? result.rev;

    if (localDocument) {
      let next = { ...localDocument };
      if (result.doc && remaining.length === 0) {
        next = {
          ...this.toLocal(result.doc, localDocument.updatedAt),
        };
      } else if (newRev !== undefined) {
        next = { ...next, rev: newRev, updatedAt: nowIso() };
      }
      await this.local.put(next);
      useDataStore.getState().applyDocument(next);
    } else if (result.doc) {
      const next = this.toLocal(result.doc);
      await this.local.put(next);
      useDataStore.getState().applyDocument(next);
    }

    if (newRev !== undefined) {
      for (const pending of remaining) {
        await this.local.updateOutboxBaseRev(pending.mutationId, newRev);
      }
    }
  }

  private async handleConflict(mutation: OutboxMutation, result: SyncPushResult) {
    await this.local.removeOutbox(mutation.mutationId);
    const localDocument = await this.local.get(mutation.collection, mutation.docId);
    const localData = localDocument?.data ?? {};
    const serverDoc = result.doc ? this.toLocal(result.doc) : null;

    if (mutation.op === 'timer_start') {
      const localActive = activeTimerFromDocument(
        localDocument ?? {
          collection: COLLECTIONS.timerActive,
          docId: ACTIVE_TIMER_DOC_ID,
          data: {},
          rev: 0,
          deletedAt: null,
          updatedAt: nowIso(),
        }
      );
      if (localActive) {
        const pending = await this.local.listOutbox();
        for (const item of pending) {
          if (
            item.op === 'timer_stop' &&
            (item.data as { sessionId?: string } | null)?.sessionId === localActive.sessionId
          ) {
            await this.local.removeOutbox(item.mutationId);
            await this.local.remove(COLLECTIONS.timerSessions, item.docId);
            useDataStore.getState().removeDocument(COLLECTIONS.timerSessions, item.docId);
          }
        }
      }
      if (serverDoc) {
        await this.local.put(serverDoc);
        useDataStore.getState().applyDocument(serverDoc);
      }
      return;
    }

    if (mutation.op === 'timer_stop') {
      await this.local.remove(COLLECTIONS.timerSessions, mutation.docId);
      useDataStore.getState().removeDocument(COLLECTIONS.timerSessions, mutation.docId);
      if (serverDoc) {
        await this.local.put(serverDoc);
        useDataStore.getState().applyDocument(serverDoc);
      }
      return;
    }

    const remaining = await this.remainingForDocument(mutation.collection, mutation.docId);
    for (const item of remaining) {
      await this.local.removeOutbox(item.mutationId);
    }

    await this.local.addConflict({
      id: newId(),
      collection: mutation.collection,
      docId: mutation.docId,
      localData,
      serverDoc,
      createdAt: nowIso(),
    });

    if (serverDoc) {
      await this.local.put(serverDoc);
      useDataStore.getState().applyDocument(serverDoc);
    }
  }

  private async handleTimerError(mutation: OutboxMutation, result: SyncPushResult) {
    await this.local.removeOutbox(mutation.mutationId);
    if (mutation.op === 'timer_start') {
      await this.local.remove(COLLECTIONS.timerActive, ACTIVE_TIMER_DOC_ID);
      useDataStore.getState().removeDocument(COLLECTIONS.timerActive, ACTIVE_TIMER_DOC_ID);
    } else if (mutation.op === 'timer_stop') {
      await this.local.remove(COLLECTIONS.timerSessions, mutation.docId);
      useDataStore.getState().removeDocument(COLLECTIONS.timerSessions, mutation.docId);
    }
    useSyncStore.getState().patch({
      error: `计时同步失败：${result.code ?? '未知错误'}`,
    });
  }

  async listConflicts() {
    return this.local.listConflicts();
  }

  /**
   * 解决普通文档冲突：
   * - local：用冲突里保存的本地版本覆盖当前服务端版本；
   * - server：保留当前服务端版本。
   * 计时类冲突在到达这里之前已由计时专用逻辑处理，不会进入冲突列表。
   */
  async resolveConflict(conflictId: string, strategy: 'local' | 'server') {
    const conflict = (await this.local.listConflicts()).find((item) => item.id === conflictId);
    if (!conflict) return;

    if (strategy === 'local') {
      await this.local.removeConflict(conflictId);
      await this.upsert(conflict.collection, conflict.docId, conflict.localData);
      await this.refreshCounters();
      return;
    }

    if (conflict.serverDoc) {
      await this.local.put(conflict.serverDoc);
      useDataStore.getState().applyDocument(conflict.serverDoc);
    } else {
      await this.local.remove(conflict.collection, conflict.docId);
      useDataStore.getState().removeDocument(conflict.collection, conflict.docId);
    }
    await this.local.removeConflict(conflictId);
    await this.refreshCounters();
  }

  async upsert(collection: string, docId: string, data: unknown) {
    const existing = await this.local.get(collection, docId);
    const rev = existing?.rev ?? 0;
    const updatedAt = nowIso();
    const document: LocalDocument = {
      collection,
      docId,
      data,
      rev,
      deletedAt: null,
      updatedAt,
    };
    await this.local.put(document);
    useDataStore.getState().applyDocument(document);

    await this.enqueueDocumentMutation(collection, docId, 'upsert', data, rev, updatedAt);
    await this.refreshCounters();
    this.requestSync();
  }

  async removeDocument(collection: string, docId: string) {
    const existing = await this.local.get(collection, docId);
    if (!existing || existing.deletedAt) return;
    const updatedAt = nowIso();
    const document: LocalDocument = {
      ...existing,
      deletedAt: updatedAt,
      updatedAt,
    };
    await this.local.put(document);
    useDataStore.getState().applyDocument(document);

    await this.enqueueDocumentMutation(
      collection,
      docId,
      'delete',
      existing.data,
      existing.rev,
      updatedAt
    );
    await this.refreshCounters();
    this.requestSync();
  }

  /**
   * 普通文档写入入队：同文档连续修改合并为一条待同步记录，
   * 但已经进入当前上传请求的记录不能改动，只能追加新记录。
   */
  private async enqueueDocumentMutation(
    collection: string,
    docId: string,
    op: 'upsert' | 'delete',
    data: unknown,
    baseRev: number,
    createdAt: string
  ) {
    const pending = await this.remainingForDocument(collection, docId);
    const last = pending[pending.length - 1];
    if (
      last &&
      (last.op === 'upsert' || last.op === 'delete') &&
      !this.inFlightMutationIds.has(last.mutationId)
    ) {
      await this.local.replaceOutbox({
        ...last,
        op,
        data,
        createdAt,
      });
      return;
    }

    await this.local.enqueue({
      mutationId: newId(),
      collection,
      docId,
      op,
      baseRev,
      data,
      createdAt,
    });
  }

  async startTimer(taskId: string) {
    const existingActive = await this.local.get(
      COLLECTIONS.timerActive,
      ACTIVE_TIMER_DOC_ID
    );
    if (existingActive && !existingActive.deletedAt) {
      throw new Error('已有计时正在进行');
    }

    const startedAt = nowIso();
    const sessionId = newId();
    const data = { taskId, sessionId, startedAt };
    const rev = existingActive?.rev ?? 0;
    const activeDocument: LocalDocument = {
      collection: COLLECTIONS.timerActive,
      docId: ACTIVE_TIMER_DOC_ID,
      data,
      rev,
      deletedAt: null,
      updatedAt: startedAt,
    };
    await this.local.put(activeDocument);
    useDataStore.getState().applyDocument(activeDocument);

    await this.local.enqueue({
      mutationId: newId(),
      collection: COLLECTIONS.timerActive,
      docId: ACTIVE_TIMER_DOC_ID,
      op: 'timer_start',
      baseRev: 0,
      data,
      createdAt: startedAt,
    });
    await this.refreshCounters();
    this.requestSync();
    return { sessionId, startedAt };
  }

  async stopTimer() {
    const activeDocument = await this.local.get(
      COLLECTIONS.timerActive,
      ACTIVE_TIMER_DOC_ID
    );
    if (!activeDocument || activeDocument.deletedAt) {
      throw new Error('当前没有进行中的计时');
    }
    const active = activeTimerFromDocument(activeDocument);
    if (!active) throw new Error('计时数据无效');

    const endedAt = nowIso();
    const durationSeconds = secondsBetween(active.startedAt, endedAt);
    const sessionData = {
      taskId: active.taskId,
      startedAt: active.startedAt,
      endedAt,
      durationSeconds,
    };

    const sessionDocument: LocalDocument = {
      collection: COLLECTIONS.timerSessions,
      docId: active.sessionId,
      data: sessionData,
      rev: 0,
      deletedAt: null,
      updatedAt: endedAt,
    };
    const deletedActive: LocalDocument = {
      ...activeDocument,
      deletedAt: endedAt,
      updatedAt: endedAt,
    };

    await this.local.putMany([sessionDocument, deletedActive]);
    useDataStore.getState().applyDocuments([sessionDocument, deletedActive]);

    await this.local.enqueue({
      mutationId: newId(),
      collection: COLLECTIONS.timerSessions,
      docId: active.sessionId,
      op: 'timer_stop',
      baseRev: 0,
      data: { ...sessionData, sessionId: active.sessionId },
      createdAt: endedAt,
    });
    // 结束计时后自动完成开始计时那天的任务；用户仍可手动取消完成。
    await this.setTaskCompletion(
      active.taskId,
      dateKeyInTimeZone(active.startedAt),
      true
    );
    await this.refreshCounters();
    this.requestSync();
    return { sessionId: active.sessionId, ...sessionData };
  }

  async setTaskCompletion(taskId: string, dateKey: string, completed: boolean) {
    const docId = taskCompletionDocId(taskId, dateKey);
    if (completed) {
      await this.upsert(COLLECTIONS.taskCompletions, docId, {
        taskId,
        dateKey,
        completedAt: nowIso(),
      });
      return;
    }
    await this.removeDocument(COLLECTIONS.taskCompletions, docId);
  }
}
