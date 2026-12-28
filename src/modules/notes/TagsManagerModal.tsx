import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';
import { newId } from '@/core/domain/ids';
import { COLLECTIONS } from '@/core/domain/models';
import { nowIso } from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { TAG_COLORS, useNotes, useTags } from './useNotes';

type TagsManagerModalProps = {
  visible: boolean;
  onClose: () => void;
};

export function TagsManagerModal({ visible, onClose }: TagsManagerModalProps) {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const tags = useTags();
  const notes = useNotes();

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(TAG_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(TAG_COLORS[0]);
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const sortOrder = tags.length;

  const addTag = async () => {
    const name = newName.trim();
    if (!name || !engine || busy) return;
    if (tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase())) {
      setError('已有同名标签。');
      return;
    }
    setBusy(true);
    try {
      const now = nowIso();
      await engine.upsert(COLLECTIONS.tags, newId(), {
        name,
        color: newColor,
        sortOrder,
        createdAt: now,
        updatedAt: now,
      });
      setNewName('');
      setError(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '创建标签失败。');
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (id: string, name: string, color: string) => {
    setEditingId(id);
    setEditName(name);
    setEditColor(color);
    setError(undefined);
  };

  const saveEdit = async () => {
    if (!editingId || !engine || busy) return;
    const tag = tags.find((item) => item.id === editingId);
    const name = editName.trim();
    if (!tag || !name) {
      setError('请输入标签名称。');
      return;
    }
    setBusy(true);
    try {
      await engine.upsert(COLLECTIONS.tags, tag.id, {
        name,
        color: editColor,
        sortOrder: tag.sortOrder,
        createdAt: tag.createdAt,
        updatedAt: nowIso(),
      });
      setEditingId(null);
      setError(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存标签失败。');
    } finally {
      setBusy(false);
    }
  };

  const deleteTag = async (id: string) => {
    if (!engine || busy) return;
    const tag = tags.find((item) => item.id === id);
    if (!tag) return;
    setBusy(true);
    try {
      for (const note of notes) {
        if (!note.tagIds.includes(id)) continue;
        await engine.upsert(COLLECTIONS.notes, note.id, {
          title: note.title,
          content: note.content,
          plainText: note.plainText,
          tagIds: note.tagIds.filter((tagId) => tagId !== id),
          pinned: note.pinned,
          createdAt: note.createdAt,
          updatedAt: nowIso(),
        });
      }
      await engine.removeDocument(COLLECTIONS.tags, id);
      if (editingId === id) setEditingId(null);
      setError(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除标签失败。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <AppText variant="heading">标签管理</AppText>
            <IconButton
              icon="close"
              accessibilityLabel="关闭标签管理"
              variant="ghost"
              onPress={onClose}
            />
          </View>

          <View style={styles.addRow}>
            <TextField
              value={newName}
              onChangeText={setNewName}
              placeholder="新标签名称"
              containerStyle={styles.nameInput}
            />
            <View style={styles.colorDots}>
              {TAG_COLORS.map((color) => (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={`选择颜色 ${color}`}
                  onPress={() => setNewColor(color)}
                  style={[
                    styles.colorDot,
                    { backgroundColor: color, borderColor: newColor === color ? colors.text : 'transparent' },
                  ]}
                />
              ))}
            </View>
            <Button title="添加" onPress={() => void addTag()} loading={busy} style={styles.addButton} />
          </View>

          {error ? (
            <AppText variant="small" tone="danger">
              {error}
            </AppText>
          ) : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {tags.length === 0 ? (
              <AppText variant="small" tone="secondary">
                还没有标签，先在上方创建一个。
              </AppText>
            ) : null}
            {tags.map((tag) => {
              const count = notes.filter((note) => note.tagIds.includes(tag.id)).length;
              const editing = editingId === tag.id;
              if (editing) {
                return (
                  <View key={tag.id} style={[styles.tagRow, { borderColor: colors.border }]}>
                    <View style={styles.editingRow}>
                      <TextField
                        value={editName}
                        onChangeText={setEditName}
                        placeholder="标签名称"
                        containerStyle={styles.nameInput}
                      />
                      <View style={styles.colorDots}>
                        {TAG_COLORS.map((color) => (
                          <Pressable
                            key={color}
                            accessibilityRole="button"
                            onPress={() => setEditColor(color)}
                            style={[
                              styles.colorDot,
                              { backgroundColor: color, borderColor: editColor === color ? colors.text : 'transparent' },
                            ]}
                          />
                        ))}
                      </View>
                    </View>
                    <View style={styles.editActions}>
                      <Button
                        title="取消"
                        variant="secondary"
                        onPress={() => setEditingId(null)}
                        style={styles.action}
                      />
                      <Button
                        title="保存"
                        onPress={() => void saveEdit()}
                        loading={busy}
                        style={styles.action}
                      />
                    </View>
                  </View>
                );
              }
              return (
                <View key={tag.id} style={[styles.tagRow, { borderColor: colors.border }]}>
                  <View style={styles.tagInfo}>
                    <View style={[styles.colorDot, { backgroundColor: tag.color }]} />
                    <View style={styles.tagText}>
                      <AppText variant="bodyStrong">{tag.name}</AppText>
                      <AppText variant="caption" tone="tertiary">
                        {count} 篇笔记
                      </AppText>
                    </View>
                  </View>
                  <View style={styles.rowActions}>
                    <IconButton
                      icon="create-outline"
                      accessibilityLabel={`编辑标签 ${tag.name}`}
                      variant="ghost"
                      onPress={() => startEdit(tag.id, tag.name, tag.color)}
                    />
                    <IconButton
                      icon="trash-outline"
                      accessibilityLabel={`删除标签 ${tag.name}`}
                      variant="ghost"
                      onPress={() => void deleteTag(tag.id)}
                      disabled={busy}
                    />
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '85%',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  nameInput: {
    flex: 1,
    minWidth: 140,
  },
  colorDots: {
    flexDirection: 'row',
    gap: 4,
  },
  colorDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
  },
  addButton: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  tagRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  tagInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  tagText: {
    gap: 2,
    flex: 1,
  },
  rowActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  editingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  editActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
    minHeight: 40,
  },
});
