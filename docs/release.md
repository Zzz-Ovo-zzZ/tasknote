# 版本与发布

## 版本号

- 语义化版本：`主版本.次版本.补丁版本`。
- `package.json.version` 是唯一版本来源。
- `app.json.expo.version` 必须与 `package.json.version` 一致。
- Android `versionCode` 按 `主版本 * 10000 + 次版本 * 100 + 补丁版本` 计算。
- Git 标签格式：`tasknote-v<版本号>`，例如 `tasknote-v1.1.0`。

设置新版本：

```powershell
npm run version:set -- 1.2.0
```

该命令会同步更新 `package.json`、`package-lock.json`、`app.json` 的版本和 `android.versionCode`。之后手动更新 `CHANGELOG.md`。

## 发布流程

1. 完成代码和测试，更新 `CHANGELOG.md`。
2. 执行 `npm run version:set -- X.Y.Z`。
3. 提交代码。
4. 打标签并推送：

   ```powershell
   git tag -a tasknote-vX.Y.Z -m "计划笔记 vX.Y.Z"
   git push origin tasknote-vX.Y.Z
   ```

5. GitHub Actions 的 `tasknote release` 工作流会：
   - 校验标签、`package.json`、`app.json` 的版本一致；
   - 运行类型检查、Lint 和单元测试；
   - 构建网页静态文件并推送到公开分发仓库 `tasknote-site`；
   - 用正式 keystore 构建 Android release APK，并校验签名；
   - 在公开分发仓库创建同名标签和 Release，上传带版本号的 APK；
   - 计算 APK 的 SHA-256 和签名证书信息并写入发布日志。
   - 把包含 `apkUrl` 和 `apkSha256` 的 `version.json` 写入公开网页，供应用内检查更新使用。

## 需要配置的 Secrets（仅源码仓库 Actions Secrets）

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`（Publishable key，非 secret key）
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_PASSWORD`（当前与 keystore 密码一致）
- `ANDROID_KEY_ALIAS`（默认 `tasknote`）
- `DIST_REPO_TOKEN`：对公开分发仓库有写入权限的 GitHub token，建议使用仅授予该仓库 Contents 写入权限的 fine-grained token

正式签名密钥的本地备份在仓库之外，丢失后无法再覆盖升级，请务必离线备份。

## 发布物

- 网页：`https://zzz-ovo-zzz.github.io/tasknote-site/`
- APK：公开分发仓库的 GitHub Releases，文件名为 `tasknote-android-<版本>.apk`。
- 版本清单：`https://zzz-ovo-zzz.github.io/tasknote-site/version.json`，包含版本号、发布页、APK 下载地址和 APK SHA-256。
- Android 应用在“我的 → 关于”中检查更新，下载并校验 APK 后交给系统安装器；不会静默安装或绕过系统确认。
- 只有标签触发的正式发布才写入公开分发仓库；普通分支提交不发布。
