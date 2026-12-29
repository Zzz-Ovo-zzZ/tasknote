# 部署说明

## 当前线上地址

- 网页端：<https://zzz-ovo-zzz.github.io/tasknote-site/>（GitHub Pages，标签发布时自动部署）
- 公开分发仓库：<https://github.com/Zzz-Ovo-zzZ/tasknote-site>
- 公开源码仓库：<https://github.com/Zzz-Ovo-zzZ/tasknote>

公开分发仓库只放构建后的网页与 APK Release，不放源码、源代码映射或密钥。正式版本发布流程见 [release.md](release.md)，隐私边界见 [privacy.md](privacy.md)。

GitHub Pages 使用子路径，发布工作流通过 `EXPO_PUBLIC_WEB_BASE_PATH=/tasknote-site` 设置 Expo Router 的 `experiments.baseUrl`。部署产物同时复制 `index.html` 为 `404.html` 作为兜底，并放置 `.nojekyll`，避免 `_expo` 等目录被 Jekyll 忽略。

## 网页端本地构建

```powershell
npx expo export --platform web
```

静态路由包含 `/login`、`/`、`/notes`、`/settings`。GitHub Pages 上直接访问这些路径由平台和 `404.html` 兜底处理。

## Android 构建

发布工作流会在 GitHub Actions 中执行：

1. `npx expo prebuild --platform android --clean`
2. 通过 `plugins/withReleaseSigning.js` 注入正式签名配置
3. 解码 Actions Secret 中的 keystore
4. `./gradlew assembleRelease`
5. 使用 Android build-tools 的 `apksigner` 校验 APK 签名

本地没有正式 keystore 时，release 配置仍会回退为 debug 签名，仅用于开发调试；正式发布只允许通过标签触发的 `tasknote release` 工作流，该工作流要求签名 Secrets 完整并通过签名校验。

- `app.json` 中设置了 `scheme: tasknote`、包名 `com.zzz.tasknote`、版本号和 `versionCode`。
- TenTap 编辑器含原生模块，正式 APK 与 Expo Go 的行为不同，必须真机或模拟器验收编辑器、图片选择和键盘。

## Supabase 环境变量

- 只需要 Publishable key；不要把 secret key 或数据库密码放进客户端。
- `.env.local` 不提交；GitHub Actions Secrets 在源码仓库配置 Supabase URL 与 Publishable key。源码公开不影响 Secrets 的私密性。
