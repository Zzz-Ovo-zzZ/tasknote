import { describe, expect, it } from 'vitest';

import { noteDataSchema } from '@/core/domain/models';
import { htmlToPlainText, summarizeText } from '@/core/domain/text';
import {
  addDays,
  dateKeyInTimeZone,
  formatDateLabel,
  formatDuration,
  formatDurationSummary,
  secondsBetween,
  todayKey,
} from '@/core/domain/time';

describe('日期与计时工具', () => {
  it('按中国时区计算日期并支持跨月', () => {
    expect(dateKeyInTimeZone('2026-12-27T15:59:00.000Z')).toBe('2026-12-27');
    expect(dateKeyInTimeZone('2026-12-27T16:01:00.000Z')).toBe('2026-12-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(formatDateLabel('2026-12-28')).toBe('12月28日星期一');
  });

  it('计算时长并格式化', () => {
    expect(secondsBetween('2026-12-27T10:00:00.000Z', '2026-12-27T10:01:05.000Z')).toBe(65);
    expect(secondsBetween('2026-12-27T10:01:00.000Z', '2026-12-27T10:00:00.000Z')).toBe(0);
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatDurationSummary(3661)).toBe('1 小时 1 分');
    expect(formatDurationSummary(59)).toBe('59 秒');
    expect(todayKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('笔记内容工具', () => {
  it('从 HTML 提取用于搜索的纯文本', () => {
    const text = htmlToPlainText('<h2>标题</h2><p>第一行<br>第二行 &amp; 更多</p><ul><li>项目一</li></ul>');
    expect(text).toContain('标题');
    expect(text).toContain('第一行\n第二行 & 更多');
    expect(text).toContain('• 项目一');
  });

  it('生成列表摘要', () => {
    expect(summarizeText('a'.repeat(200), 10)).toBe('aaaaaaaaaa…');
  });

  it('解析笔记数据时提供默认字段', () => {
    const result = noteDataSchema.safeParse({
      title: '测试',
      createdAt: '2026-12-27T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.content).toBe('');
      expect(result.data.tagIds).toEqual([]);
      expect(result.data.pinned).toBe(false);
    }
  });
});
