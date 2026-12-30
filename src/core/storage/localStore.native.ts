import * as SQLite from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

import type {
  ConflictRecord,
  LocalDocument,
  LocalStore,
  OutboxMutation,
} from './types';

type DocumentRow = {
  collection: string;
  doc_id: string;
  data: string;
  rev: number;
  deleted_at: string | null;
  updated_at: string;
};

type OutboxRow = {
  mutation_id: string;
  collection: string;
  doc_id: string;
  op: OutboxMutation['op'];
  base_rev: number;
  data: string;
  created_at: string;
};

type ConflictRow = {
  id: string;
  collection: string;
  doc_id: string;
  local_data: string;
  server_doc: string | null;
  created_at: string;
};

function parseJson<T>(value: string, fallback: T): T {
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function rowToDocument(row: DocumentRow): LocalDocument {
  return {
    collection: row.collection,
    docId: row.doc_id,
    data: parseJson<unknown>(row.data, {}),
    rev: row.rev,
    deletedAt: row.deleted_at,
    updatedAt: row.updated_at,
  };
}

function rowToOutbox(row: OutboxRow): OutboxMutation {
  return {
    mutationId: row.mutation_id,
    collection: row.collection,
    docId: row.doc_id,
    op: row.op,
    baseRev: row.base_rev,
    data: parseJson<unknown>(row.data, {}),
    createdAt: row.created_at,
  };
}

function rowToConflict(row: ConflictRow): ConflictRecord {
  return {
    id: row.id,
    collection: row.collection,
    docId: row.doc_id,
    localData: parseJson<unknown>(row.local_data, {}),
    serverDoc: row.server_doc ? parseJson<LocalDocument | null>(row.server_doc, null) : null,
    createdAt: row.created_at,
  };
}

export class NativeLocalStore implements LocalStore {
  private dbPromise: Promise<SQLiteDatabase> | null = null;
  private db: SQLiteDatabase | null = null;

  private async getDb() {
    if (this.db) return this.db;
    if (!this.dbPromise) {
      this.dbPromise = SQLite.openDatabaseAsync('tasknote.db');
    }
    const db = await this.dbPromise;
    this.db = db;
    return db;
  }

  async init() {
    const db = await this.getDb();
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    const version = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const current = version?.user_version ?? 0;
    if (current > 1) {
      throw new Error('本地数据库版本高于当前 App 支持的版本');
    }
    if (current === 1) return;

    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS documents (
          collection TEXT NOT NULL,
          doc_id TEXT NOT NULL,
          data TEXT NOT NULL,
          rev INTEGER NOT NULL DEFAULT 0,
          deleted_at TEXT,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (collection, doc_id)
        );
        CREATE TABLE IF NOT EXISTS outbox (
          mutation_id TEXT PRIMARY KEY NOT NULL,
          collection TEXT NOT NULL,
          doc_id TEXT NOT NULL,
          op TEXT NOT NULL,
          base_rev INTEGER NOT NULL DEFAULT 0,
          data TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT
        );
        CREATE TABLE IF NOT EXISTS conflicts (
          id TEXT PRIMARY KEY NOT NULL,
          collection TEXT NOT NULL,
          doc_id TEXT NOT NULL,
          local_data TEXT NOT NULL,
          server_doc TEXT,
          created_at TEXT NOT NULL
        );
        PRAGMA user_version = 1;
      `);
    });
  }

  async getAll(collection: string, includeDeleted = false) {
    const db = await this.getDb();
    const rows = includeDeleted
      ? await db.getAllAsync<DocumentRow>(
          'SELECT * FROM documents WHERE collection = ? ORDER BY doc_id',
          collection
        )
      : await db.getAllAsync<DocumentRow>(
          'SELECT * FROM documents WHERE collection = ? AND deleted_at IS NULL ORDER BY doc_id',
          collection
        );
    return rows.map(rowToDocument);
  }

  async listCollections() {
    const db = await this.getDb();
    const rows = await db.getAllAsync<{ collection: string }>(
      'SELECT DISTINCT collection FROM documents ORDER BY collection'
    );
    return rows.map((row) => row.collection);
  }

  async get(collection: string, docId: string) {
    const db = await this.getDb();
    const row = await db.getFirstAsync<DocumentRow>(
      'SELECT * FROM documents WHERE collection = ? AND doc_id = ?',
      collection,
      docId
    );
    return row ? rowToDocument(row) : undefined;
  }

  async put(document: LocalDocument) {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO documents (collection, doc_id, data, rev, deleted_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(collection, doc_id) DO UPDATE SET
         data = excluded.data,
         rev = excluded.rev,
         deleted_at = excluded.deleted_at,
         updated_at = excluded.updated_at`,
      document.collection,
      document.docId,
      JSON.stringify(document.data ?? {}),
      document.rev,
      document.deletedAt,
      document.updatedAt
    );
  }

  async putMany(documents: LocalDocument[]) {
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      for (const document of documents) {
        await db.runAsync(
          `INSERT INTO documents (collection, doc_id, data, rev, deleted_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(collection, doc_id) DO UPDATE SET
             data = excluded.data,
             rev = excluded.rev,
             deleted_at = excluded.deleted_at,
             updated_at = excluded.updated_at`,
          document.collection,
          document.docId,
          JSON.stringify(document.data ?? {}),
          document.rev,
          document.deletedAt,
          document.updatedAt
        );
      }
    });
  }

  async remove(collection: string, docId: string) {
    const db = await this.getDb();
    await db.runAsync(
      'DELETE FROM documents WHERE collection = ? AND doc_id = ?',
      collection,
      docId
    );
  }

  async clearAll() {
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.execAsync('DELETE FROM documents; DELETE FROM outbox; DELETE FROM meta; DELETE FROM conflicts;');
    });
  }

  async enqueue(mutation: OutboxMutation) {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO outbox (mutation_id, collection, doc_id, op, base_rev, data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      mutation.mutationId,
      mutation.collection,
      mutation.docId,
      mutation.op,
      mutation.baseRev,
      JSON.stringify(mutation.data ?? {}),
      mutation.createdAt
    );
  }

  async replaceOutbox(mutation: OutboxMutation) {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO outbox (mutation_id, collection, doc_id, op, base_rev, data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(mutation_id) DO UPDATE SET
         collection = excluded.collection,
         doc_id = excluded.doc_id,
         op = excluded.op,
         base_rev = excluded.base_rev,
         data = excluded.data,
         created_at = excluded.created_at`,
      mutation.mutationId,
      mutation.collection,
      mutation.docId,
      mutation.op,
      mutation.baseRev,
      JSON.stringify(mutation.data ?? {}),
      mutation.createdAt
    );
  }

  async listOutbox() {
    const db = await this.getDb();
    const rows = await db.getAllAsync<OutboxRow>(
      'SELECT * FROM outbox ORDER BY created_at ASC, mutation_id ASC'
    );
    return rows.map(rowToOutbox);
  }

  async updateOutboxBaseRev(mutationId: string, baseRev: number) {
    const db = await this.getDb();
    await db.runAsync('UPDATE outbox SET base_rev = ? WHERE mutation_id = ?', baseRev, mutationId);
  }

  async removeOutbox(mutationId: string) {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM outbox WHERE mutation_id = ?', mutationId);
  }

  async getMeta(key: string) {
    const db = await this.getDb();
    const row = await db.getFirstAsync<{ value: string | null }>(
      'SELECT value FROM meta WHERE key = ?',
      key
    );
    return row?.value ?? null;
  }

  async setMeta(key: string, value: string | null) {
    const db = await this.getDb();
    if (value === null) {
      await db.runAsync('DELETE FROM meta WHERE key = ?', key);
      return;
    }
    await db.runAsync(
      `INSERT INTO meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      key,
      value
    );
  }

  async addConflict(conflict: ConflictRecord) {
    const db = await this.getDb();
    await db.runAsync(
      `INSERT INTO conflicts (id, collection, doc_id, local_data, server_doc, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         local_data = excluded.local_data,
         server_doc = excluded.server_doc,
         created_at = excluded.created_at`,
      conflict.id,
      conflict.collection,
      conflict.docId,
      JSON.stringify(conflict.localData ?? {}),
      conflict.serverDoc ? JSON.stringify(conflict.serverDoc) : null,
      conflict.createdAt
    );
  }

  async listConflicts() {
    const db = await this.getDb();
    const rows = await db.getAllAsync<ConflictRow>(
      'SELECT * FROM conflicts ORDER BY created_at ASC'
    );
    return rows.map(rowToConflict);
  }

  async removeConflict(id: string) {
    const db = await this.getDb();
    await db.runAsync('DELETE FROM conflicts WHERE id = ?', id);
  }

  async close() {
    if (this.db) {
      await this.db.closeAsync();
      this.db = null;
      this.dbPromise = null;
    }
  }
}

export async function createLocalStore(): Promise<LocalStore> {
  return new NativeLocalStore();
}
