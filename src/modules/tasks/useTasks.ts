import { useMemo } from 'react';

import { useCollectionDocuments } from '@/core/data/dataStore';
import {
  ACTIVE_TIMER_DOC_ID,
  COLLECTIONS,
  activeTimerFromDocument,
  sessionFromDocument,
  taskFromDocument,
  type Task,
  type TimerActive,
  type TimerSession,
} from '@/core/domain/models';
import { dateKeyInTimeZone, todayKey } from '@/core/domain/time';

export function useTasksForDate(dateKey: string) {
  const documents = useCollectionDocuments(COLLECTIONS.tasks);
  return useMemo(
    () =>
      Object.values(documents)
        .filter((document) => !document.deletedAt)
        .map(taskFromDocument)
        .filter((task): task is Task => task !== null && task.plannedDate === dateKey)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [documents, dateKey]
  );
}

export function useTaskMap() {
  const documents = useCollectionDocuments(COLLECTIONS.tasks);
  return useMemo(() => {
    const map = new Map<string, Task>();
    for (const document of Object.values(documents)) {
      if (document.deletedAt) continue;
      const task = taskFromDocument(document);
      if (task) map.set(task.id, task);
    }
    return map;
  }, [documents]);
}

export function useSessionsForDate(dateKey: string) {
  const documents = useCollectionDocuments(COLLECTIONS.timerSessions);
  return useMemo(
    () =>
      Object.values(documents)
        .filter((document) => !document.deletedAt)
        .map(sessionFromDocument)
        .filter(
          (session): session is TimerSession =>
            session !== null && dateKeyInTimeZone(session.startedAt) === dateKey
        )
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    [documents, dateKey]
  );
}

export function useActiveTimer(): TimerActive | null {
  const documents = useCollectionDocuments(COLLECTIONS.timerActive);
  return useMemo(() => {
    const document = documents[ACTIVE_TIMER_DOC_ID];
    if (!document || document.deletedAt) return null;
    return activeTimerFromDocument(document);
  }, [documents]);
}

export function useTodayKey() {
  return todayKey();
}
