# 两台电脑协同与 Git 同步

## 仓库权限

| 仓库 | 可见性 | 用途 |
|---|---|---|
| `Zzz-Ovo-zzZ/tasknote` | 公开 | 计划笔记源码、测试、文档、版本标签 |
| `Zzz-Ovo-zzZ/tasknote-site` | 公开 | 网页分发、APK Release |
| `Zzz-Ovo-zzZ/office-assistant` | 私有 | 原有办公/生活资料，不对外开放 |

私有仓库不等于只读：使用同一个 GitHub 账号，在任意电脑上都可以正常 clone、pull、commit、push 私有仓库。需要 GitHub 登录凭据；公开仓库读取无需登录，但 push 仍需要该账号的写权限。

## 另一台电脑首次配置

1. 安装 Git 和 Node.js 22（npm）。
2. 用同一个 GitHub 账号完成 Git 登录（Git Credential Manager 的浏览器登录即可）。如果第一次 push 提示认证，完成一次登录后系统会记住凭据。
3. 克隆源码仓库并安装依赖：

   ```powershell
   git clone https://github.com/Zzz-Ovo-zzZ/tasknote.git
   cd tasknote
   npm ci
   ```

4. 本地环境变量：把 `.env.example` 复制为 `.env.local`，填入 Supabase 项目的 **Project URL** 和 **Publishable key**。可以跨电脑复制这个值，但不要放进 Git；登录密码不需要本地保存，不要复制到仓库或聊天。
5. 启动网页预览：

   ```powershell
   npx expo start --web
   ```

6. 修改前先看 [optimization-plan.md](optimization-plan.md)；改完至少运行：

   ```powershell
   npm run typecheck
   npm run lint
   npm run test
   ```

Android 本地构建需要 JDK 17 和 Android SDK；只做代码优化/网页验证时不必配置。正式 APK 仍由 GitHub Actions 或后续约定的方式构建，签名密钥不需要复制到第二台电脑。

## 每次在两台电脑之间同步

开始工作前：

```powershell
git status
git pull --rebase origin main
```

- 如果本机有未提交修改，先提交到分支或暂存，不要在脏工作区直接拉取。
- 如果两台电脑可能同时改代码，各自新建一个分支（例如 `opt/2026-12-30-task-sort`），提交并推送；在 GitHub 合并到 `main` 后，另一台电脑再拉取。
- 如果只是一个人按顺序改，可以在提交前拉取，再直接推送到 `main`；不要对已经推送的 `main` 使用强推。
- 提交并推送：

  ```powershell
  git add .
  git commit -m "中文说明"
  git push origin main
  ```

- 另一台电脑继续前再次 `git pull --rebase origin main`，确认拿到最新代码和 `docs/optimization-plan.md` 的状态。

## 版本发布

- 只有用户明确说“发版本”时，才执行版本号更新（`npm run version:set -- X.Y.Z`）、更新 `CHANGELOG.md`、打标签并推送。
- 标签 `tasknote-vX.Y.Z` 触发发布工作流；普通提交只跑 CI。
- 发布完成后另一台电脑 `git pull` 获取新代码，`tasknote-site` 上的网页和 APK Release 自动更新。
- 签名 keystore、GitHub Actions Secrets、`DIST_REPO_TOKEN` 只保留在 GitHub Secrets 和本机安全备份中，不随 Git 同步。

## 旧目录提醒

- 优化计划笔记请使用 `tasknote` 仓库，不要修改 `office-assistant/apps/tasknote` 里的旧副本。
- `office-assistant` 是另一个私有仓库，办公资料继续在那里维护；同一账号依然可以正常编辑。
