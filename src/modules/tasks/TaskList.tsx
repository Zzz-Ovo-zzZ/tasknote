import { Ionicons } from '@expo/vector-icons';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import type {
  Task,
  TaskCompletion,
  TimerActive,
  TimerSession,
} from '@/core/domain/models';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { spacing } from '@/core/theme/tokens';

import { TaskCard } from './TaskCard';
import { moveIdToIndex } from './taskRules';

type TaskListProps = {
  incompleteTasks: Task[];
  completedTasks: Task[];
  sessions: TimerSession[];
  activeTimer: TimerActive | null;
  completionMap: Map<string, TaskCompletion>;
  selectedDate: string;
  today: string;
  onEdit: (task: Task) => void;
  onReorder: (orderedIds: string[]) => void;
};

type DragState = {
  id: string;
  startIndex: number;
  targetIndex: number;
  dy: number;
};

type TaskDragHandleProps = {
  taskId: string;
  startIndex: number;
  color: string;
  onStart: (id: string, startIndex: number) => void;
  onMove: (id: string, dy: number) => void;
  onEnd: (id: string) => void;
};

function TaskDragHandle({
  taskId,
  startIndex,
  color,
  onStart,
  onMove,
  onEnd,
}: TaskDragHandleProps) {
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => onStart(taskId, startIndex),
        onPanResponderMove: (_event, gestureState) => onMove(taskId, gestureState.dy),
        onPanResponderRelease: () => onEnd(taskId),
        onPanResponderTerminate: () => onEnd(taskId),
      }),
    [onStart, onMove, onEnd, taskId, startIndex]
  );

  return (
    <View
      {...panResponder.panHandlers}
      accessibilityRole="button"
      accessibilityLabel="拖动排序"
      style={styles.dragHandle}>
      <Ionicons name="reorder-three-outline" size={20} color={color} />
    </View>
  );
}

export function TaskList({
  incompleteTasks,
  completedTasks,
  sessions,
  activeTimer,
  completionMap,
  selectedDate,
  today,
  onEdit,
  onReorder,
}: TaskListProps) {
  const { colors } = useAppTheme();
  const [layouts, setLayouts] = useState<Record<string, { y: number; height: number }>>(
    {}
  );
  const dragRef = useRef<DragState | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const recordLayout = useCallback((taskId: string, event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setLayouts((previous) => {
      const existing = previous[taskId];
      if (existing && existing.y === y && existing.height === height) return previous;
      return { ...previous, [taskId]: { y, height } };
    });
  }, []);

  const startDrag = useCallback((id: string, startIndex: number) => {
    if (dragRef.current) return;
    const next: DragState = { id, startIndex, targetIndex: startIndex, dy: 0 };
    dragRef.current = next;
    setDrag(next);
  }, []);

  const moveDrag = useCallback((id: string, dy: number) => {
    const current = dragRef.current;
    if (!current || current.id !== id) return;
    const own = layouts[id];
    if (!own) return;
    const draggedCenter = own.y + own.height / 2 + dy;
    const others = incompleteTasks.filter((task) => task.id !== id);
    let targetIndex = 0;
    for (const task of others) {
      const layout = layouts[task.id];
      if (!layout) break;
      if (draggedCenter > layout.y + layout.height / 2) targetIndex += 1;
      else break;
    }
    const next: DragState = { ...current, dy, targetIndex };
    dragRef.current = next;
    setDrag(next);
  }, [incompleteTasks, layouts]);

  const endDrag = useCallback((id: string) => {
    const current = dragRef.current;
    if (!current || current.id !== id) return;
    dragRef.current = null;
    setDrag(null);
    if (current.startIndex === current.targetIndex) return;
    const ids = incompleteTasks.map((task) => task.id);
    void onReorder(moveIdToIndex(ids, current.startIndex, current.targetIndex));
  }, [incompleteTasks, onReorder]);

  const indicatorTop = (() => {
    if (!drag) return null;
    const others = incompleteTasks.filter((task) => task.id !== drag.id);
    if (others.length === 0) return null;
    if (drag.targetIndex < others.length) {
      const layout = layouts[others[drag.targetIndex].id];
      return layout ? Math.max(0, layout.y - 4) : null;
    }
    const last = layouts[others[others.length - 1].id];
    return last ? last.y + last.height + 2 : null;
  })();

  return (
    <View style={styles.list}>
      {incompleteTasks.map((task, index) => (
        <View
          key={task.id}
          onLayout={(event) => recordLayout(task.id, event)}
          style={[
            drag?.id === task.id
              ? {
                  transform: [{ translateY: drag.dy }],
                  opacity: 0.92,
                  zIndex: 10,
                  elevation: 4,
                }
              : null,
          ]}>
          <TaskCard
            task={task}
            sessions={sessions}
            activeTimer={activeTimer}
            dateKey={selectedDate}
            completed={false}
            isFuture={selectedDate > today}
            dragHandle={
              incompleteTasks.length > 1 ? (
                <TaskDragHandle
                  taskId={task.id}
                  startIndex={index}
                  color={colors.textTertiary}
                  onStart={startDrag}
                  onMove={moveDrag}
                  onEnd={endDrag}
                />
              ) : undefined
            }
            onEdit={() => onEdit(task)}
          />
        </View>
      ))}

      {completedTasks.map((task) => (
        <View key={task.id} onLayout={(event) => recordLayout(task.id, event)}>
          <TaskCard
            task={task}
            sessions={sessions}
            activeTimer={activeTimer}
            dateKey={selectedDate}
            completed={completionMap.has(task.id)}
            isFuture={selectedDate > today}
            onEdit={() => onEdit(task)}
          />
        </View>
      ))}

      {indicatorTop !== null ? (
        <View
          pointerEvents="none"
          style={[
            styles.dropIndicator,
            { top: indicatorTop, backgroundColor: colors.accent },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    position: 'relative',
    gap: spacing.md,
  },
  dragHandle: {
    width: 22,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
  dropIndicator: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    borderRadius: 1,
  },
});
