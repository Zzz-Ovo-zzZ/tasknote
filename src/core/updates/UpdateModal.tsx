import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { useAppTheme } from '@/core/theme/ThemeProvider';
import { radius, spacing } from '@/core/theme/tokens';

import { checkForUpdate, type ReleaseInfo } from './update';
import {
  downloadAndInstallUpdate,
  openInstallPermissionSettings,
  UpdateCancelledError,
  UpdateInstallLaunchError,
} from './updateInstaller';

type UpdatePhase =
  | 'checking'
  | 'latest'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'installPrompted'
  | 'cancelled'
  | 'error';

type UpdateModalProps = {
  visible: boolean;
  currentVersion: string;
  onClose: () => void;
};

function formatBytes(value: number): string {
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return '更新失败，请稍后重试。';
}

export function UpdateModal({ visible, currentVersion, onClose }: UpdateModalProps) {
  const { colors } = useAppTheme();
  const [phase, setPhase] = useState<UpdatePhase>('checking');
  const [release, setRelease] = useState<ReleaseInfo | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [progress, setProgress] = useState({ bytesWritten: 0, totalBytes: -1 });
  const [installBlocked, setInstallBlocked] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!visible) {
      abortRef.current?.abort();
      abortRef.current = null;
      return;
    }
    let cancelled = false;
    void checkForUpdate(currentVersion)
      .then((result) => {
        if (cancelled) return;
        setRelease(result.release);
        setPhase(result.status === 'available' ? 'available' : 'latest');
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setPhase('error');
        setError(errorMessage(caught));
      });
    return () => {
      cancelled = true;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [visible, currentVersion]);

  const handleClose = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    onClose();
  };

  const startUpdate = async () => {
    if (!release || abortRef.current) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setError(undefined);
    setInstallBlocked(false);
    setProgress({ bytesWritten: 0, totalBytes: -1 });
    setPhase('downloading');
    try {
      await downloadAndInstallUpdate({
        url: release.apkUrl,
        version: release.version,
        sha256: release.apkSha256,
        signal: controller.signal,
        onProgress: (next) => {
          if (!controller.signal.aborted) setProgress(next);
        },
        onVerifying: () => {
          if (!controller.signal.aborted) setPhase('verifying');
        },
        onInstalling: () => {
          if (!controller.signal.aborted) setPhase('installing');
        },
      });
      if (!controller.signal.aborted) setPhase('installPrompted');
    } catch (caught) {
      if (controller.signal.aborted || caught instanceof UpdateCancelledError) {
        setPhase('cancelled');
      } else {
        setPhase('error');
        setError(errorMessage(caught));
        setInstallBlocked(caught instanceof UpdateInstallLaunchError);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const openInstallSettings = async () => {
    try {
      await openInstallPermissionSettings();
    } catch (caught) {
      setPhase('error');
      setError(errorMessage(caught));
      setInstallBlocked(true);
    }
  };

  const busy = phase === 'downloading' || phase === 'verifying' || phase === 'installing';
  const percent =
    progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.bytesWritten / progress.totalBytes) * 100))
      : null;
  const progressWidth = percent === null ? '15%' : `${Math.max(percent, 3)}%`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View
          style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText variant="heading">应用更新</AppText>
              <AppText variant="small" tone="secondary">
                当前版本 v{currentVersion}
              </AppText>
            </View>
            <IconButton
              icon="close"
              accessibilityLabel="关闭应用更新"
              variant="ghost"
              onPress={handleClose}
              disabled={phase === 'verifying' || phase === 'installing'}
            />
          </View>

          {phase === 'checking' ? (
            <AppText variant="small" tone="secondary">
              正在检查更新…
            </AppText>
          ) : null}

          {phase === 'latest' && release ? (
            <AppText variant="small" tone="secondary">
              当前已是最新版本 v{release.version}。
            </AppText>
          ) : null}

          {phase === 'available' && release ? (
            <View style={styles.section}>
              <AppText variant="bodyStrong">发现新版本 v{release.version}</AppText>
              <AppText variant="small" tone="secondary">
                下载并校验安装包后，会打开 Android 系统安装器；是否安装由你在系统界面确认。
              </AppText>
              <AppText variant="caption" tone="tertiary">
                安装包发布时间：{release.publishedAt}
              </AppText>
            </View>
          ) : null}

          {phase === 'downloading' && release ? (
            <View style={styles.section}>
              <AppText variant="small" tone="secondary">
                正在下载 v{release.version}… {percent === null ? '' : `${percent}%`}
              </AppText>
              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: progressWidth, backgroundColor: colors.accent },
                  ]}
                />
              </View>
              <AppText variant="caption" tone="tertiary">
                {percent === null
                  ? `已下载 ${formatBytes(progress.bytesWritten)}`
                  : `${formatBytes(progress.bytesWritten)} / ${formatBytes(progress.totalBytes)}`}
              </AppText>
            </View>
          ) : null}

          {phase === 'verifying' ? (
            <AppText variant="small" tone="secondary">
              正在校验安装包…
            </AppText>
          ) : null}

          {phase === 'installing' ? (
            <AppText variant="small" tone="secondary">
              正在打开系统安装器…
            </AppText>
          ) : null}

          {phase === 'installPrompted' ? (
            <AppText variant="small" tone="secondary">
              已打开系统安装器，请按系统提示确认安装。若未出现安装界面，请先允许“计划笔记”安装未知应用，再点“重新打开安装器”。
            </AppText>
          ) : null}

          {phase === 'cancelled' ? (
            <AppText variant="small" tone="secondary">
              已取消更新，临时安装包已清理。
            </AppText>
          ) : null}

          {phase === 'error' && error ? (
            <View style={styles.section}>
              <AppText variant="small" tone="danger">
                {error}
              </AppText>
              {installBlocked ? (
                <Button
                  title="打开安装权限设置"
                  variant="secondary"
                  onPress={() => void openInstallSettings()}
                />
              ) : null}
            </View>
          ) : null}

          <View style={styles.actions}>
            {phase === 'available' ? (
              <>
                <Button
                  title="暂不更新"
                  variant="secondary"
                  onPress={handleClose}
                  style={styles.action}
                />
                <Button
                  title="立即更新"
                  onPress={() => void startUpdate()}
                  style={styles.action}
                />
              </>
            ) : null}
            {phase === 'downloading' ? (
              <Button
                title="取消下载"
                variant="secondary"
                onPress={() => abortRef.current?.abort()}
                style={styles.action}
              />
            ) : null}
            {phase === 'cancelled' && release ? (
              <>
                <Button
                  title="关闭"
                  variant="secondary"
                  onPress={handleClose}
                  style={styles.action}
                />
                <Button
                  title="重新更新"
                  onPress={() => void startUpdate()}
                  style={styles.action}
                />
              </>
            ) : null}
            {phase === 'error' && release ? (
              <>
                <Button
                  title="关闭"
                  variant="secondary"
                  onPress={handleClose}
                  style={styles.action}
                />
                <Button
                  title={installBlocked ? '重新打开安装器' : '重试'}
                  onPress={() => void startUpdate()}
                  style={styles.action}
                />
              </>
            ) : null}
            {(phase === 'latest' || phase === 'installPrompted' || (phase === 'error' && !release)) &&
            !busy ? (
              <Button title="关闭" onPress={handleClose} style={styles.action} />
            ) : null}
          </View>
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
    maxWidth: 460,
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
  section: {
    gap: spacing.sm,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
});
