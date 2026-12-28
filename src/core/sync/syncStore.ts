import { create } from 'zustand';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

type SyncState = {
  status: SyncStatus;
  pendingCount: number;
  conflictsCount: number;
  lastSyncedAt: string | null;
  error: string | null;
  patch: (next: Partial<Omit<SyncState, 'patch'>>) => void;
};

export const useSyncStore = create<SyncState>((set) => ({
  status: 'idle',
  pendingCount: 0,
  conflictsCount: 0,
  lastSyncedAt: null,
  error: null,
  patch: (next) => set(next),
}));
