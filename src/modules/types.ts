import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

export type ModuleTab = {
  screenName: string;
  title: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  iconActive: ComponentProps<typeof Ionicons>['name'];
};

export type AppModule = {
  id: string;
  name: string;
  description: string;
  collections: string[];
  tab?: ModuleTab;
};

/**
 * 新模块接入约定：
 * 1. 模块自己声明 collections（同步引擎只按集合名存取，不需要改核心）；
 * 2. 在 src/app/(app)/ 下增加对应 screenName 的路由文件；
 * 3. 把模块描述加入 registry；如果希望出现在底部导航，就提供 tab。
 */
