import { describe, expect, it } from 'vitest';

import { mapPasswordChangeError, validatePasswordChange } from '@/core/auth/password';

describe('修改密码校验', () => {
  it('校验必填、长度、一致性与新旧不同', () => {
    expect(
      validatePasswordChange({ currentPassword: '', newPassword: 'abcdef', confirmPassword: 'abcdef' })
    ).toBe('请输入当前密码。');
    expect(
      validatePasswordChange({ currentPassword: 'old', newPassword: 'abc', confirmPassword: 'abc' })
    ).toBe('新密码至少 6 位。');
    expect(
      validatePasswordChange({
        currentPassword: 'oldpassword',
        newPassword: 'oldpassword',
        confirmPassword: 'oldpassword',
      })
    ).toBe('新密码不能与当前密码相同。');
    expect(
      validatePasswordChange({ currentPassword: 'old', newPassword: 'abcdef', confirmPassword: 'abcdeg' })
    ).toBe('两次输入的新密码不一致。');
    expect(
      validatePasswordChange({ currentPassword: 'old', newPassword: 'abcdef', confirmPassword: 'abcdef' })
    ).toBeUndefined();
  });

  it('把 Supabase 错误映射为中文提示', () => {
    expect(mapPasswordChangeError('Invalid login credentials')).toBe('当前密码不正确。');
    expect(mapPasswordChangeError('New password should be different from the old password.')).toBe(
      '新密码不能与当前密码相同。'
    );
    expect(mapPasswordChangeError('Password should be at least 6 characters.')).toContain(
      '新密码不符合要求'
    );
    expect(mapPasswordChangeError('Too many requests')).toBe('尝试次数过多，请稍后再试。');
  });
});
