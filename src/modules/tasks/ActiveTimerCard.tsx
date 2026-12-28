import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import type { TimerActive } from '@/core/domain/models';
import { formatDuration, formatTimeOfDay } from '@/core/domain/time';
import { useSyncEngine } from '@/core/sync/SyncProvider';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { spacing } from '@/core/theme/tokens';
import { useNow } from '@/hooks/use-now';

type ActiveTimerCardProps = {
  active: TimerActive;
  taskTitle: string;
};

export function ActiveTimerCard({ active, taskTitle }: ActiveTimerCardProps) {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const now = useNow(1000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const elapsed = Math.max(
    0,
    Math.floor((now - new Date(active.startedAt).getTime()) / 1000)
  );

  const handleStop = async () => {
    if (busy || !engine) return;
    setBusy(true);
    setError(undefined);
    try {
      await engine.stopTimer();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '结束计时失败。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={[styles.card, { borderColor: colors.accent }]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconWrap, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="timer" size={20} color={colors.accent} />
        </View>
        <View style={styles.titleBlock}>
          <AppText variant="label" tone="accent">
            正在计时
          </AppText>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {taskTitle}
          </AppText>
        </View>
        <AppText variant="title" tone="accent">
          {formatDuration(elapsed)}
        </AppText>
      </View>
      <AppText variant="caption" tone="secondary">
        开始于 {formatTimeOfDay(active.startedAt)}；结束时会自动记录开始、结束和持续时长。
      </AppText>
      <Button
        title="结束计时"
        icon="stop-circle-outline"
        variant="danger"
        onPress={() => void handleStop()}
        loading={busy}
        disabled={busy || !engine}
      />
      {error ? (
        <AppText variant="small" tone="danger">
          {error}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    borderWidth: 1.5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
});
