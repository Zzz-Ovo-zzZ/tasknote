import type { Task, TaskCompletion, TaskRecurrence } from '@/core/domain/models';

export const RECURRENCE_OPTIONS: { value: TaskRecurrence; label: string }[] = [
  { value: 'none', label: '不重复' },
  { value: 'daily', label: '每天' },
  { value: 'weekdays', label: '每个工作日' },
];

export function recurrenceLabel(recurrence: TaskRecurrence) {
  if (recurrence === 'daily') return '每天';
  if (recurrence === 'weekdays') return '工作日';
  return '';
}

export function isWeekdayDateKey(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  const day = date.getUTCDay();
  return day >= 1 && day <= 5;
}

/** 按计划日期动态判断任务当天是否出现，不为未来日期预生成任务。 */
export function taskOccursOnDate(
  task: Pick<Task, 'plannedDate' | 'recurrence'>,
  dateKey: string
) {
  if (task.recurrence === 'none') return task.plannedDate === dateKey;
  if (dateKey < task.plannedDate) return false;
  if (task.recurrence === 'weekdays') return isWeekdayDateKey(dateKey);
  return true;
}

function compareIncompleteOrder(a: Task, b: Task) {
  const aOrdered = a.sortOrder !== null;
  const bOrdered = b.sortOrder !== null;
  if (aOrdered && bOrdered && a.sortOrder !== b.sortOrder) {
    return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
  }
  if (aOrdered !== bOrdered) return aOrdered ? -1 : 1;
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

export function orderTasksForDate(
  tasks: Task[],
  completions: Map<string, TaskCompletion>
) {
  const incomplete: Task[] = [];
  const completed: Task[] = [];
  for (const task of tasks) {
    if (completions.has(task.id)) completed.push(task);
    else incomplete.push(task);
  }
  incomplete.sort(compareIncompleteOrder);
  completed.sort((a, b) => {
    const aTime = completions.get(a.id)?.completedAt ?? '';
    const bTime = completions.get(b.id)?.completedAt ?? '';
    return bTime.localeCompare(aTime) || compareIncompleteOrder(a, b);
  });
  return { incomplete, completed };
}

/** 新建的一次性任务插入未完成区最上面；循环任务不调用此函数。 */
export function nextSortOrderForNewOneOff(
  tasksOnDate: Task[],
  completions: Map<string, TaskCompletion>
) {
  const orders = tasksOnDate
    .filter((task) => !completions.has(task.id) && task.sortOrder !== null)
    .map((task) => task.sortOrder as number);
  return (orders.length > 0 ? Math.min(...orders) : 0) - 1;
}

export function moveIdToIndex(ids: string[], fromIndex: number, toIndex: number) {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= ids.length ||
    toIndex >= ids.length ||
    fromIndex === toIndex
  ) {
    return [...ids];
  }
  const next = [...ids];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
