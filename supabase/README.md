# 计划笔记 · Supabase 初始化

## 1. 创建项目

1. 登录 [supabase.com](https://supabase.com)，新建项目。
2. 名字建议 `tasknote`，区域选 **Southeast Asia (Singapore)**。
3. 数据库密码自行保存；不要把密码、secret key 或 access token 发到聊天里。

## 2. 执行数据库迁移

打开 Supabase 控制台 → **SQL Editor** → New query，把下面文件里的**全部内容**粘贴进去并运行：

`supabase/migrations/20261228000000_init.sql`

这一份 SQL 会创建：

- `documents`：模块数据（任务、计时、笔记、标签）的统一表
- `change_log`：增量同步与实时推送来源
- `mutation_log`：客户端幂等去重
- `profiles`：用户设置
- `sync_pull` / `sync_snapshot` / `sync_push` / `timer_start` / `timer_stop` RPC
- 行级安全策略、私有图片桶 `note-images` 及存取策略

运行后如果报错，把报错原文带行号发我，我来改迁移。

## 3. 创建本人账号并关闭公开注册

1. Authentication → Users → **Add user** → **Create new user**，创建你的邮箱和密码（勾选 Auto confirm user）。
2. Authentication → Sign In / Providers → Email：确认 Email 已启用。
3. 在同一个 Sign In / Providers 页面关闭 **Allow new users to sign up**，点击 Save changes（只保留你自己一个账号）。
   - 也可以先临时开着，等 App 登录成功后再关。

## 4. 写入本机环境变量

Settings → API Keys 里复制 **Project URL** 和 **Publishable key**，在项目根目录创建 `.env.local`：

```env
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
```

不要提交 `.env.local`；不需要把 secret key 或数据库密码写进 App。
项目使用新式 publishable key，旧的 anon JWT key 也可以临时兼容，但会被逐步淘汰。

## 5. 启动

```powershell
npx @expo/agent-cli dev --web
```

电脑浏览器打开提示的地址；手机端因为 TenTap 包含原生模块，请用 **EAS 开发构建/正式 APK**，不要依赖 Expo Go。
