import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { validatePasswordChange } from './password';
import { useSession } from './SessionProvider';

type ChangePasswordModalProps = {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
};

export function ChangePasswordModal({
  visible,
  onClose,
  onSuccess,
}: ChangePasswordModalProps) {
  const { colors } = useAppTheme();
  const { changePassword } = useSession();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(undefined);
  };

  const handleClose = () => {
    if (busy) return;
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (busy) return;
    const validation = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    setError(undefined);
    const result = await changePassword(currentPassword, newPassword);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    reset();
    onSuccess?.();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText variant="heading">修改密码</AppText>
              <AppText variant="small" tone="secondary">
                修改密码不会退出当前设备，其他设备下次登录时使用新密码。
              </AppText>
            </View>
            <IconButton
              icon="close"
              accessibilityLabel="关闭修改密码"
              variant="ghost"
              onPress={handleClose}
              disabled={busy}
            />
          </View>
          <ScrollView
            style={styles.form}
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled">
            <TextField
              label="当前密码"
              value={currentPassword}
              onChangeText={(value) => {
                setCurrentPassword(value);
                if (error) setError(undefined);
              }}
              placeholder="输入当前密码"
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              editable={!busy}
            />
            <TextField
              label="新密码"
              value={newPassword}
              onChangeText={(value) => {
                setNewPassword(value);
                if (error) setError(undefined);
              }}
              placeholder="至少 6 位"
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              editable={!busy}
            />
            <TextField
              label="确认新密码"
              value={confirmPassword}
              onChangeText={(value) => {
                setConfirmPassword(value);
                if (error) setError(undefined);
              }}
              placeholder="再次输入新密码"
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              editable={!busy}
              onSubmitEditing={() => {
                void handleSubmit();
              }}
              error={error}
            />
            <View style={styles.actions}>
              <Button
                title="取消"
                variant="secondary"
                onPress={handleClose}
                disabled={busy}
                style={styles.action}
              />
              <Button
                title="确认修改"
                onPress={() => {
                  void handleSubmit();
                }}
                loading={busy}
                disabled={busy}
                style={styles.action}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  form: {
    flexGrow: 0,
  },
  formContent: {
    gap: spacing.md,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  action: {
    flex: 1,
  },
});
