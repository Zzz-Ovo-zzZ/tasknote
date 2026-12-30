import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useSyncStore } from '@/core/sync/syncStore';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { AppText } from './AppText';

export function SyncStatusBadge() {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const status = useSyncStore((state) => state.status);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const conflictsCount = useSyncStore((state) => state.conflictsCount);
  const error = useSyncStore((state) => state.error);

  const tone =
    status === 'error' || conflictsCount > 0
      ? colors.danger
      : status === 'offline'
        ? colors.warning
        : status === 'syncing' || pendingCount > 0
          ? colors.accent
          : colors.success;

  const label =
    conflictsCount > 0
      ? `${conflictsCount} 个冲突`
      : status === 'offline'
        ? pendingCount > 0
          ? `离线 · 待同步 ${pendingCount}`
          : '离线'
        : status === 'error'
          ? '同步异常'
          : status === 'syncing'
            ? pendingCount > 0
              ? `正在上传 · 待同步 ${pendingCount}`
              : '正在上传'
            : pendingCount > 0
              ? `本地已保存 · 待同步 ${pendingCount}`
              : '已同步';

  const icon =
    status === 'offline'
      ? 'cloud-offline-outline'
      : status === 'error'
        ? 'alert-circle-outline'
        : status === 'syncing'
          ? 'sync-outline'
          : 'cloud-done-outline';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={error ? `${label}：${error}` : label}
      onPress={() => engine?.requestSync()}
      style={({ pressed }) => [styles.badge, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.dot, { backgroundColor: tone }]} />
      <Ionicons name={icon} size={14} color={colors.textSecondary} />
      <AppText variant="caption" tone="secondary">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
