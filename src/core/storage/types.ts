export type LocalDocument<T = unknown> = {
  collection: string;
  docId: string;
  data: T;
  rev: number;
  deletedAt: string | null;
  updatedAt: string;
};

export type MutationOp = 'upsert' | 'delete' | 'timer_start' | 'timer_stop';

export type OutboxMutation = {
  mutationId: string;
  collection: string;
  docId: string;
  op: MutationOp;
  baseRev: number;
  data: unknown;
  createdAt: string;
};

export type ConflictRecord = {
  id: string;
  collection: string;
  docId: string;
  localData: unknown;
  serverDoc: LocalDocument | null;
  createdAt: string;
};

export type LocalStore = {
  init(): Promise<void>;
  getAll(collection: string, includeDeleted?: boolean): Promise<LocalDocument[]>;
  listCollections(): Promise<string[]>;
  get(collection: string, docId: string): Promise<LocalDocument | undefined>;
  put(document: LocalDocument): Promise<void>;
  putMany(documents: LocalDocument[]): Promise<void>;
  remove(collection: string, docId: string): Promise<void>;
  clearAll(): Promise<void>;
  enqueue(mutation: OutboxMutation): Promise<void>;
  replaceOutbox(mutation: OutboxMutation): Promise<void>;
  listOutbox(): Promise<OutboxMutation[]>;
  updateOutboxBaseRev(mutationId: string, baseRev: number): Promise<void>;
  removeOutbox(mutationId: string): Promise<void>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string | null): Promise<void>;
  addConflict(conflict: ConflictRecord): Promise<void>;
  listConflicts(): Promise<ConflictRecord[]>;
  removeConflict(id: string): Promise<void>;
  close(): Promise<void>;
};
