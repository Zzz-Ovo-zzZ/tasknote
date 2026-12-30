import type {
  ConflictRecord,
  LocalDocument,
  LocalStore,
  OutboxMutation,
} from './types';

/**
 * 纯内存实现：用于单元测试与本地逻辑验证；不持久化。
 */
export class MemoryLocalStore implements LocalStore {
  private documents = new Map<string, LocalDocument>();
  private outbox = new Map<string, OutboxMutation>();
  private meta = new Map<string, string>();
  private conflicts = new Map<string, ConflictRecord>();

  private key(collection: string, docId: string) {
    return `${collection}\u0000${docId}`;
  }

  async init() {
    // 无需初始化
  }

  async getAll(collection: string, includeDeleted = false) {
    return [...this.documents.values()]
      .filter((doc) => doc.collection === collection && (includeDeleted || !doc.deletedAt))
      .sort((a, b) => a.docId.localeCompare(b.docId))
      .map((doc) => ({ ...doc, data: structuredClone(doc.data) }));
  }

  async listCollections() {
    return [...new Set([...this.documents.values()].map((doc) => doc.collection))].sort();
  }

  async get(collection: string, docId: string) {
    const doc = this.documents.get(this.key(collection, docId));
    return doc ? { ...doc, data: structuredClone(doc.data) } : undefined;
  }

  async put(document: LocalDocument) {
    this.documents.set(this.key(document.collection, document.docId), {
      ...document,
      data: structuredClone(document.data),
    });
  }

  async putMany(documents: LocalDocument[]) {
    for (const doc of documents) {
      await this.put(doc);
    }
  }

  async remove(collection: string, docId: string) {
    this.documents.delete(this.key(collection, docId));
  }

  async clearAll() {
    this.documents.clear();
    this.outbox.clear();
    this.meta.clear();
    this.conflicts.clear();
  }

  async enqueue(mutation: OutboxMutation) {
    this.outbox.set(mutation.mutationId, {
      ...mutation,
      data: structuredClone(mutation.data),
    });
  }

  async replaceOutbox(mutation: OutboxMutation) {
    this.outbox.set(mutation.mutationId, {
      ...mutation,
      data: structuredClone(mutation.data),
    });
  }

  async listOutbox() {
    return [...this.outbox.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async updateOutboxBaseRev(mutationId: string, baseRev: number) {
    const mutation = this.outbox.get(mutationId);
    if (mutation) this.outbox.set(mutationId, { ...mutation, baseRev });
  }

  async removeOutbox(mutationId: string) {
    this.outbox.delete(mutationId);
  }

  async getMeta(key: string) {
    return this.meta.get(key) ?? null;
  }

  async setMeta(key: string, value: string | null) {
    if (value === null) this.meta.delete(key);
    else this.meta.set(key, value);
  }

  async addConflict(conflict: ConflictRecord) {
    this.conflicts.set(conflict.id, conflict);
  }

  async listConflicts() {
    return [...this.conflicts.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async removeConflict(id: string) {
    this.conflicts.delete(id);
  }

  async close() {
    // 无需关闭
  }
}
