import { describe, expect, it } from 'vitest';

import {
  checkForUpdate,
  compareVersions,
  fetchLatestRelease,
  isNewerVersion,
  parseReleaseInfo,
  type ReleaseInfo,
  type ReleaseInfoFetcher,
} from '@/core/updates/update';

const release: ReleaseInfo = {
  version: '1.2.0',
  tag: 'tasknote-v1.2.0',
  releaseUrl: 'https://github.com/Zzz-Ovo-zzZ/tasknote-site/releases/tag/tasknote-v1.2.0',
  publishedAt: '2026-12-30T00:00:00Z',
  apkUrl:
    'https://github.com/Zzz-Ovo-zzZ/tasknote-site/releases/download/tasknote-v1.2.0/tasknote-android-1.2.0.apk',
  apkSha256: 'a'.repeat(64),
};

describe('应用更新版本信息', () => {
  it('比较语义化版本', () => {
    expect(compareVersions('1.2.0', '1.1.1')).toBe(1);
    expect(compareVersions('1.1.1', '1.2.0')).toBe(-1);
    expect(compareVersions('1.2.0', '1.2.0')).toBe(0);
    expect(isNewerVersion('1.1.1', '1.2.0')).toBe(true);
    expect(isNewerVersion('1.2.0', '1.1.1')).toBe(false);
  });

  it('校验版本清单并规范化 SHA-256', () => {
    expect(parseReleaseInfo({ ...release, apkSha256: 'A'.repeat(64) })).toEqual(release);
    expect(() => parseReleaseInfo({ ...release, apkSha256: 'abc' })).toThrow(
      '更新信息缺少有效的安装包校验值。'
    );
    expect(() => parseReleaseInfo({ ...release, apkUrl: 'http://example.com/app.apk' })).toThrow(
      '更新信息格式不正确。'
    );
    expect(() => parseReleaseInfo({ ...release, version: 'v1.2' })).toThrow('更新信息格式不正确。');
  });

  it('检查到新版本和已是最新版本', async () => {
    const fetcher: ReleaseInfoFetcher = async () => ({
      ok: true,
      json: async () => release,
    });
    await expect(checkForUpdate('1.1.1', fetcher)).resolves.toEqual({
      status: 'available',
      release,
    });
    await expect(checkForUpdate('1.2.0', fetcher)).resolves.toEqual({
      status: 'up-to-date',
      release,
    });
  });

  it('公开清单无法读取时给出中文错误', async () => {
    await expect(
      fetchLatestRelease(async () => ({ ok: false, status: 404, json: async () => ({}) }))
    ).rejects.toThrow('检查更新失败（HTTP 404）。');
  });
});
