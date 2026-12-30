import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';
import { useSession } from '@/core/auth/SessionProvider';
import { newId } from '@/core/domain/ids';
import { COLLECTIONS, type Note } from '@/core/domain/models';
import { htmlToPlainText } from '@/core/domain/text';
import { nowIso } from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { pickAndUploadNoteImage } from './noteImage';
import { RichTextEditor } from './RichTextEditor';
import type { RichTextEditorHandle } from './rich-text-types';
import { TAG_COLORS, useTags } from './useNotes';

type NoteEditorModalProps = {
  visible: boolean;
  note?: Note | null;
  onClose: () => void;
};

type NoteDraft = {
  title: string;
  content: string;
  tagIds: string[];
  pinned: boolean;
  createdAt: string;
};

function noteSnapshot(draft: NoteDraft) {
  return JSON.stringify({
    title: draft.title.trim(),
    content: draft.content,
    tagIds: draft.tagIds,
    pinned: draft.pinned,
    createdAt: draft.createdAt,
  });
}

export function NoteEditorModal({ visible, note, onClose }: NoteEditorModalProps) {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const { user } = useSession();
  const tags = useTags();

  const [initial] = useState<NoteDraft>(() => ({
    title: note?.title ?? '',
    content: note?.content ?? '',
    tagIds: note?.tagIds ?? [],
    pinned: note?.pinned ?? false,
    createdAt: note?.createdAt ?? nowIso(),
  }));
  const [title, setTitle] = useState(initial.title);
  const [tagIds, setTagIds] = useState<string[]>(initial.tagIds);
  const [pinned, setPinned] = useState(initial.pinned);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0]);

  const noteIdRef = useRef(note?.id ?? newId());
  const initialContent = initial.content;
  const savedRef = useRef(Boolean(note));
  const editorRef = useRef<RichTextEditorHandle>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftRef = useRef<NoteDraft>(initial);
  const lastSavedRef = useRef(noteSnapshot(initial));

  const persist = useCallback(async () => {
    if (!engine) return;
    const draft = draftRef.current;
    const stored: NoteDraft = {
      ...draft,
      title: draft.title.trim(),
    };
    const plainText = htmlToPlainText(draft.content);
    const hasAnything =
      stored.title.length > 0 ||
      plainText.length > 0 ||
      stored.content.includes('<img') ||
      stored.tagIds.length > 0 ||
      stored.pinned;
    // TenTap 初始化时会回传空文档 HTML；新建笔记在用户真正输入前不应落库。
    if (!savedRef.current && !hasAnything) return;

    const snapshot = noteSnapshot(stored);
    if (snapshot === lastSavedRef.current) return;

    const previousSnapshot = lastSavedRef.current;
    lastSavedRef.current = snapshot;

    try {
      await engine.upsert(COLLECTIONS.notes, noteIdRef.current, {
        title: stored.title,
        content: stored.content,
        plainText,
        tagIds: stored.tagIds,
        pinned: stored.pinned,
        createdAt: stored.createdAt,
        updatedAt: nowIso(),
      });
      savedRef.current = true;
      setError(undefined);
    } catch (cause) {
      lastSavedRef.current = previousSnapshot;
      setError(cause instanceof Error ? cause.message : '保存失败，请重试。');
    }
  }, [engine]);

  const scheduleSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      void persist();
    }, 250);
  }, [persist]);

  const flushSave = useCallback(async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    await persist();
  }, [persist]);

  useEffect(() => {
    if (!visible) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void flushSave();
    });
    return () => subscription.remove();
  }, [visible, flushSave]);

  const handleContentChange = useCallback(
    (html: string) => {
      draftRef.current = { ...draftRef.current, content: html };
      scheduleSave();
    },
    [scheduleSave]
  );

  const handleTitleChange = (value: string) => {
    setTitle(value);
    draftRef.current = { ...draftRef.current, title: value };
    scheduleSave();
  };

  const togglePin = () => {
    const next = !draftRef.current.pinned;
    setPinned(next);
    draftRef.current = { ...draftRef.current, pinned: next };
    scheduleSave();
  };

  const toggleTag = (tagId: string) => {
    const current = draftRef.current.tagIds;
    const next = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    setTagIds(next);
    draftRef.current = { ...draftRef.current, tagIds: next };
    scheduleSave();
  };

  const handleCreateTag = async () => {
    const name = newTagName.trim();
    if (!name) {
      setError('请输入标签名称。');
      return;
    }
    if (!engine) {
      setError('同步尚未就绪，请稍后再试。');
      return;
    }
    const existing = tags.find(
      (tag) => tag.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      toggleTag(existing.id);
      setNewTagName('');
      setShowNewTag(false);
      return;
    }
    const now = nowIso();
    const tagId = newId();
    try {
      await engine.upsert(COLLECTIONS.tags, tagId, {
        name,
        color: newTagColor,
        sortOrder: tags.length,
        createdAt: now,
        updatedAt: now,
      });
      toggleTag(tagId);
      setNewTagName('');
      setShowNewTag(false);
      setError(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '创建标签失败。');
    }
  };

  const handlePickImage = async () => {
    if (!user || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const url = await pickAndUploadNoteImage(user.id);
      if (url) editorRef.current?.insertImage(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '插入图片失败。');
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async () => {
    await flushSave();
    onClose();
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (!engine) return;
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    setBusy(true);
    try {
      if (savedRef.current) {
        await engine.removeDocument(COLLECTIONS.notes, noteIdRef.current);
      }
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败，请重试。');
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => void handleClose()}>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <View style={styles.page}>
          <View style={styles.topBar}>
            <IconButton
              icon="chevron-back"
              accessibilityLabel="返回笔记列表"
              variant="ghost"
              onPress={() => void handleClose()}
            />
            <AppText variant="subheading">笔记</AppText>
            <View style={styles.topActions}>
              <IconButton
                icon="image-outline"
                accessibilityLabel="插入图片"
                variant="ghost"
                onPress={() => void handlePickImage()}
                disabled={busy || !user}
              />
              <IconButton
                icon={pinned ? 'pin' : 'pin-outline'}
                accessibilityLabel={pinned ? '取消置顶' : '置顶'}
                variant={pinned ? 'accent' : 'ghost'}
                onPress={togglePin}
              />
              <IconButton
                icon="trash-outline"
                accessibilityLabel="删除笔记"
                variant="ghost"
                onPress={() => void handleDelete()}
                disabled={busy}
              />
            </View>
          </View>

          {confirmDelete ? (
            <View style={[styles.confirmBar, { backgroundColor: colors.dangerSoft }]}>
              <AppText variant="small" tone="danger">
                确定删除这篇笔记？删除后会进入回收站。
              </AppText>
              <View style={styles.confirmActions}>
                <Button
                  title="取消"
                  variant="secondary"
                  onPress={() => setConfirmDelete(false)}
                  style={styles.confirmButton}
                />
                <Button
                  title="删除"
                  variant="danger"
                  onPress={() => void handleDelete()}
                  loading={busy}
                  style={styles.confirmButton}
                />
              </View>
            </View>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tagsScroll}
            contentContainerStyle={styles.tagsRow}>
            {tags.map((tag) => {
              const selected = tagIds.includes(tag.id);
              return (
                <Pressable
                  key={tag.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => toggleTag(tag.id)}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: selected ? tag.color : colors.surfaceMuted,
                      borderColor: selected ? tag.color : colors.border,
                    },
                  ]}>
                  <AppText
                    variant="caption"
                    style={{ color: selected ? '#FFFFFF' : colors.text }}>
                    {tag.name}
                  </AppText>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowNewTag((value) => !value)}
              style={[
                styles.tagChip,
                { borderColor: colors.border, backgroundColor: colors.surfaceMuted },
              ]}>
              <AppText variant="caption" tone="accent">
                + 新标签
              </AppText>
            </Pressable>
          </ScrollView>

          {showNewTag ? (
            <View style={styles.newTagRow}>
              <TextField
                value={newTagName}
                onChangeText={setNewTagName}
                placeholder="标签名称"
                containerStyle={styles.newTagInput}
                onSubmitEditing={() => void handleCreateTag()}
              />
              <View style={styles.colorDots}>
                {TAG_COLORS.map((color) => (
                  <Pressable
                    key={color}
                    accessibilityRole="button"
                    accessibilityLabel={`选择颜色 ${color}`}
                    onPress={() => setNewTagColor(color)}
                    style={[
                      styles.colorDot,
                      {
                        backgroundColor: color,
                        borderColor:
                          newTagColor === color ? colors.text : 'transparent',
                      },
                    ]}
                  />
                ))}
              </View>
              <Button
                title="添加"
                onPress={() => void handleCreateTag()}
                style={styles.addTagButton}
              />
            </View>
          ) : null}

          <TextField
            value={title}
            onChangeText={handleTitleChange}
            placeholder="标题"
            style={styles.titleInput}
            onBlur={() => void flushSave()}
          />

          <View style={styles.editorArea}>
            <RichTextEditor
              ref={editorRef}
              initialContent={initialContent}
              onChange={handleContentChange}
              onBlur={() => void flushSave()}
              editable
            />
          </View>

          {error ? (
            <AppText variant="small" tone="danger" style={styles.error}>
              {error}
            </AppText>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  page: {
    flex: 1,
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  confirmBar: {
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  confirmActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  confirmButton: {
    flex: 1,
    minHeight: 40,
  },
  tagsScroll: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: 38,
  },
  tagsRow: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 2,
  },
  tagChip: {
    minHeight: 30,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  newTagInput: {
    flex: 1,
    minWidth: 140,
  },
  colorDots: {
    flexDirection: 'row',
    gap: 6,
  },
  colorDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
  },
  addTagButton: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
  },
  titleInput: {
    fontSize: 22,
    fontWeight: '700',
    borderWidth: 0,
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
  },
  editorArea: {
    flex: 1,
    minHeight: 300,
  },
  error: {
    paddingBottom: spacing.xs,
  },
});
