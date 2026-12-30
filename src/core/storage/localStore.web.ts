import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

import type {
  ConflictRecord,
  LocalDocument,
  LocalStore,
  OutboxMutation,
} from './types';

type TasknoteDB = DBSchema & {
  documents: {
    key: [string, string];
    value: LocalDocument;
    indexes: { by_collection: string };
  };
  outbox: {
    key: string;
    value: OutboxMutation;
  };
  meta: {
    key: string;
    value: { key: string; value: string | null };
  };
  conflicts: {
    key: string;
    value: ConflictRecord;
  };
};

export class WebLocalStore implements LocalStore {
  private dbPromise: Promise<IDBPDatabase<TasknoteDB>> | null = null;

  private async getDb() {
    if (!this.dbPromise) {
      this.dbPromise = openDB<TasknoteDB>('tasknote', 1, {
        upgrade(db) {
          const documents = db.createObjectStore('documents', {
            keyPath: ['collection', 'docId'],
          });
          documents.createIndex('by_collection', 'collection');
          db.createObjectStore('outbox', { keyPath: 'mutationId' });
          db.createObjectStore('meta', { keyPath: 'key' });
          db.createObjectStore('conflicts', { keyPath: 'id' });
        },
      });
    }
    return this.dbPromise;
  }

  async init() {
    await this.getDb();
  }

  async getAll(collection: string, includeDeleted = false) {
    const db = await this.getDb();
    const documents = await db.getAllFromIndex('documents', 'by_collection', collection);
    return documents
      .filter((document) => includeDeleted || !document.deletedAt)
      .sort((a, b) => a.docId.localeCompare(b.docId));
  }

  async listCollections() {
    const db = await this.getDb();
    const keys = await db.getAllKeys('documents');
    const collections = new Set<string>();
    for (const key of keys) {
      if (Array.isArray(key) && typeof key[0] === 'string') collections.add(key[0]);
    }
    return [...collections].sort();
  }

  async get(collection: string, docId: string) {
    const db = await this.getDb();
    return db.get('documents', [collection, docId]);
  }

  async put(document: LocalDocument) {
    const db = await this.getDb();
    await db.put('documents', document);
  }

  async putMany(documents: LocalDocument[]) {
    const db = await this.getDb();
    const tx = db.transaction('documents', 'readwrite');
    for (const document of documents) {
      await tx.store.put(document);
    }
    await tx.done;
  }

  async remove(collection: string, docId: string) {
    const db = await this.getDb();
    await db.delete('documents', [collection, docId]);
  }

  async clearAll() {
    const db = await this.getDb();
    const tx = db.transaction(['documents', 'outbox', 'meta', 'conflicts'], 'readwrite');
    await Promise.all([
      tx.objectStore('documents').clear(),
      tx.objectStore('outbox').clear(),
      tx.objectStore('meta').clear(),
      tx.objectStore('conflicts').clear(),
    ]);
    await tx.done;
  }

  async enqueue(mutation: OutboxMutation) {
    const db = await this.getDb();
    await db.put('outbox', mutation);
  }

  async replaceOutbox(mutation: OutboxMutation) {
    const db = await this.getDb();
    await db.put('outbox', mutation);
  }

  async listOutbox() {
    const db = await this.getDb();
    const mutations = await db.getAll('outbox');
    return mutations.sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.mutationId.localeCompare(b.mutationId)
    );
  }

  async updateOutboxBaseRev(mutationId: string, baseRev: number) {
    const db = await this.getDb();
    const mutation = await db.get('outbox', mutationId);
    if (mutation) await db.put('outbox', { ...mutation, baseRev });
  }

  async removeOutbox(mutationId: string) {
    const db = await this.getDb();
    await db.delete('outbox', mutationId);
  }

  async getMeta(key: string) {
    const db = await this.getDb();
    const row = await db.get('meta', key);
    return row?.value ?? null;
  }

  async setMeta(key: string, value: string | null) {
    const db = await this.getDb();
    if (value === null) {
      await db.delete('meta', key);
      return;
    }
    await db.put('meta', { key, value });
  }

  async addConflict(conflict: ConflictRecord) {
    const db = await this.getDb();
    await db.put('conflicts', conflict);
  }

  async listConflicts() {
    const db = await this.getDb();
    const conflicts = await db.getAll('conflicts');
    return conflicts.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async removeConflict(id: string) {
    const db = await this.getDb();
    await db.delete('conflicts', id);
  }

  async close() {
    if (this.dbPromise) {
      const db = await this.dbPromise;
      db.close();
      this.dbPromise = null;
    }
  }
}

export async function createLocalStore(): Promise<LocalStore> {
  return new WebLocalStore();
}
