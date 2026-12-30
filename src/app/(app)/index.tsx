import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { DatePickerModal } from '@/components/ui/DatePickerModal';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { SyncStatusBadge } from '@/components/ui/SyncStatusBadge';
import { COLLECTIONS, type Task } from '@/core/domain/models';
import {
  addDays,
  formatDateLabel,
  formatDurationSummary,
  formatTimerRange,
  nowIso,
  todayKey,
} from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { spacing } from '@/core/theme/tokens';
import { ActiveTimerCard } from '@/modules/tasks/ActiveTimerCard';
import { TaskFormModal } from '@/modules/tasks/TaskFormModal';
import { TaskList } from '@/modules/tasks/TaskList';
import { orderTasksForDate } from '@/modules/tasks/taskRules';
import {
  useActiveTimer,
  useSessionsForDate,
  useTaskCompletionsForDate,
  useTaskMap,
  useTasksForDate,
} from '@/modules/tasks/useTasks';

export default function PlansScreen() {
  const { colors } = useAppTheme();
  const [selectedDate, setSelectedDate] = useState(() => todayKey());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const today = todayKey();
  const tasks = useTasksForDate(selectedDate);
  const sessions = useSessionsForDate(selectedDate);
  const taskMap = useTaskMap();
  const completionMap = useTaskCompletionsForDate(selectedDate);
  const activeTimer = useActiveTimer();
  const engine = useSyncEngine();
  const { incomplete: incompleteTasks, completed: completedTasks } = orderTasksForDate(
    tasks,
    completionMap
  );
  const totalSeconds = sessions.reduce(
    (total, session) => total + session.durationSeconds,
    0
  );

  const openCreate = () => {
    setEditingTask(null);
    setEditorOpen(true);
  };

  const openEdit = (task: Task) => {
    setEditingTask(task);
    setEditorOpen(true);
  };

  const handleReorder = async (orderedIds: string[]) => {
    if (!engine) return;
    for (let index = 0; index < orderedIds.length; index += 1) {
      const task = taskMap.get(orderedIds[index]);
      if (!task) continue;
      const { id, ...data } = task;
      await engine.upsert(COLLECTIONS.tasks, id, {
        ...data,
        sortOrder: index,
        updatedAt: nowIso(),
      });
    }
  };

  return (
    <Screen scroll contentStyle={styles.content}>
      <PageHeader
        title="计划"
        subtitle="开始计时，自动记录到当天"
        right={
          <View style={styles.headerRight}>
            <SyncStatusBadge />
            <IconButton
              icon="add"
              accessibilityLabel="新建任务"
              variant="accent"
              onPress={openCreate}
            />
          </View>
        }
      />

      <Card padding={spacing.sm} style={styles.dateBar}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel="前一天"
          variant="ghost"
          onPress={() => setSelectedDate((current) => addDays(current, -1))}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="选择日期"
          onPress={() => setPickerOpen(true)}
          style={styles.dateLabel}>
          <AppText variant="bodyStrong">{formatDateLabel(selectedDate)}</AppText>
          <AppText variant="caption" tone="secondary">
            {selectedDate === today ? '今天' : selectedDate}
          </AppText>
        </Pressable>
        <IconButton
          icon="chevron-forward"
          accessibilityLabel="后一天"
          variant="ghost"
          onPress={() => setSelectedDate((current) => addDays(current, 1))}
        />
        {selectedDate !== today ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedDate(today)}
            style={styles.todayLink}>
            <AppText variant="smallStrong" tone="accent">
              今天
            </AppText>
          </Pressable>
        ) : null}
      </Card>

      {activeTimer ? (
        <ActiveTimerCard
          active={activeTimer}
          taskTitle={taskMap.get(activeTimer.taskId)?.title ?? '任务已删除'}
        />
      ) : null}

      <View style={styles.sectionHeader}>
        <AppText variant="heading">计划任务</AppText>
        <AppText variant="caption" tone="tertiary">
          {tasks.length} 项
        </AppText>
      </View>

      {tasks.length === 0 ? (
        <Card>
          <EmptyState
            icon="checkmark-circle-outline"
            title="这一天还没有计划"
            description="点右上角的 + 新建一个任务；之后可以开始计时并自动留档。"
          />
        </Card>
      ) : (
        <TaskList
          incompleteTasks={incompleteTasks}
          completedTasks={completedTasks}
          sessions={sessions}
          activeTimer={activeTimer}
          completionMap={completionMap}
          selectedDate={selectedDate}
          today={today}
          onEdit={openEdit}
          onReorder={handleReorder}
        />
      )}

      <View style={styles.sectionHeader}>
        <AppText variant="heading">当日计时记录</AppText>
        <AppText variant="caption" tone="secondary">
          合计 {formatDurationSummary(totalSeconds)}
        </AppText>
      </View>

      {sessions.length === 0 ? (
        <Card>
          <AppText variant="small" tone="secondary">
            还没有计时记录。开始一个任务后会显示在这里。
          </AppText>
        </Card>
      ) : (
        <Card padding={0}>
          {sessions.map((session, index) => (
            <View
              key={session.id}
              style={[
                styles.sessionRow,
                index < sessions.length - 1 && {
                  borderBottomColor: colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
              ]}>
              <View style={styles.sessionTime}>
                <AppText variant="smallStrong">{formatTimerRange(session.startedAt, session.endedAt)}</AppText>
                <AppText variant="caption" tone="tertiary">
                  {taskMap.get(session.taskId)?.title ?? '已删除任务'}
                </AppText>
              </View>
              <AppText variant="bodyStrong" tone="accent">
                {formatDurationSummary(session.durationSeconds)}
              </AppText>
            </View>
          ))}
        </Card>
      )}

      {editorOpen ? (
        <TaskFormModal
          visible
          task={editingTask}
          defaultDate={selectedDate}
          onClose={() => setEditorOpen(false)}
        />
      ) : null}

      {pickerOpen ? (
        <DatePickerModal
          visible
          selectedDate={selectedDate}
          onSelect={setSelectedDate}
          onClose={() => setPickerOpen(false)}
        />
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
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dateLabel: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: spacing.xs,
  },
  todayLink: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  sessionTime: {
    flex: 1,
    gap: 2,
  },
});
