import { z } from 'zod';

import type { LocalDocument } from '@/core/storage/types';

export const COLLECTIONS = {
  tasks: 'tasks',
  timerSessions: 'timer_sessions',
  timerActive: 'timer_active',
  notes: 'notes',
  tags: 'tags',
  taskCompletions: 'task_completions',
} as const;

export const ACTIVE_TIMER_DOC_ID = 'current';

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const taskRecurrenceSchema = z.enum(['none', 'daily', 'weekdays']);
export type TaskRecurrence = z.infer<typeof taskRecurrenceSchema>;

export const taskDataSchema = z.object({
  title: z.string().min(1),
  plannedDate: dateKeySchema,
  note: z.string().default(''),
  recurrence: taskRecurrenceSchema.default('none'),
  sortOrder: z.number().int().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type TaskData = z.infer<typeof taskDataSchema>;

export const taskCompletionDataSchema = z.object({
  taskId: z.string().min(1),
  dateKey: dateKeySchema,
  completedAt: z.string(),
});
export type TaskCompletionData = z.infer<typeof taskCompletionDataSchema>;

export const timerSessionDataSchema = z.object({
  taskId: z.string().min(1),
  startedAt: z.string(),
  endedAt: z.string(),
  durationSeconds: z.number().int().nonnegative().default(0),
});
export type TimerSessionData = z.infer<typeof timerSessionDataSchema>;

export const timerActiveDataSchema = z.object({
  taskId: z.string().min(1),
  sessionId: z.string().min(1),
  startedAt: z.string(),
});
export type TimerActiveData = z.infer<typeof timerActiveDataSchema>;

export const noteDataSchema = z.object({
  title: z.string().default(''),
  content: z.string().default(''),
  plainText: z.string().default(''),
  tagIds: z.array(z.string()).default([]),
  pinned: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type NoteData = z.infer<typeof noteDataSchema>;

export const tagDataSchema = z.object({
  name: z.string().trim().min(1),
  color: z.string().default('#F07C3C'),
  sortOrder: z.number().int().default(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type TagData = z.infer<typeof tagDataSchema>;

export type Task = TaskData & { id: string };
export type TimerSession = TimerSessionData & { id: string };
export type TimerActive = TimerActiveData;
export type Note = NoteData & { id: string };
export type Tag = TagData & { id: string };
export type TaskCompletion = TaskCompletionData & { id: string };

export function taskFromDocument(doc: LocalDocument): Task | null {
  const result = taskDataSchema.safeParse(doc.data);
  return result.success ? { id: doc.docId, ...result.data } : null;
}

export function sessionFromDocument(doc: LocalDocument): TimerSession | null {
  const result = timerSessionDataSchema.safeParse(doc.data);
  return result.success ? { id: doc.docId, ...result.data } : null;
}

export function activeTimerFromDocument(doc: LocalDocument): TimerActive | null {
  const result = timerActiveDataSchema.safeParse(doc.data);
  return result.success ? result.data : null;
}

export function noteFromDocument(doc: LocalDocument): Note | null {
  const result = noteDataSchema.safeParse(doc.data);
  return result.success ? { id: doc.docId, ...result.data } : null;
}

export function tagFromDocument(doc: LocalDocument): Tag | null {
  const result = tagDataSchema.safeParse(doc.data);
  return result.success ? { id: doc.docId, ...result.data } : null;
}

export function taskCompletionDocId(taskId: string, dateKey: string) {
  return `${taskId}:${dateKey}`;
}

export function taskCompletionFromDocument(doc: LocalDocument): TaskCompletion | null {
  const result = taskCompletionDataSchema.safeParse(doc.data);
  return result.success ? { id: doc.docId, ...result.data } : null;
}
