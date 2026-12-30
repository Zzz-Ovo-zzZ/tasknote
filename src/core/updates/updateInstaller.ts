import { Platform } from 'react-native';
import Constants from 'expo-constants';

export class UpdateCancelledError extends Error {
  constructor() {
    super('已取消更新。');
    this.name = 'UpdateCancelledError';
  }
}

export class UpdateInstallLaunchError extends Error {
  readonly originalError: unknown;

  constructor(originalError: unknown) {
    super('无法打开系统安装器，请允许“计划笔记”安装未知应用后重试。');
    this.name = 'UpdateInstallLaunchError';
    this.originalError = originalError;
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
 * 打开“安装未知应用”授权页，让用户为当前应用开启安装权限。
 */
export async function openInstallPermissionSettings(): Promise<void> {
  if (Platform.OS !== 'android') {
    throw new Error('安装权限设置仅支持 Android。');
  }
  const IntentLauncher = await import('expo-intent-launcher');
  const packageName = Constants.expoConfig?.android?.package ?? 'com.zzz.tasknote';
  await IntentLauncher.startActivityAsync('android.settings.MANAGE_UNKNOWN_APP_SOURCES', {
    data: `package:${packageName}`,
  });
}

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
  const targetSha = options.sha256.toLowerCase();
  let downloaded: InstanceType<typeof File> | null = null;

  // 已下载且校验通过的安装包直接复用，用户重试安装时不再重复下载大文件。
  if (file.exists) {
    options.onVerifying?.();
    try {
      const cachedSha = (await file.digest('SHA-256')).toLowerCase();
      if (cachedSha === targetSha) downloaded = file;
      else file.delete();
    } catch {
      if (file.exists) file.delete();
    }
    if (options.signal?.aborted) throw new UpdateCancelledError();
  }

  if (!downloaded) {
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
      const candidate = await task.downloadAsync();
      if (!candidate) throw new UpdateCancelledError();
      if (options.signal?.aborted) throw new UpdateCancelledError();

      options.onVerifying?.();
      const actualSha = (await candidate.digest('SHA-256')).toLowerCase();
      if (options.signal?.aborted) throw new UpdateCancelledError();
      if (actualSha !== targetSha) {
        if (candidate.exists) candidate.delete();
        throw new Error('安装包校验失败，已删除下载文件。');
      }
      downloaded = candidate;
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

  options.onInstalling?.();
  try {
    // Intent.FLAG_GRANT_READ_URI_PERMISSION：允许系统安装器读取应用沙盒里的缓存文件。
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: downloaded.contentUri,
      type: 'application/vnd.android.package-archive',
      flags: 1,
    });
  } catch (error) {
    // 保留已校验的安装包，方便用户授权后直接重新打开安装器。
    throw new UpdateInstallLaunchError(error);
  }
}
