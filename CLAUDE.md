# 计划笔记（TaskNote）协作规则

## 语言

永远用中文回复、写解释和代码注释。

## 隐私红线

- 本仓库是公开源码仓库；公开分发仓库只接受构建后的网页和 APK Release。
- 账号、密码、Supabase `service_role` 密钥、数据库密码、笔记内容、图片、笔记导出、签名 keystore 及其密码都不得提交到 Git。
- `.env.local`、测试截图、日志、备份和临时文件不得进入仓库。
- 第一次提交或推送前先检查待提交内容，确认没有凭据、笔记或本机路径；公开仓库的任何提交都可能被任何人看到。
- 密码只存在 Supabase Auth；构建凭据只通过 GitHub Actions Secrets 使用。
- 不能使用真实账号做自动化测试；如必须登录测试，请先单独建立测试账号并清理数据。

## 版本与发布

- 版本号唯一来源是 `package.json.version`；使用 `npm run version:set -- X.Y.Z` 同步 `app.json` 与 Android `versionCode`。
- 正式版本使用 Git 标签 `tasknote-vX.Y.Z`；标签推送触发 `tasknote release` 工作流。
- 普通提交不发布版本；不要手动把构建产物提交到公开分发仓库。
- Android 正式签名必须使用固定 keystore；缺少签名 Secrets 时发布工作流应失败，不能静默发布调试签名包。
- 修改版本行为后同步更新 `CHANGELOG.md` 和 `docs/release.md`。

## 工程约定

- 先看 `AGENTS.md` 中 Expo 项目的要求；路由使用 Expo Router，原生目录由 prebuild 生成，不手改生成的 `android/`、`ios/`。
- 改代码后至少运行 `npm run typecheck`、`npm run lint`、`npm run test`。
- 平台差异用平台文件（如 `*.web.ts`）或共享接口处理，保持 Android 与网页数据格式一致。
- 不在客户端代码里写死机器路径、账号密码或管理员密钥。

## 当前工作

- 当前线上版本：`1.1.1`。
- 下一批优化方案已对齐但尚未实现，见 [docs/optimization-plan.md](docs/optimization-plan.md)。
- 另一台电脑的同步方式见 [docs/multi-computer.md](docs/multi-computer.md)。
- 开始修改前先拉取最新 `main`；除用户明确要求外，不升级版本、不打标签、不发布。
