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
import { COLLECTIONS, type Task, type TaskRecurrence } from '@/core/domain/models';
import { isValidDateKey, nowIso, todayKey } from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { RECURRENCE_OPTIONS, nextSortOrderForNewOneOff } from './taskRules';
import {
  useActiveTimer,
  useTaskCompletionsForDate,
  useTaskMap,
  useTasksForDate,
} from './useTasks';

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
  const [recurrence, setRecurrence] = useState<TaskRecurrence>(
    task?.recurrence ?? 'none'
  );
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingAutoStart, setPendingAutoStart] = useState<{
    taskId: string;
    activeTaskTitle: string;
  } | null>(null);

  const lookupDate = isValidDateKey(plannedDate.trim()) ? plannedDate.trim() : defaultDate;
  const tasksOnDate = useTasksForDate(lookupDate);
  const completionsOnDate = useTaskCompletionsForDate(lookupDate);
  const taskMap = useTaskMap();

  const handleSave = async () => {
    if (busy || pendingAutoStart) return;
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
      const isNew = !task;
      const planned = plannedDate.trim();
      const isToday = planned === todayKey();
      const sortOrder = task
        ? task.sortOrder
        : recurrence === 'none'
          ? nextSortOrderForNewOneOff(tasksOnDate, completionsOnDate)
          : null;
      await engine.upsert(COLLECTIONS.tasks, id, {
        title: trimmedTitle,
        plannedDate: planned,
        note: note.trim(),
        recurrence,
        sortOrder,
        createdAt: task?.createdAt ?? now,
        updatedAt: now,
      });

      if (!isNew || !isToday) {
        onClose();
        return;
      }

      if (activeTimer && activeTimer.taskId !== id) {
        setPendingAutoStart({
          taskId: id,
          activeTaskTitle: taskMap.get(activeTimer.taskId)?.title ?? '其他任务',
        });
        return;
      }

      await engine.startTimer(id);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试。');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAutoStart = async () => {
    if (busy || !pendingAutoStart) return;
    if (!engine) {
      setError('同步尚未就绪，请稍后再试。');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      if (activeTimer && activeTimer.taskId !== pendingAutoStart.taskId) {
        await engine.stopTimer();
      }
      await engine.startTimer(pendingAutoStart.taskId);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '开始计时失败，请重试。');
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
            editable={!pendingAutoStart}
            onChangeText={(value) => {
              setTitle(value);
              if (error) setError(undefined);
            }}
            placeholder="例如：整理书房"
            autoFocus
          />
          <TextField
            label={recurrence === 'none' ? '计划日期' : '开始日期'}
            value={plannedDate}
            editable={!pendingAutoStart}
            onChangeText={(value) => {
              setPlannedDate(value);
              if (error) setError(undefined);
            }}
            placeholder="YYYY-MM-DD"
            hint={recurrence === 'none' ? '默认放在当前查看的日期' : '循环任务从这一天开始出现'}
            autoCapitalize="none"
          />
          <View style={styles.recurrenceBlock}>
            <AppText variant="label" tone="secondary">
              重复
            </AppText>
            <View style={styles.recurrenceOptions}>
              {RECURRENCE_OPTIONS.map((option) => {
                const selected = recurrence === option.value;
                return (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={Boolean(pendingAutoStart)}
                    onPress={() => {
                      setRecurrence(option.value);
                      if (error) setError(undefined);
                    }}
                    style={[
                      styles.recurrenceChip,
                      {
                        borderColor: selected ? colors.accent : colors.border,
                        backgroundColor: selected ? colors.accentSoft : colors.surface,
                      },
                    ]}>
                    <AppText variant="smallStrong" tone={selected ? 'accent' : 'secondary'}>
                      {option.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <AppText variant="caption" tone="tertiary">
              工作日按周一至周五计算；循环任务从开始日期起出现。
            </AppText>
          </View>
          <TextField
            label="备注（可选）"
            value={note}
            editable={!pendingAutoStart}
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

          {pendingAutoStart ? (
            <View
              style={[
                styles.confirmBox,
                { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
              ]}>
              <AppText variant="smallStrong">是否切换计时？</AppText>
              <AppText variant="small" tone="secondary">
                已有计时正在进行（{pendingAutoStart.activeTaskTitle}）。结束原计时后，原任务会自动标记完成，再开始新任务计时。
              </AppText>
              <View style={styles.actions}>
                <Button
                  title="暂不开始"
                  variant="secondary"
                  onPress={onClose}
                  disabled={busy}
                  style={styles.action}
                />
                <Button
                  title="结束原计时并开始"
                  onPress={() => void handleConfirmAutoStart()}
                  loading={busy}
                  style={styles.action}
                />
              </View>
            </View>
          ) : (
            <>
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
            </>
          )}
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
  recurrenceBlock: {
    gap: spacing.xs,
  },
  recurrenceOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  recurrenceChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  confirmBox: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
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
