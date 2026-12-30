import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { Task, TimerActive, TimerSession } from '@/core/domain/models';
import { formatDurationSummary } from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { spacing } from '@/core/theme/tokens';

import { recurrenceLabel } from './taskRules';

type TaskCardProps = {
  task: Task;
  sessions: TimerSession[];
  activeTimer: TimerActive | null;
  dateKey: string;
  completed: boolean;
  isFuture: boolean;
  dragHandle?: ReactNode;
  onEdit: () => void;
};

export function TaskCard({
  task,
  sessions,
  activeTimer,
  dateKey,
  completed,
  isFuture,
  dragHandle,
  onEdit,
}: TaskCardProps) {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const [busy, setBusy] = useState(false);
  const [completionBusy, setCompletionBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const isActive = activeTimer?.taskId === task.id;
  const anotherActive = Boolean(activeTimer) && !isActive;
  const taskSessions = sessions.filter((session) => session.taskId === task.id);
  const totalSeconds = taskSessions.reduce(
    (total, session) => total + session.durationSeconds,
    0
  );

  const handleTimerAction = async () => {
    if (busy || !engine || anotherActive) return;
    setBusy(true);
    setError(undefined);
    try {
      if (isActive) {
        await engine.stopTimer();
      } else {
        await engine.startTimer(task.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '计时操作失败。');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCompletion = async () => {
    if (completionBusy || !engine) return;
    setCompletionBusy(true);
    setError(undefined);
    try {
      await engine.setTaskCompletion(task.id, dateKey, !completed);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '更新完成状态失败。');
    } finally {
      setCompletionBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.mainRow}>
        <View style={styles.leading}>
          {dragHandle}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              completed ? `取消完成任务 ${task.title}` : `标记完成任务 ${task.title}`
            }
            accessibilityState={{ selected: completed }}
            disabled={completionBusy || !engine}
            hitSlop={8}
            onPress={() => void handleToggleCompletion()}
            style={[
              styles.completionDot,
              {
                borderColor: completed
                  ? colors.success
                  : isFuture
                    ? colors.textTertiary
                    : colors.danger,
                backgroundColor: completed
                  ? colors.success
                  : isFuture
                    ? 'transparent'
                    : colors.danger,
                opacity: completionBusy ? 0.6 : 1,
              },
            ]}>
            {completed ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`编辑任务 ${task.title}`}
          onPress={onEdit}
          style={styles.content}>
          <View style={styles.titleRow}>
            <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
              {task.title}
            </AppText>
            {task.recurrence !== 'none' ? (
              <View style={[styles.recurrenceBadge, { backgroundColor: colors.surfaceMuted }]}>
                <AppText variant="caption" tone="secondary">
                  {recurrenceLabel(task.recurrence)}
                </AppText>
              </View>
            ) : null}
            {isActive ? (
              <View style={[styles.activeBadge, { backgroundColor: colors.accentSoft }]}>
                <View style={[styles.activeDot, { backgroundColor: colors.accent }]} />
                <AppText variant="caption" tone="accent">
                  计时中
                </AppText>
              </View>
            ) : null}
          </View>
          {task.note ? (
            <AppText variant="small" tone="secondary" numberOfLines={2}>
              {task.note}
            </AppText>
          ) : null}
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={14} color={colors.textTertiary} />
            <AppText variant="caption" tone="tertiary">
              {taskSessions.length > 0
                ? `当天 ${formatDurationSummary(totalSeconds)} · ${taskSessions.length} 次`
                : '当天暂无计时'}
            </AppText>
          </View>
        </Pressable>

        <Button
          title={isActive ? '结束' : anotherActive ? '计时中' : '开始'}
          icon={isActive ? 'stop-outline' : 'play-outline'}
          variant={isActive ? 'danger' : anotherActive ? 'secondary' : 'primary'}
          onPress={() => void handleTimerAction()}
          loading={busy}
          disabled={busy || !engine || anotherActive}
          style={styles.actionButton}
        />
      </View>
      {error ? (
        <AppText variant="small" tone="danger">
          {error}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  leading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 1,
  },
  completionDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  title: {
    flexShrink: 1,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  recurrenceBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  actionButton: {
    minWidth: 82,
    paddingHorizontal: spacing.md,
  },
});
