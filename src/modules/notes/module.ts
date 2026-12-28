import { COLLECTIONS } from '@/core/domain/models';

import type { AppModule } from '../types';

export const notesModule: AppModule = {
  id: 'notes',
  name: '标签笔记',
  description: '富文本笔记、图片、自定义标签、搜索和回收站。',
  collections: [COLLECTIONS.notes, COLLECTIONS.tags],
  tab: {
    screenName: 'notes',
    title: '笔记',
    icon: 'document-text-outline',
    iconActive: 'document-text',
  },
};
