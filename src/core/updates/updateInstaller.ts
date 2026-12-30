import { Platform } from 'react-native';

export class UpdateCancelledError extends Error {
  constructor() {
    super('已取消更新。');
    this.name = 'UpdateCancelledError';
  }
}

export type UpdateInstallProgress = {
  bytesWritten: number;
  totalBytes: number;
};

export type DownloadAndInstallUpdateOptions = {
  url: string;
  version: string;
  sha256: string;
  signal?: AbortSignal;
  onProgress?: (progress: UpdateInstallProgress) => void;
  onVerifying?: () => void;
  onInstalling?: () => void;
};

/**
 * 从公开版本清单给定的地址下载 APK，校验 SHA-256 后调用 Android 系统安装器。
 * 不绕过系统的未知来源授权和安装确认。
 */
export async function downloadAndInstallUpdate(
  options: DownloadAndInstallUpdateOptions
): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('应用内更新仅支持 Android。');
  }
  const [{ File, Paths }, IntentLauncher] = await Promise.all([
    import('expo-file-system'),
    import('expo-intent-launcher'),
  ]);
  const file = new File(Paths.cache, `tasknote-android-${options.version}.apk`);
  if (file.exists) file.delete();

  const task = File.createDownloadTask(options.url, file, {
    signal: options.signal,
    onProgress: (progress) => {
      options.onProgress?.({
        bytesWritten: progress.bytesWritten,
        totalBytes: progress.totalBytes,
      });
    },
  });

  try {
    const downloaded = await task.downloadAsync();
    if (!downloaded) throw new UpdateCancelledError();
    if (options.signal?.aborted) throw new UpdateCancelledError();

    options.onVerifying?.();
    const actualSha = (await downloaded.digest('SHA-256')).toLowerCase();
    if (options.signal?.aborted) throw new UpdateCancelledError();
    if (actualSha !== options.sha256.toLowerCase()) {
      if (downloaded.exists) downloaded.delete();
      throw new Error('安装包校验失败，已删除下载文件。');
    }

    options.onInstalling?.();
    // Intent.FLAG_GRANT_READ_URI_PERMISSION：允许系统安装器读取应用沙盒里的缓存文件。
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: downloaded.contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 1,
    });
  } catch (error) {
    if (file.exists) {
      try {
        file.delete();
      } catch {
        // 清理失败时保留原始错误，不覆盖用户看到的提示。
      }
    }
    if (error instanceof UpdateCancelledError) throw error;
    if (options.signal?.aborted) throw new UpdateCancelledError();
    if (error instanceof Error && error.name === 'AbortError') throw new UpdateCancelledError();
    throw error;
  }
}
