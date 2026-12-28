import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { summarizeText, htmlToPlainText } from '@/core/domain/text';
import type { ConflictRecord } from '@/core/storage/types';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { useSyncEngine } from './SyncProvider';

const COLLECTION_LABELS: Record<string, string> = {
  tasks: '任务',
  notes: '笔记',
  tags: '标签',
  timer_sessions: '计时记录',
  timer_active: '当前计时',
};

function conflictPreview(data: unknown) {
  if (!data || typeof data !== 'object') return '（无内容）';
  const record = data as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof record.title === 'string' && record.title.trim()) parts.push(record.title.trim());
  if (typeof record.name === 'string' && record.name.trim()) parts.push(record.name.trim());
  if (typeof record.plainText === 'string' && record.plainText.trim()) {
    parts.push(summarizeText(record.plainText, 100));
  } else if (typeof record.content === 'string' && record.content.trim()) {
    const text = htmlToPlainText(record.content);
    if (text) parts.push(summarizeText(text, 100));
  }
  if (parts.length === 0) return JSON.stringify(data).slice(0, 140);
  return parts.join(' · ');
}

type ConflictsModalProps = {
  visible: boolean;
  onClose: () => void;
};

export function ConflictsModal({ visible, onClose }: ConflictsModalProps) {
  const { colors } = useAppTheme();
  const engine = useSyncEngine();
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!engine) return;
    let cancelled = false;
    engine
      .listConflicts()
      .then((items) => {
        if (!cancelled) setConflicts(items);
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : '读取冲突失败。');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [engine]);

  const reload = async () => {
    if (!engine) return;
    try {
      setConflicts(await engine.listConflicts());
      setError(undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '读取冲突失败。');
    }
  };

  const resolve = async (id: string, strategy: 'local' | 'server') => {
    if (!engine || busyId) return;
    setBusyId(id);
    setError(undefined);
    try {
      await engine.resolveConflict(id, strategy);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '处理冲突失败。');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText variant="heading">冲突中心</AppText>
              <AppText variant="small" tone="secondary">
                这些记录在离线期间被两端同时修改。选择保留哪一边。
              </AppText>
            </View>
            <IconButton
              icon="close"
              accessibilityLabel="关闭冲突中心"
              variant="ghost"
              onPress={onClose}
            />
          </View>

          {error ? (
            <AppText variant="small" tone="danger">
              {error}
            </AppText>
          ) : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {conflicts.length === 0 ? (
              <AppText variant="small" tone="secondary">
                没有待处理的冲突。
              </AppText>
            ) : null}
            {conflicts.map((conflict) => {
              const title = conflictPreview(conflict.localData);
              const serverPreview = conflict.serverDoc
                ? conflictPreview(conflict.serverDoc.data)
                : '服务端已没有这条记录';
              const busy = busyId === conflict.id;
              return (
                <View
                  key={conflict.id}
                  style={[styles.conflictCard, { borderColor: colors.border }]}>
                  <View style={styles.conflictHeader}>
                    <AppText variant="bodyStrong" numberOfLines={2} style={styles.conflictTitle}>
                      {title}
                    </AppText>
                    <AppText variant="caption" tone="tertiary">
                      {COLLECTION_LABELS[conflict.collection] ?? conflict.collection}
                    </AppText>
                  </View>
                  <View style={styles.versionBlock}>
                    <AppText variant="label" tone="accent">
                      离线期间的本地版本
                    </AppText>
                    <AppText variant="small" tone="secondary">
                      {title}
                    </AppText>
                  </View>
                  <View style={styles.versionBlock}>
                    <AppText variant="label" tone="secondary">
                      当前服务端版本
                    </AppText>
                    <AppText variant="small" tone="secondary">
                      {serverPreview}
                    </AppText>
                  </View>
                  <View style={styles.actions}>
                    <Button
                      title="保留服务端"
                      variant="secondary"
                      onPress={() => void resolve(conflict.id, 'server')}
                      disabled={Boolean(busyId)}
                      loading={busy}
                      style={styles.action}
                    />
                    <Button
                      title="使用本地版本"
                      onPress={() => void resolve(conflict.id, 'local')}
                      disabled={Boolean(busyId)}
                      style={styles.action}
                    />
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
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
    maxWidth: 560,
    maxHeight: '85%',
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
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: spacing.md,
  },
  conflictCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  conflictHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  conflictTitle: {
    flex: 1,
  },
  versionBlock: {
    gap: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
    minHeight: 40,
  },
});
