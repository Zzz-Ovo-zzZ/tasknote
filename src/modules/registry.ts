import { notesModule } from './notes/module';
import { tasksModule } from './tasks/module';
import type { AppModule } from './types';

/**
 * 模块注册表。设置页属于核心，不是业务模块。
 * 后期新增模块只需要在这里加一行，并在 (app) 下提供对应路由文件。
 */
export const modules: AppModule[] = [tasksModule, notesModule];
