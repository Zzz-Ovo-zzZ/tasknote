export const MIN_PASSWORD_LENGTH = 6;

export type PasswordChangeInput = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export function validatePasswordChange(input: PasswordChangeInput): string | undefined {
  if (!input.currentPassword) return '请输入当前密码。';
  if (!input.newPassword) return '请输入新密码。';
  if (input.newPassword === input.currentPassword) {
    return '新密码不能与当前密码相同。';
  }
  if (input.newPassword.length < MIN_PASSWORD_LENGTH) {
    return `新密码至少 ${MIN_PASSWORD_LENGTH} 位。`;
  }
  if (input.confirmPassword !== input.newPassword) {
    return '两次输入的新密码不一致。';
  }
  return undefined;
}

export function mapPasswordChangeError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes('invalid login credentials')) return '当前密码不正确。';
  if (normalized.includes('rate limit') || normalized.includes('too many')) {
    return '尝试次数过多，请稍后再试。';
  }
  if (
    normalized.includes('different from the old') ||
    normalized.includes('same as the old') ||
    normalized.includes('should be different')
  ) {
    return '新密码不能与当前密码相同。';
  }
  if (
    normalized.includes('weak password') ||
    normalized.includes('password is too short') ||
    normalized.includes('password should be')
  ) {
    return `新密码不符合要求，请至少输入 ${MIN_PASSWORD_LENGTH} 位。`;
  }
  if (normalized.includes('network') || normalized.includes('fetch')) {
    return '网络异常，请检查网络后重试。';
  }
  return `修改密码失败：${message}`;
}
