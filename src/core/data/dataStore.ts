import { create } from 'zustand';

import type { LocalDocument } from '@/core/storage/types';

type DocumentMap = Record<string, Record<string, LocalDocument>>;
const EMPTY_COLLECTION: Record<string, LocalDocument> = {};

type DataState = {
  documents: DocumentMap;
  setDocuments: (documents: LocalDocument[]) => void;
  applyDocuments: (documents: LocalDocument[]) => void;
  applyDocument: (document: LocalDocument) => void;
  removeDocument: (collection: string, docId: string) => void;
  clear: () => void;
};

function toMap(documents: LocalDocument[]): DocumentMap {
  const map: DocumentMap = {};
  for (const document of documents) {
    if (!map[document.collection]) map[document.collection] = {};
    map[document.collection][document.docId] = document;
  }
  return map;
}

export const useDataStore = create<DataState>((set) => ({
  documents: {},
  setDocuments: (documents) => set({ documents: toMap(documents) }),
  applyDocuments: (documents) =>
    set((state) => {
      if (documents.length === 0) return state;
      const next: DocumentMap = { ...state.documents };
      for (const document of documents) {
        const collection = next[document.collection] ?? {};
        next[document.collection] = withDocument(collection, document);
      }
      return { documents: next };
    }),
  applyDocument: (document) =>
    set((state) => {
      const collection = state.documents[document.collection] ?? {};
      return {
        documents: {
          ...state.documents,
          [document.collection]: withDocument(collection, document),
        },
      };
    }),
  removeDocument: (collection, docId) =>
    set((state) => {
      const existing = state.documents[collection];
      if (!existing || !(docId in existing)) return state;
      const nextCollection = { ...existing };
      delete nextCollection[docId];
      return { documents: { ...state.documents, [collection]: nextCollection } };
    }),
  clear: () => set({ documents: {} }),
}));

function withDocument(
  collection: Record<string, LocalDocument>,
  document: LocalDocument
): Record<string, LocalDocument> {
  return { ...collection, [document.docId]: document };
}

export function useCollectionDocuments(collection: string) {
  return useDataStore((state) => state.documents[collection] ?? EMPTY_COLLECTION);
}
