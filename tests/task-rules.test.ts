import { describe, expect, it } from 'vitest';

import type { Task, TaskCompletion } from '@/core/domain/models';
import {
  moveIdToIndex,
  nextSortOrderForNewOneOff,
  orderTasksForDate,
  taskOccursOnDate,
} from '@/modules/tasks/taskRules';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: '测试任务',
    plannedDate: '2026-12-30',
    note: '',
    recurrence: 'none',
    sortOrder: null,
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    ...overrides,
  };
}

function makeCompletion(
  taskId: string,
  dateKey: string,
  completedAt: string
): TaskCompletion {
  return {
    id: `${taskId}:${dateKey}`,
    taskId,
    dateKey,
    completedAt,
  };
}

describe('任务循环规则', () => {
  it('不重复任务只出现在计划日期', () => {
    const task = makeTask({ plannedDate: '2026-12-30', recurrence: 'none' });
    expect(taskOccursOnDate(task, '2026-12-29')).toBe(false);
    expect(taskOccursOnDate(task, '2026-12-30')).toBe(true);
    expect(taskOccursOnDate(task, '2026-12-31')).toBe(false);
  });

  it('每天任务从开始日期起每天出现', () => {
    const task = makeTask({ plannedDate: '2026-12-30', recurrence: 'daily' });
    expect(taskOccursOnDate(task, '2026-12-29')).toBe(false);
    expect(taskOccursOnDate(task, '2026-12-30')).toBe(true);
    expect(taskOccursOnDate(task, '2027-01-03')).toBe(true);
  });

  it('工作日任务只在周一至周五出现', () => {
    const task = makeTask({ plannedDate: '2026-12-28', recurrence: 'weekdays' });
    expect(taskOccursOnDate(task, '2026-12-28')).toBe(true); // 周一
    expect(taskOccursOnDate(task, '2027-01-01')).toBe(true); // 周五
    expect(taskOccursOnDate(task, '2027-01-02')).toBe(false); // 周六
    expect(taskOccursOnDate(task, '2027-01-03')).toBe(false); // 周日
    expect(taskOccursOnDate(task, '2026-12-27')).toBe(false); // 早于开始日期
  });
});

describe('任务排序规则', () => {
  it('未完成按手动顺序、创建时间排列，已完成固定在底部并按完成时间倒序', () => {
    const tasks = [
      makeTask({ id: 'a', createdAt: '2026-12-30T01:00:00.000Z', sortOrder: null }),
      makeTask({ id: 'b', createdAt: '2026-12-30T02:00:00.000Z', sortOrder: 2 }),
      makeTask({ id: 'c', createdAt: '2026-12-30T03:00:00.000Z', sortOrder: 1 }),
      makeTask({ id: 'd', createdAt: '2026-12-30T04:00:00.000Z', sortOrder: 0 }),
      makeTask({ id: 'e', createdAt: '2026-12-30T05:00:00.000Z', sortOrder: null }),
    ];
    const completions = new Map<string, TaskCompletion>([
      ['d', makeCompletion('d', '2026-12-30', '2026-12-30T10:00:00.000Z')],
      ['e', makeCompletion('e', '2026-12-30', '2026-12-30T11:00:00.000Z')],
    ]);
    const result = orderTasksForDate(tasks, completions);
    expect(result.incomplete.map((task) => task.id)).toEqual(['c', 'b', 'a']);
    expect(result.completed.map((task) => task.id)).toEqual(['e', 'd']);
  });

  it('新建一次性任务排到未完成最上面，不计已完成任务的顺序', () => {
    const tasks = [
      makeTask({ id: 'a', sortOrder: 0 }),
      makeTask({ id: 'b', sortOrder: 5 }),
      makeTask({ id: 'c', sortOrder: -10 }),
    ];
    const completions = new Map<string, TaskCompletion>([
      ['c', makeCompletion('c', '2026-12-30', '2026-12-30T10:00:00.000Z')],
    ]);
    expect(nextSortOrderForNewOneOff(tasks, completions)).toBe(-1);
    expect(nextSortOrderForNewOneOff([], completions)).toBe(-1);
  });

  it('拖拽移动索引时原地不动或越界返回原数组副本', () => {
    const ids = ['a', 'b', 'c'];
    expect(moveIdToIndex(ids, 0, 0)).toEqual(['a', 'b', 'c']);
    expect(moveIdToIndex(ids, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveIdToIndex(ids, 0, 5)).toEqual(['a', 'b', 'c']);
    expect(ids).toEqual(['a', 'b', 'c']);
  });
});
