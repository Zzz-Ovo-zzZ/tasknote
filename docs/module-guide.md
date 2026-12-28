# 新增功能模块指南

目标：新增一个普通 CRUD 模块时，不修改同步引擎、认证、主题和导航核心。

## 模块数据

所有模块数据统一存入 Supabase 的 `documents` 表：

```
(user_id, collection, doc_id) -> data jsonb, rev, deleted_at
```

新增模块不需要改数据库表；普通模块只需在客户端：

1. 新建 `src/modules/<模块名>/`；
2. 定义数据校验（zod）和类型；
3. 通过 `useSyncEngine().upsert(collection, docId, data)` / `removeDocument(...)` 写入；
4. 通过 `useCollectionDocuments(collection)` 读取本地缓存数据。

## 接入页面与导航

1. 在 `src/app/(app)/` 新建一个路由文件（例如 `habits.tsx`）；
2. 在 `src/modules/<模块名>/module.ts` 导出 `AppModule`，声明 `collections` 和 `tab`；
3. 在 `src/modules/registry.ts` 的 `modules` 数组里加一行。

底部 Tab 会自动按注册表生成。

## 特殊操作

如果模块需要跨记录原子性（例如计时、支付、扣库存）：

- 在 `supabase/migrations/` 新增迁移，写 security definer RPC；
- 在 `src/core/sync/backend.ts` 和 `supabaseBackend.ts` 加上调用；
- 在 `SyncEngine` 里定义新的 outbox op 类型。

## 约定

- 模块不直接访问 Supabase 表；只走同步引擎或 RPC。
- 所有记录使用客户端 UUID v4，删除是软删除（`deletedAt`）。
- 时间戳使用 UTC ISO 字符串，界面按 `Asia/Shanghai` 显示。
- 新页面必须使用共享主题 tokens，不写死颜色。
- 完成后运行 `npm run typecheck`、`npm run lint`、`npm run test`。
