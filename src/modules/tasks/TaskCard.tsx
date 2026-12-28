import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { Task, TimerActive, TimerSession } from '@/core/domain/models';
import { formatDurationSummary } from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { spacing } from '@/core/theme/tokens';

type TaskCardProps = {
  task: Task;
  sessions: TimerSession[];
  activeTimer: TimerActive | null;
  onEdit: () => void;
};

export function TaskCard({ task, sessions, activeTimer, onEdit }: TaskCardProps) {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const [busy, setBusy] = useState(false);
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

  return (
    <Card style={styles.card}>
      <View style={styles.mainRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`编辑任务 ${task.title}`}
          onPress={onEdit}
          style={styles.content}>
          <View style={styles.titleRow}>
            <AppText variant="bodyStrong" numberOfLines={2} style={styles.title}>
              {task.title}
            </AppText>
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
    gap: spacing.md,
  },
  content: {
    flex: 1,
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
