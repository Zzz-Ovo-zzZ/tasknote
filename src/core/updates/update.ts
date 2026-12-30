const VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;
const SHA256_PATTERN = /^[a-fA-F0-9]{64}$/;

/** 公开网页上的版本清单，由发布流水线在 APK 构建后写入。 */
export const UPDATE_VERSION_URL = 'https://zzz-ovo-zzz.github.io/tasknote-site/version.json';

export type ReleaseInfo = {
  version: string;
  tag: string;
  releaseUrl: string;
  publishedAt: string;
  apkUrl: string;
  apkSha256: string;
};

export type ReleaseInfoFetcher = () => Promise<{
  ok: boolean;
  status?: number;
  json: () => Promise<unknown>;
}>;

function parseVersionParts(version: string): number[] {
  const match = VERSION_PATTERN.exec(version);
  if (!match) throw new Error('版本号格式不正确。');
  return match.slice(1).map(Number);
}

export function compareVersions(left: string, right: string): number {
  const leftParts = parseVersionParts(left);
  const rightParts = parseVersionParts(right);
  for (let index = 0; index < 3; index += 1) {
    if (leftParts[index] !== rightParts[index]) {
      return leftParts[index] > rightParts[index] ? 1 : -1;
    }
  }
  return 0;
}

export function isNewerVersion(currentVersion: string, latestVersion: string): boolean {
  return compareVersions(latestVersion, currentVersion) > 0;
}

export function parseReleaseInfo(value: unknown): ReleaseInfo {
  if (!value || typeof value !== 'object') {
    throw new Error('更新信息格式不正确。');
  }
  const record = value as Record<string, unknown>;
  const version = record.version;
  if (typeof version !== 'string' || !VERSION_PATTERN.test(version)) {
    throw new Error('更新信息格式不正确。');
  }
  const tag = record.tag;
  const releaseUrl = record.releaseUrl;
  const publishedAt = record.publishedAt;
  const apkUrl = record.apkUrl;
  const apkSha256 = record.apkSha256;
  if (
    typeof tag !== 'string' ||
    tag.length === 0 ||
    typeof releaseUrl !== 'string' ||
    !releaseUrl.startsWith('https://') ||
    typeof publishedAt !== 'string' ||
    publishedAt.length === 0 ||
    typeof apkUrl !== 'string' ||
    !apkUrl.startsWith('https://')
  ) {
    throw new Error('更新信息格式不正确。');
  }
  if (typeof apkSha256 !== 'string' || !SHA256_PATTERN.test(apkSha256)) {
    throw new Error('更新信息缺少有效的安装包校验值。');
  }
  return {
    version,
    tag,
    releaseUrl,
    publishedAt,
    apkUrl,
    apkSha256: apkSha256.toLowerCase(),
  };
}

async function defaultFetcher(): Promise<{
  ok: boolean;
  status?: number;
  json: () => Promise<unknown>;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(UPDATE_VERSION_URL, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('检查更新超时，请检查网络后重试。');
    }
    throw new Error('检查更新失败，请检查网络后重试。');
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLatestRelease(
  fetcher: ReleaseInfoFetcher = defaultFetcher
): Promise<ReleaseInfo> {
  const response = await fetcher();
  if (!response.ok) {
    throw new Error(`检查更新失败（HTTP ${response.status ?? '未知'}）。`);
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error('更新信息格式不正确。');
  }
  return parseReleaseInfo(payload);
}

export async function checkForUpdate(
  currentVersion: string,
  fetcher: ReleaseInfoFetcher = defaultFetcher
): Promise<{ status: 'up-to-date' | 'available'; release: ReleaseInfo }> {
  const release = await fetchLatestRelease(fetcher);
  return {
    status: isNewerVersion(currentVersion, release.version) ? 'available' : 'up-to-date',
    release,
  };
}
