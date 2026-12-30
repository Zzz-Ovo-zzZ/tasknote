import { COLLECTIONS } from '@/core/domain/models';

import type { AppModule } from '../types';

export const tasksModule: AppModule = {
  id: 'tasks',
  name: '任务计时计划',
  description: '按天计划任务，开始/结束计时并自动记录时长。',
  collections: [
    COLLECTIONS.tasks,
    COLLECTIONS.timerSessions,
    COLLECTIONS.timerActive,
    COLLECTIONS.taskCompletions,
  ],
  tab: {
    screenName: 'index',
    title: '计划',
    icon: 'time-outline',
    iconActive: 'time',
  },
};
