import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { SyncStatusBadge } from '@/components/ui/SyncStatusBadge';
import { useSession } from '@/core/auth/SessionProvider';
import { ChangePasswordModal } from '@/core/auth/ChangePasswordModal';
import { formatTimeOfDay } from '@/core/domain/time';
import { ConflictsModal } from '@/core/sync/ConflictsModal';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useSyncStore } from '@/core/sync/syncStore';
import { useAppTheme, type ThemePreference } from '@/core/theme/ThemeProvider';
import { spacing } from '@/core/theme/tokens';
import { UpdateModal } from '@/core/updates/UpdateModal';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
];

const APP_VERSION = Constants.expoConfig?.version ?? '未知';

export default function SettingsScreen() {
  const { colors, preference, setPreference } = useAppTheme();
  const { user, signOut, isConfigured } = useSession();
  const engine = useSyncEngine();
  const status = useSyncStore((state) => state.status);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const conflictsCount = useSyncStore((state) => state.conflictsCount);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const syncError = useSyncStore((state) => state.error);
  const realtimeStatus = useSyncStore((state) => state.realtimeStatus);
  const diagnostics = useSyncStore((state) => state.diagnostics);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<string | undefined>();
  const [updateOpen, setUpdateOpen] = useState(false);

  return (
    <Screen scroll contentStyle={styles.content}>
      <PageHeader title="我的" subtitle="账号、外观与同步设置" />

      <Card style={styles.card}>
        <View style={styles.accountRow}>
          <View style={[styles.avatar, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="person-outline" size={22} color={colors.accent} />
          </View>
          <View style={styles.accountText}>
            <AppText variant="bodyStrong">{user?.email ?? '尚未登录'}</AppText>
            <AppText variant="caption" tone="secondary">
              {isConfigured ? '已连接 Supabase 托管后端' : '尚未配置 Supabase'}
            </AppText>
          </View>
        </View>
        {passwordNotice ? (
          <AppText variant="small" tone="secondary">
            {passwordNotice}
          </AppText>
        ) : null}
        <Button title="修改密码" variant="secondary" onPress={() => setPasswordOpen(true)} />
        <Button title="退出登录" variant="danger" onPress={() => void signOut()} />
      </Card>

      <Card style={styles.card}>
        <AppText variant="subheading">外观</AppText>
        <AppText variant="small" tone="secondary">
          选择浅色、深色或跟随系统。
        </AppText>
        <View style={styles.themeRow}>
          {THEME_OPTIONS.map((option) => {
            const selected = preference === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setPreference(option.value)}
                style={[
                  styles.themeOption,
                  {
                    backgroundColor: selected ? colors.accent : colors.surfaceMuted,
                    borderColor: selected ? colors.accent : colors.border,
                  },
                ]}>
                <AppText
                  variant="smallStrong"
                  style={{ color: selected ? colors.accentText : colors.text }}>
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card style={styles.card}>
        <View style={styles.syncHeader}>
          <AppText variant="subheading">数据与同步</AppText>
          <SyncStatusBadge />
        </View>
        <AppText variant="small" tone="secondary">
          {status === 'offline'
            ? '当前处于离线状态，修改会先保存在本机，恢复网络后自动同步。'
            : lastSyncedAt
              ? `最近同步：${formatTimeOfDay(lastSyncedAt)}`
              : '正在连接同步服务…'}
        </AppText>
        <View style={styles.syncStats}>
          <AppText variant="caption" tone="secondary">
            待同步 {pendingCount}
          </AppText>
          <AppText variant="caption" tone={conflictsCount > 0 ? 'danger' : 'secondary'}>
            冲突 {conflictsCount}
          </AppText>
        </View>
        <AppText variant="caption" tone="tertiary">
          {realtimeStatus === 'connected'
            ? '实时连接正常'
            : realtimeStatus === 'connecting'
              ? '实时连接中'
              : '实时连接异常，已启用短间隔兜底轮询'}
          {diagnostics
            ? ` · 上次同步 ${diagnostics.durationMs}ms（拉取 ${diagnostics.pullMs}ms / 推送 ${diagnostics.pushMs}ms，推送 ${diagnostics.pushCount} 条 / ${diagnostics.batchCount} 批）`
            : ''}
        </AppText>
        {syncError ? (
          <AppText variant="small" tone="danger">
            {syncError}
          </AppText>
        ) : null}
        <View style={styles.syncActions}>
          <Button
            title="立即同步"
            variant="secondary"
            onPress={() => engine?.requestSync()}
            loading={status === 'syncing'}
            disabled={!engine}
            style={styles.syncAction}
          />
          <Button
            title={conflictsCount > 0 ? `冲突中心（${conflictsCount}）` : '冲突中心'}
            onPress={() => setConflictsOpen(true)}
            disabled={!engine}
            style={styles.syncAction}
          />
        </View>
      </Card>

      <Card style={styles.card}>
        <AppText variant="subheading">关于</AppText>
        <View style={styles.metaRow}>
          <AppText variant="small" tone="secondary">
            版本
          </AppText>
          <AppText variant="smallStrong">{APP_VERSION}</AppText>
        </View>
        {Platform.OS === 'android' ? (
          <Button title="检查更新" variant="secondary" onPress={() => setUpdateOpen(true)} />
        ) : null}
        <AppText variant="caption" tone="tertiary">
          账号和笔记内容只保存在 Supabase 与当前设备，不会提交到 Git 仓库。
        </AppText>
      </Card>

      {conflictsOpen ? (
        <ConflictsModal visible onClose={() => setConflictsOpen(false)} />
      ) : null}
      {passwordOpen ? (
        <ChangePasswordModal
          visible
          onClose={() => setPasswordOpen(false)}
          onSuccess={() => setPasswordNotice('密码已修改，当前设备保持登录。')}
        />
      ) : null}
      {updateOpen ? (
        <UpdateModal visible currentVersion={APP_VERSION} onClose={() => setUpdateOpen(false)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  card: {
    gap: spacing.md,
  },
  syncHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  syncStats: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  syncActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  syncAction: {
    flex: 1,
    minHeight: 42,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountText: {
    flex: 1,
    gap: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  themeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  themeOption: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.xs,
  },
});
