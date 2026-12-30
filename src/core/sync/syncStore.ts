import { create } from 'zustand';

import type { SyncRealtimeStatus } from './backend';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

export type SyncDiagnostics = {
  durationMs: number;
  pullMs: number;
  pushMs: number;
  pullCount: number;
  pushCount: number;
  batchCount: number;
  startedAt: string;
};

type SyncState = {
  status: SyncStatus;
  pendingCount: number;
  conflictsCount: number;
  lastSyncedAt: string | null;
  error: string | null;
  realtimeStatus: SyncRealtimeStatus;
  diagnostics: SyncDiagnostics | null;
  patch: (next: Partial<Omit<SyncState, 'patch'>>) => void;
};

export const useSyncStore = create<SyncState>((set) => ({
  status: 'idle',
  pendingCount: 0,
  conflictsCount: 0,
  lastSyncedAt: null,
  error: null,
  realtimeStatus: 'connecting',
  diagnostics: null,
  patch: (next) => set(next),
}));
