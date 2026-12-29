# 计划笔记（TaskNote）

Android + 网页双端的个人效率 App：任务计时计划、标签化富文本笔记、双端实时同步。当前版本：`1.1.1`。

## 仓库边界

- 公开源码仓库：<https://github.com/Zzz-Ovo-zzZ/tasknote>，保存代码、测试、工作流和版本标签。
- 公开分发仓库：<https://github.com/Zzz-Ovo-zzZ/tasknote-site>，只保存构建后的网页和 APK 版本。
- 账号密码在 Supabase Auth 中，笔记和图片在 Supabase 与设备本地，均不进入 Git。
- 发布密钥（keystore）、构建凭据、`.env.local` 只存在本机安全位置和 GitHub Actions Secrets 中。
- 跨电脑协作与同步方式见 [docs/multi-computer.md](docs/multi-computer.md)，当前优化计划见 [docs/optimization-plan.md](docs/optimization-plan.md)。

## 在线访问

- 网页端：<https://zzz-ovo-zzz.github.io/tasknote-site/>
- Android APK：<https://github.com/Zzz-Ovo-zzZ/tasknote-site/releases>
- 网页是公开入口，但笔记内容和账号信息受登录与 Supabase RLS 保护；公开注册已关闭。

## 已实现

- 账号登录、会话保持、受保护路由（Supabase Auth）
- 底部导航：计划 / 笔记 / 我的
- 浅色、深色、跟随系统主题
- 通用本地存储：Android SQLite、网页 IndexedDB
- 同步引擎：增量拉取、变更日志、幂等重试、待同步队列、冲突记录、Realtime 订阅、离线补偿
- 任务计时：新建/编辑/删除任务、开始/结束计时、单活动计时、按天归档、当日计时记录汇总
- 标签笔记：列表、搜索、标签筛选、置顶、回收站恢复、标签新建/改名/删除、富文本编辑、图片上传
- 模块注册表：`src/modules/registry.ts`；新增普通模块无需改同步核心
- 设置页显示当前应用版本
- Web 端在文本输入/编辑焦点或拼音组合输入中按 Esc 不会误退出编辑器，使用返回按钮退出

## 版本与发布

- 版本号遵循 `主版本.次版本.补丁版本`，例如 `1.1.1`。
- `package.json` 是版本号的唯一来源；`app.json` 和 Android `versionCode` 由脚本同步维护。
- 版本发布流程见 [docs/release.md](docs/release.md)。只有用户明确要求发版本时才更新版本号和打标签。
- 日常修改：`npm run version:set -- 1.1.1` → 更新 `CHANGELOG.md` → 提交 → 打标签 `tasknote-v1.1.1` → 推送标签。
- 标签推送会触发 GitHub Actions，自动构建网页、正式签名 APK，并发布到公开分发仓库。
- Android 正式版使用固定 release keystore 签名；从 `1.1.0` 起可以覆盖升级。旧的 debug 签名版本需要一次性卸载重装。

## 初始化步骤

1. 安装依赖：`npm install`
2. 按 [supabase/README.md](supabase/README.md) 创建 Supabase 项目、执行迁移、创建本人账号。
3. 把项目 URL 和 Publishable key 写入 `.env.local`（参考 `.env.example`）。
4. 启动网页：`npx @expo/agent-cli dev --web`
5. Android：TenTap 含原生模块，不能依赖 Expo Go；正式包由 GitHub Actions 的 `tasknote release` 工作流构建；本地可以用 `npx expo prebuild` + Gradle 调试验证。

## 常用命令

```powershell
npm run typecheck
npm run lint
npm run test
npm run version:check
npx @expo/agent-cli dev --web
```

## 目录

```
src/app/            页面与受保护路由
src/core/           auth / local storage / sync / theme / domain
src/modules/        业务模块（任务、笔记）
src/components/ui/  共享 UI 组件
supabase/           数据库迁移与初始化说明
tests/              Vitest 单元测试
plugins/            Expo 原生配置插件
docs/               部署、发布、架构与测试记录
```

## 当前状态

Supabase 项目和本人账号已创建，迁移已执行，公开注册已关闭。实际账目与笔记只保存在 Supabase 和设备本地，测试数据已清理。已验证：

- 登录、RLS（未登录访问被拒绝）、`sync_snapshot` / `sync_pull` / `sync_push`
- 任务创建、计时开始/结束、计时记录、刷新后继续计时
- 笔记富文本、标签、图片上传与签名 URL、回收站逻辑
- 双端 Realtime 同步（约 1.4 秒内互相看到）
- 离线创建任务并补同步（恢复网络后约 1.3 秒）
- 同文档离线冲突检测、冲突中心与“使用本地版本”解决流程
- 网页生产构建、Android 模拟器登录、初始同步与 TenTap 编辑器加载
- v1.1.0 已通过标签发布流水线：正式签名 APK、公开网页与 Android 模拟器冒烟均通过
- v1.1.1 已发布：Web 端输入中按 Esc 不再误关闭笔记编辑器
