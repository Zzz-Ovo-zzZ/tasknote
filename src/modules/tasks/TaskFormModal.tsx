import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { newId } from '@/core/domain/ids';
import { COLLECTIONS, type Task } from '@/core/domain/models';
import { isValidDateKey, nowIso } from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { useActiveTimer } from './useTasks';

type TaskFormModalProps = {
  visible: boolean;
  task?: Task | null;
  defaultDate: string;
  onClose: () => void;
};

export function TaskFormModal({
  visible,
  task,
  defaultDate,
  onClose,
}: TaskFormModalProps) {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const activeTimer = useActiveTimer();

  const [title, setTitle] = useState(task?.title ?? '');
  const [plannedDate, setPlannedDate] = useState(task?.plannedDate ?? defaultDate);
  const [note, setNote] = useState(task?.note ?? '');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSave = async () => {
    if (busy) return;
    setError(undefined);
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('请输入任务名称。');
      return;
    }
    if (!isValidDateKey(plannedDate.trim())) {
      setError('计划日期格式应为 YYYY-MM-DD。');
      return;
    }
    if (!engine) {
      setError('同步尚未就绪，请稍后再试。');
      return;
    }

    setBusy(true);
    try {
      const now = nowIso();
      const id = task?.id ?? newId();
      await engine.upsert(COLLECTIONS.tasks, id, {
        title: trimmedTitle,
        plannedDate: plannedDate.trim(),
        note: note.trim(),
        createdAt: task?.createdAt ?? now,
        updatedAt: now,
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试。');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!task || busy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (activeTimer?.taskId === task.id) {
      setError('这个任务正在计时，请先结束计时再删除。');
      return;
    }
    if (!engine) {
      setError('同步尚未就绪，请稍后再试。');
      return;
    }
    setBusy(true);
    try {
      await engine.removeDocument(COLLECTIONS.tasks, task.id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败，请重试。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <AppText variant="heading">{task ? '编辑任务' : '新建任务'}</AppText>

          <TextField
            label="任务名称"
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              if (error) setError(undefined);
            }}
            placeholder="例如：整理书房"
            autoFocus
          />
          <TextField
            label="计划日期"
            value={plannedDate}
            onChangeText={(value) => {
              setPlannedDate(value);
              if (error) setError(undefined);
            }}
            placeholder="YYYY-MM-DD"
            hint="默认放在当前查看的日期"
            autoCapitalize="none"
          />
          <TextField
            label="备注（可选）"
            value={note}
            onChangeText={setNote}
            placeholder="补充说明"
            multiline
            style={styles.noteInput}
          />

          {error ? (
            <AppText variant="small" tone="danger">
              {error}
            </AppText>
          ) : null}

          <View style={styles.actions}>
            <Button title="取消" variant="secondary" onPress={onClose} style={styles.action} />
            <Button
              title={task ? '保存' : '创建'}
              onPress={() => void handleSave()}
              loading={busy}
              style={styles.action}
            />
          </View>

          {task ? (
            <Button
              title={confirmDelete ? '再次点击确认删除' : '删除任务'}
              variant="ghost"
              onPress={() => void handleDelete()}
              disabled={busy}
            />
          ) : null}
        </View>
      </KeyboardAvoidingView>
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
    maxWidth: 480,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.xl,
    gap: spacing.md,
  },
  noteInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  action: {
    flex: 1,
  },
});
