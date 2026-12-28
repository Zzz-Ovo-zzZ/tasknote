import { Platform } from 'react-native';

import type { LocalStore } from './types';

/**
 * 平台入口：
 * - Metro 会优先解析 localStore.web.ts / localStore.native.ts；
 * - 这个同名文件用于 TypeScript 兜底，并在这两端都没有被平台解析时按 Platform 分发。
 */
export async function createLocalStore(): Promise<LocalStore> {
  if (Platform.OS === 'web') {
    const { createLocalStore: createWebLocalStore } = await import('./localStore.web');
    return createWebLocalStore();
  }
  const { createLocalStore: createNativeLocalStore } = await import('./localStore.native');
  return createNativeLocalStore();
}
