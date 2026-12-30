import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useDataStore } from '@/core/data/dataStore';
import { todayKey } from '@/core/domain/time';
import { MemoryLocalStore } from '@/core/storage/memoryStore';
import { SyncEngine } from '@/core/sync/SyncEngine';
import { useSyncStore } from '@/core/sync/syncStore';

import { MockBackend } from './mockBackend';

function taskData(title: string, plannedDate = todayKey()) {
  return {
    title,
    plannedDate,
    note: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

async function waitFor(
  predicate: () => boolean | Promise<boolean>,
  timeoutMs = 3000
) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('waitFor 超时');
}

describe('SyncEngine', () => {
  let local: MemoryLocalStore;
  let backend: MockBackend;
  let engine: SyncEngine;

  beforeEach(async () => {
    useDataStore.getState().clear();
    useSyncStore.setState({
      status: 'idle',
      pendingCount: 0,
      conflictsCount: 0,
      lastSyncedAt: null,
      error: null,
      realtimeStatus: 'connecting',
      diagnostics: null,
    });
    local = new MemoryLocalStore();
    backend = new MockBackend();
    engine = new SyncEngine({
      local,
      backend,
      userId: 'test-user',
      pollIntervalMs: 60_000,
    });
    await engine.start();
  });

  afterEach(async () => {
    await engine.stop().catch(() => undefined);
  });

  it('把本地新建任务推送到服务端并清空待同步队列', async () => {
    await engine.upsert('tasks', 'task-1', taskData('测试任务'));

    await waitFor(async () => {
      const outbox = await local.listOutbox();
      const document = await local.get('tasks', 'task-1');
      return outbox.length === 0 && document?.rev === 1;
    });

    expect(backend.documents.get('tasks\u0000task-1')?.data).toMatchObject({
      title: '测试任务',
    });
    expect(useDataStore.getState().documents.tasks?.['task-1']?.rev).toBe(1);
    expect(useSyncStore.getState().status).toBe('idle');
  });

  it('拉取并应用另一台设备的远端变更', async () => {
    await engine.upsert('tasks', 'task-1', taskData('原始任务'));
    await waitFor(async () => (await local.listOutbox()).length === 0);
    await waitFor(async () => (await local.get('tasks', 'task-1'))?.rev === 1);

    await backend.remoteUpsert('tasks', 'task-1', taskData('另一台设备修改'));
    await engine.syncNow();

    await waitFor(async () => {
      const document = await local.get('tasks', 'task-1');
      return document?.rev === 2 && (document.data as { title: string }).title === '另一台设备修改';
    });
  });

  it('把版本冲突保存进冲突记录，不静默覆盖用户改动', async () => {
    await engine.upsert('tasks', 'task-1', taskData('初始版本'));
    await waitFor(async () => (await local.get('tasks', 'task-1'))?.rev === 1);
    await waitFor(async () => (await local.listOutbox()).length === 0);

    await backend.remoteUpsert('tasks', 'task-1', taskData('服务器版本'));
    await engine.upsert('tasks', 'task-1', taskData('本地版本'));

    await waitFor(async () => (await local.listConflicts()).length === 1);

    const conflicts = await local.listConflicts();
    expect((conflicts[0].localData as { title: string }).title).toBe('本地版本');
    expect(conflicts[0].serverDoc?.rev).toBe(2);

    const document = await local.get('tasks', 'task-1');
    expect(document?.rev).toBe(2);
    expect((document?.data as { title: string }).title).toBe('服务器版本');
    expect(useSyncStore.getState().conflictsCount).toBe(1);
  });

  it('连续快速编辑同一文档时合并待上传记录并正确推进 base_rev', async () => {
    const local2 = new MemoryLocalStore();
    const backend2 = new MockBackend();
    const engine2 = new SyncEngine({
      local: local2,
      backend: backend2,
      userId: 'test-user',
      pollIntervalMs: 60_000,
    });
    await engine2.upsert('tasks', 'task-1', taskData('第一版'));
    await engine2.upsert('tasks', 'task-1', taskData('第二版'));
    await engine2.upsert('tasks', 'task-1', taskData('第三版'));

    const beforeStart = await local2.listOutbox();
    expect(beforeStart).toHaveLength(1);
    expect(beforeStart[0].op).toBe('upsert');
    expect(beforeStart[0].data).toMatchObject({ title: '第三版' });

    await engine2.start();
    await waitFor(async () => {
      const outbox = await local2.listOutbox();
      const document = await local2.get('tasks', 'task-1');
      return outbox.length === 0 && document?.rev === 1;
    });

    const remote = backend2.documents.get('tasks\u0000task-1');
    expect(remote?.rev).toBe(1);
    expect(remote?.data).toMatchObject({ title: '第三版' });
    await engine2.stop();
  });

  it('把多份文档的普通更新合并成一批上传', async () => {
    const local2 = new MemoryLocalStore();
    const backend2 = new MockBackend();
    const engine2 = new SyncEngine({
      local: local2,
      backend: backend2,
      userId: 'test-user',
      pollIntervalMs: 60_000,
    });
    await engine2.upsert('tasks', 'task-1', taskData('任务一'));
    await engine2.upsert('tasks', 'task-2', taskData('任务二'));
    await engine2.upsert('notes', 'note-1', { title: '笔记', content: '<p>内容</p>' });
    await engine2.start();

    await waitFor(async () => (await local2.listOutbox()).length === 0);
    expect(backend2.pushBatches).toContainEqual([
      'upsert:tasks:task-1',
      'upsert:tasks:task-2',
      'upsert:notes:note-1',
    ]);
    await engine2.stop();
  });

  it('计时操作优先，并先推送对应任务再开始计时', async () => {
    const local2 = new MemoryLocalStore();
    const backend2 = new MockBackend();
    const engine2 = new SyncEngine({
      local: local2,
      backend: backend2,
      userId: 'test-user',
      pollIntervalMs: 60_000,
    });
    await engine2.upsert('tasks', 'task-1', taskData('计时任务'));
    await engine2.upsert('notes', 'note-1', { title: '普通笔记', content: '<p>内容</p>' });
    await engine2.startTimer('task-1');
    await engine2.start();

    await waitFor(async () => {
      const outbox = await local2.listOutbox();
      const active = await local2.get('timer_active', 'current');
      return outbox.length === 0 && active?.rev === 1;
    });
    const taskPush = backend2.callLog.findIndex((entry) =>
      entry.startsWith('push:upsert:tasks:task-1')
    );
    const timerStart = backend2.callLog.indexOf('timer_start:task-1');
    const notePush = backend2.callLog.findIndex((entry) =>
      entry.startsWith('push:upsert:notes:note-1')
    );
    expect(taskPush).toBeGreaterThanOrEqual(0);
    expect(taskPush).toBeLessThan(timerStart);
    expect(timerStart).toBeLessThan(notePush);
    await engine2.stop();
  });

  it('实时连接状态同步到状态仓库', () => {
    expect(useSyncStore.getState().realtimeStatus).toBe('connected');
    backend.setRealtimeStatus('disconnected');
    expect(useSyncStore.getState().realtimeStatus).toBe('disconnected');
    backend.setRealtimeStatus('connected');
    expect(useSyncStore.getState().realtimeStatus).toBe('connected');
  });

  it('离线队列中的开始/结束计时可以完成同步', async () => {
    await engine.upsert('tasks', 'task-1', taskData('计时任务'));
    await waitFor(async () => {
      const outbox = await local.listOutbox();
      const document = await local.get('tasks', 'task-1');
      return outbox.length === 0 && document?.rev === 1;
    });

    await engine.startTimer('task-1');
    await waitFor(async () => {
      const active = await local.get('timer_active', 'current');
      return active?.rev === 1 && (await local.listOutbox()).length === 0;
    });

    await engine.stopTimer();
    await waitFor(async () => {
      const active = await local.get('timer_active', 'current');
      const sessions = await local.getAll('timer_sessions', true);
      const outbox = await local.listOutbox();
      return (
        outbox.length === 0 &&
        Boolean(active?.deletedAt) &&
        sessions.length === 1 &&
        sessions[0].rev === 1
      );
    });

    expect(backend.documents.get('timer_active\u0000current')?.deletedAt).toBeTruthy();
    const remoteSessions = [...backend.documents.values()].filter(
      (document) => document.collection === 'timer_sessions'
    );
    expect(remoteSessions).toHaveLength(1);
    expect(remoteSessions[0].data).toMatchObject({
      taskId: 'task-1',
      durationSeconds: expect.any(Number),
    });
  });

  it('结束计时会自动完成开始计时当天的任务，并支持手动取消完成', async () => {
    await engine.upsert('tasks', 'task-1', taskData('计时任务'));
    await engine.startTimer('task-1');
    await engine.stopTimer();

    const dateKey = todayKey();
    const completion = await local.get('task_completions', `task-1:${dateKey}`);
    expect(completion?.deletedAt).toBeNull();
    expect(completion?.data).toMatchObject({
      taskId: 'task-1',
      dateKey,
      completedAt: expect.any(String),
    });

    await engine.setTaskCompletion('task-1', dateKey, false);
    const cancelled = await local.get('task_completions', `task-1:${dateKey}`);
    expect(cancelled?.deletedAt).toBeTruthy();
  });
});
