# 架构说明

## 客户端

- 单代码库：Expo（React Native + React Native Web）+ TypeScript + Expo Router。
- `src/core/` 放与业务无关的基础设施：
  - `auth/`：Supabase 登录与会话
  - `storage/`：本地文档库（Android SQLite / Web IndexedDB）与待同步队列
  - `sync/`：同步引擎、后端适配、冲突和状态
  - `theme/`：颜色、间距、主题
  - `domain/`：ID、时间、数据模型与校验
- `src/modules/` 放业务模块；模块通过 registry 暴露导航和数据集合。
- `src/components/ui/` 是共享界面组件。

## 服务端

- Supabase 托管 PostgreSQL，用 `documents` 作为通用文档表，`change_log` 作为变更流，`mutation_log` 做幂等。
- 客户端不直接写业务表；`sync_push`、`sync_snapshot`、`sync_pull`、`timer_start`、`timer_stop` 是唯一写入口。
- RLS 只允许读写自己的数据；Storage 桶按 `user_id` 隔离。

## 同步流程

1. 本地操作先更新本地数据库和 UI，再进入 outbox。
2. 同步引擎按顺序处理 outbox：
   - 普通 upsert/delete → `sync_push`
   - 计时开始/结束 → `timer_start` / `timer_stop`
3. 成功后调整本地 rev 和后续待同步项的 base_rev；冲突写入 `conflicts` 表并保留本地版本，不静默覆盖。
4. Realtime 订阅 `change_log` 新增行触发增量拉取；断线时定时轮询并可在回前台时补拉。
5. 首次启动做快照，之后用游标增量同步；软删除记录仍保留在本地回收站。

## 关键边界

- 同一用户全局只有一个活动计时。
- 计时时长由开始/结束时间计算；不依赖 App 是否在前台。
- 计时记录按开始日期归档；任务按计划日期归档。
- 普通文档的冲突：服务端版本回写本地，客户端版本保存到冲突记录；笔记后续可增加自动冲突副本。
- 新用户首次同步：优先快照，保留未同步的本地 outbox，不做破坏式清空。
