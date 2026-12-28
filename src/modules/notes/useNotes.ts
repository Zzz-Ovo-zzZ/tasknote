import { useMemo } from 'react';

import { useCollectionDocuments } from '@/core/data/dataStore';
import {
  COLLECTIONS,
  noteFromDocument,
  tagFromDocument,
  type Note,
  type Tag,
} from '@/core/domain/models';

export const TAG_COLORS = [
  '#F07C3C',
  '#2F9E44',
  '#3B82F6',
  '#8B5CF6',
  '#E5484D',
  '#C27A00',
  '#0EA5A4',
  '#EC4899',
];

export function useNotes() {
  const documents = useCollectionDocuments(COLLECTIONS.notes);
  return useMemo(
    () =>
      Object.values(documents)
        .filter((document) => !document.deletedAt)
        .map(noteFromDocument)
        .filter((note): note is Note => note !== null)
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return b.updatedAt.localeCompare(a.updatedAt);
        }),
    [documents]
  );
}

export function useDeletedNotes() {
  const documents = useCollectionDocuments(COLLECTIONS.notes);
  return useMemo(
    () =>
      Object.values(documents)
        .filter((document) => Boolean(document.deletedAt))
        .map(noteFromDocument)
        .filter((note): note is Note => note !== null)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [documents]
  );
}

export function useTags() {
  const documents = useCollectionDocuments(COLLECTIONS.tags);
  return useMemo(
    () =>
      Object.values(documents)
        .filter((document) => !document.deletedAt)
        .map(tagFromDocument)
        .filter((tag): tag is Tag => tag !== null)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
    [documents]
  );
}

export function useTagMap() {
  const tags = useTags();
  return useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags]);
}
