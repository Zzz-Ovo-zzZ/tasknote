import NetInfo from '@react-native-community/netinfo';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/core/auth/SessionProvider';
import { useDataStore } from '@/core/data/dataStore';
import { createLocalStore } from '@/core/storage/localStore';
import { supabase } from '@/core/supabase';

import { SyncEngine } from './SyncEngine';
import { createSupabaseBackend } from './supabaseBackend';
import { useSyncStore } from './syncStore';

const SyncContext = createContext<SyncEngine | null>(null);

export function SyncProvider({ children }: PropsWithChildren) {
  const { user } = useSession();
  const [engine, setEngine] = useState<SyncEngine | null>(null);
  const engineRef = useRef<SyncEngine | null>(null);

  useEffect(() => {
    const userId = user?.id;
    if (!userId || !supabase) {
      engineRef.current = null;
      useDataStore.getState().clear();
      useSyncStore.getState().patch({
        status: 'idle',
        pendingCount: 0,
        conflictsCount: 0,
        lastSyncedAt: null,
        error: null,
        realtimeStatus: 'connecting',
        diagnostics: null,
      });
      return;
    }

    let cancelled = false;
    let localEngine: SyncEngine | null = null;
    useSyncStore.getState().patch({
      status: 'syncing',
      error: null,
    });

    void (async () => {
      const local = await createLocalStore();
      if (cancelled) {
        await local.close();
        return;
      }

      const backend = createSupabaseBackend(supabase, userId);
      localEngine = new SyncEngine({ local, backend, userId });
      engineRef.current = localEngine;
      setEngine(localEngine);

      await localEngine.start();
    })().catch((error: unknown) => {
      if (cancelled) return;
      useSyncStore.getState().patch({
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      });
    });

    const unsubscribeNetwork = NetInfo.addEventListener((state) => {
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      if (!online) {
        useSyncStore.getState().patch({ status: 'offline' });
        return;
      }
      if (engineRef.current) {
        useSyncStore.getState().patch({ status: 'idle' });
        engineRef.current.requestSync();
      }
    });

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') engineRef.current?.requestSync();
    });

    return () => {
      cancelled = true;
      unsubscribeNetwork();
      appStateSubscription.remove();
      const currentEngine = localEngine;
      engineRef.current = null;
      if (currentEngine) {
        void currentEngine.stop().catch(() => undefined);
      }
      useDataStore.getState().clear();
      useSyncStore.getState().patch({
        status: 'idle',
        pendingCount: 0,
        conflictsCount: 0,
        error: null,
        realtimeStatus: 'connecting',
        diagnostics: null,
      });
    };
  }, [user?.id]);

  return <SyncContext.Provider value={engine}>{children}</SyncContext.Provider>;
}

export function useSyncEngine() {
  return useContext(SyncContext);
}
