import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { SyncStatusBadge } from '@/components/ui/SyncStatusBadge';
import { TextField } from '@/components/ui/TextField';
import { COLLECTIONS, type Note, type Tag } from '@/core/domain/models';
import { summarizeText } from '@/core/domain/text';
import {
  dateKeyInTimeZone,
  formatDateShort,
  formatTimeOfDay,
  nowIso,
  todayKey,
} from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';
import { NoteEditorModal } from '@/modules/notes/NoteEditorModal';
import { TagsManagerModal } from '@/modules/notes/TagsManagerModal';
import {
  useDeletedNotes,
  useNotes,
  useTagMap,
  useTags,
} from '@/modules/notes/useNotes';

function noteDateLabel(iso: string) {
  const dateKey = dateKeyInTimeZone(iso);
  if (dateKey === todayKey()) return `今天 ${formatTimeOfDay(iso)}`;
  return formatDateShort(dateKey);
}

function NoteCard({
  note,
  tagMap,
  onEdit,
  deleted,
  onRestore,
}: {
  note: Note;
  tagMap: Map<string, Tag>;
  onEdit: () => void;
  deleted?: boolean;
  onRestore?: () => void;
}) {
  const { colors } = useAppTheme();
  const noteTags = note.tagIds
    .map((tagId) => tagMap.get(tagId))
    .filter((tag): tag is Tag => Boolean(tag));

  return (
    <Card padding={0} style={styles.noteCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`打开笔记 ${note.title || '无标题'}`}
        onPress={onEdit}
        style={styles.noteCardBody}>
        <View style={styles.noteTitleRow}>
          {note.pinned ? (
            <Ionicons name="pin" size={14} color={colors.accent} />
          ) : null}
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.noteTitle}>
            {note.title || '无标题笔记'}
          </AppText>
          <AppText variant="caption" tone="tertiary">
            {noteDateLabel(note.updatedAt)}
          </AppText>
        </View>

        <AppText variant="small" tone="secondary" numberOfLines={2}>
          {note.plainText ? summarizeText(note.plainText, 110) : '暂无内容'}
        </AppText>

        {noteTags.length > 0 ? (
          <View style={styles.noteTags}>
            {noteTags.slice(0, 4).map((tag) => (
              <View
                key={tag.id}
                style={[styles.noteTag, { backgroundColor: `${tag.color}22` }]}>
                <View style={[styles.noteTagDot, { backgroundColor: tag.color }]} />
                <AppText variant="caption" tone="secondary">
                  {tag.name}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
      </Pressable>
      {deleted && onRestore ? (
        <View style={styles.restoreRow}>
          <Button
            title="恢复到笔记"
            variant="secondary"
            onPress={onRestore}
            icon="arrow-undo-outline"
          />
        </View>
      ) : null}
    </Card>
  );
}

export default function NotesScreen() {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const notes = useNotes();
  const deletedNotes = useDeletedNotes();
  const tags = useTags();
  const tagMap = useTagMap();

  const [search, setSearch] = useState('');
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [trashMode, setTrashMode] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);

  const query = search.trim().toLowerCase();
  const source = trashMode ? deletedNotes : notes;
  const filtered = source.filter((note) => {
    if (selectedTagId && !note.tagIds.includes(selectedTagId)) return false;
    if (!query) return true;
    const tagNames = note.tagIds
      .map((tagId) => tagMap.get(tagId)?.name ?? '')
      .join(' ');
    return `${note.title} ${note.plainText} ${tagNames}`.toLowerCase().includes(query);
  });

  const openCreate = () => {
    setEditingNote(null);
    setEditorOpen(true);
  };

  const openEdit = (note: Note) => {
    setEditingNote(note);
    setEditorOpen(true);
  };

  const restoreNote = async (note: Note) => {
    if (!engine) return;
    await engine.upsert(COLLECTIONS.notes, note.id, {
      title: note.title,
      content: note.content,
      plainText: note.plainText,
      tagIds: note.tagIds,
      pinned: note.pinned,
      createdAt: note.createdAt,
      updatedAt: nowIso(),
    });
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <PageHeader
        title={trashMode ? '回收站' : '笔记'}
        subtitle={trashMode ? '删除的笔记可以在这里恢复' : '标签化管理你的记录'}
        right={
          <View style={styles.headerRight}>
            <SyncStatusBadge />
            {!trashMode ? (
              <IconButton
                icon="add"
                accessibilityLabel="新建笔记"
                variant="accent"
                onPress={openCreate}
              />
            ) : null}
          </View>
        }
      />

      <TextField
        value={search}
        onChangeText={setSearch}
        placeholder="搜索标题、正文或标签"
        autoCapitalize="none"
      />

      <View style={styles.toolRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setTrashMode((value) => !value)}
          style={styles.toolLink}>
          <Ionicons
            name={trashMode ? 'arrow-back-outline' : 'trash-outline'}
            size={16}
            color={colors.textSecondary}
          />
          <AppText variant="smallStrong" tone="secondary">
            {trashMode ? '返回笔记' : `回收站${deletedNotes.length > 0 ? `（${deletedNotes.length}）` : ''}`}
          </AppText>
        </Pressable>
        {!trashMode ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setTagsOpen(true)}
            style={styles.toolLink}>
            <Ionicons name="pricetags-outline" size={16} color={colors.textSecondary} />
            <AppText variant="smallStrong" tone="secondary">
              标签管理
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {!trashMode ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tagFilterScroll}
          contentContainerStyle={styles.tagFilterRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: selectedTagId === null }}
            onPress={() => setSelectedTagId(null)}
            style={[
              styles.filterChip,
              {
                backgroundColor: selectedTagId === null ? colors.accent : colors.surfaceMuted,
                borderColor: selectedTagId === null ? colors.accent : colors.border,
              },
            ]}>
            <AppText
              variant="caption"
              style={{ color: selectedTagId === null ? colors.accentText : colors.text }}>
              全部
            </AppText>
          </Pressable>
          {tags.map((tag) => {
            const selected = selectedTagId === tag.id;
            return (
              <Pressable
                key={tag.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setSelectedTagId(selected ? null : tag.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: selected ? tag.color : colors.surfaceMuted,
                    borderColor: selected ? tag.color : colors.border,
                  },
                ]}>
                <View style={[styles.filterDot, { backgroundColor: selected ? '#FFFFFF' : tag.color }]} />
                <AppText
                  variant="caption"
                  style={{ color: selected ? '#FFFFFF' : colors.text }}>
                  {tag.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={trashMode ? 'trash-outline' : 'document-text-outline'}
            title={trashMode ? '回收站是空的' : query || selectedTagId ? '没有匹配的笔记' : '还没有笔记'}
            description={
              trashMode
                ? '删除的笔记会先进入这里。'
                : query || selectedTagId
                  ? '换个关键词或标签试试。'
                  : '点右上角的 + 新建第一篇笔记。'
            }
          />
        </Card>
      ) : (
        <View style={styles.noteList}>
          {filtered.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              tagMap={tagMap}
              deleted={trashMode}
              onEdit={() => {
                if (!trashMode) openEdit(note);
              }}
              onRestore={trashMode ? () => void restoreNote(note) : undefined}
            />
          ))}
        </View>
      )}

      {editorOpen ? (
        <NoteEditorModal
          visible
          note={editingNote}
          onClose={() => setEditorOpen(false)}
        />
      ) : null}

      {tagsOpen ? (
        <TagsManagerModal visible onClose={() => setTagsOpen(false)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  toolLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: spacing.xs,
  },
  tagFilterScroll: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: 38,
  },
  tagFilterRow: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 2,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  noteList: {
    gap: spacing.md,
  },
  noteCard: {
    overflow: 'hidden',
  },
  noteCardBody: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  noteTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  noteTitle: {
    flex: 1,
  },
  noteTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  noteTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  noteTagDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  restoreRow: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
});
