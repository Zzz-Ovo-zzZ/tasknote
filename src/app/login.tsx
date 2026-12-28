import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { useSession } from '@/core/auth/SessionProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';

export default function LoginScreen() {
  const { colors } = useAppTheme();
  const { signIn, isConfigured } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const handleSignIn = async () => {
    if (busy) return;
    setError(undefined);
    if (!email.trim()) {
      setError('请输入邮箱。');
      return;
    }
    if (!password) {
      setError('请输入密码。');
      return;
    }
    setBusy(true);
    const result = await signIn(email, password);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    router.replace('/');
  };

  return (
    <Screen scroll contentStyle={styles.screenContent}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardArea}>
        <View style={styles.cardContainer}>
          <View style={[styles.logo, { backgroundColor: colors.accent }]}>
            <Ionicons name="checkmark-done" size={30} color={colors.accentText} />
          </View>
          <AppText variant="title" style={styles.title}>
            计划笔记
          </AppText>
          <AppText variant="small" tone="secondary" style={styles.subtitle}>
            任务计时 · 标签笔记 · 实时同步
          </AppText>

          {!isConfigured ? (
            <Card style={styles.card}>
              <AppText variant="subheading">还需要配置 Supabase</AppText>
              <AppText variant="small" tone="secondary" style={styles.note}>
                把 .env.example 复制为 .env.local，填入项目 URL 和 Publishable key，然后重启 Expo。
              </AppText>
              <View style={[styles.codeBlock, { backgroundColor: colors.surfaceMuted }]}>
                <AppText variant="caption" tone="secondary">
                  EXPO_PUBLIC_SUPABASE_URL=...
                </AppText>
                <AppText variant="caption" tone="secondary">
                  EXPO_PUBLIC_SUPABASE_ANON_KEY=...
                </AppText>
              </View>
            </Card>
          ) : (
            <Card style={styles.card}>
              <View style={styles.form}>
                <TextField
                  label="邮箱"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    if (error) setError(undefined);
                  }}
                  placeholder="you@example.com"
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  returnKeyType="next"
                />
                <TextField
                  label="密码"
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    if (error) setError(undefined);
                  }}
                  placeholder="输入密码"
                  secureTextEntry
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="go"
                  onSubmitEditing={() => {
                    void handleSignIn();
                  }}
                  error={error}
                />
                <Button
                  title="登录"
                  onPress={() => {
                    void handleSignIn();
                  }}
                  loading={busy}
                  disabled={busy}
                  style={styles.loginButton}
                />
              </View>
            </Card>
          )}

          <AppText variant="caption" tone="tertiary" style={styles.footerNote}>
            仅限本人账号 · 不开放公开注册
          </AppText>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
  },
  keyboardArea: {
    width: '100%',
    alignItems: 'center',
  },
  cardContainer: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'stretch',
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  card: {
    padding: spacing.xl,
  },
  form: {
    gap: spacing.lg,
  },
  loginButton: {
    marginTop: spacing.xs,
  },
  note: {
    marginTop: spacing.sm,
  },
  codeBlock: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  footerNote: {
    textAlign: 'center',
    marginTop: spacing.xl,
  },
});
