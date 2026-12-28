import { describe, expect, it } from 'vitest';

import { shouldGuardEscape, type EscapeGuardInput } from '@/core/keyboard/escapeGuard';

const base: EscapeGuardInput = {
  key: 'Escape',
  isComposing: false,
  keyCode: 27,
  composing: false,
  recentlyComposed: false,
  editableFocus: false,
};

describe('shouldGuardEscape', () => {
  it('未编辑时允许 Esc 关闭弹窗', () => {
    expect(shouldGuardEscape(base)).toBe(false);
  });

  it('输入框或编辑器有焦点时不关闭', () => {
    expect(shouldGuardEscape({ ...base, editableFocus: true })).toBe(true);
  });

  it('拼音组合输入中不关闭', () => {
    expect(shouldGuardEscape({ ...base, composing: true })).toBe(true);
    expect(shouldGuardEscape({ ...base, isComposing: true })).toBe(true);
    expect(shouldGuardEscape({ ...base, keyCode: 229 })).toBe(true);
  });

  it('组合刚结束时的 keyup 仍不算关闭键', () => {
    expect(shouldGuardEscape({ ...base, recentlyComposed: true })).toBe(true);
  });

  it('其他按键不触发保护', () => {
    expect(shouldGuardEscape({ ...base, key: 'Enter', editableFocus: true })).toBe(false);
  });
});
