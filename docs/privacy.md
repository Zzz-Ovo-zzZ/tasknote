# 隐私与数据边界

## 不进 Git 的内容

- 登录账号、密码、Supabase 的 `service_role` 密钥或数据库密码
- 笔记标题、正文、标签、图片和任何笔记导出文件
- Android 正式签名 keystore、keystore 密码
- `.env.local`、备份、测试截图、用户日志

## 数据存放位置

- 账号与密码：Supabase Auth（密码由服务端处理，客户端不保存明文）。
- 笔记和图片：Supabase 数据库与私有 Storage Bucket（签名 URL 访问）；同时保存在设备本地数据库。
- 版本信息、源代码和构建说明：公开源码仓库 `tasknote`。
- 构建后的网页和 APK：公开分发仓库 `tasknote-site`；页面入口公开，但笔记和账号仍需要登录并受 RLS 保护。

## GitHub Actions

- Supabase URL、Publishable key、签名 keystore、keystore 密码、分发仓库凭据放在源码仓库的 Actions Secrets 中。源码仓库是公开的，但 Secrets 不会随源码公开。
- 不在 Actions 中保存本人账号密码；需要登录测试时使用单独测试账号或仅在本地测试。
- 不把用户内容上传为 Actions artifact。
- 公开分发仓库不保存源代码、source map 或任何构建密钥。

## 其他

- Publishable key 会出现在公开的网页前端和 APK 中，这是 Supabase 客户端设计的一部分；`service_role` 等管理员密钥绝不能进入客户端或仓库。
- Supabase 保持公开注册关闭，只保留本人账号。
- 源码仓库 `tasknote` 现在是公开仓库：任何人都能阅读客户端代码；账号密码、笔记和发布密钥不进入源码，笔记仍通过 Supabase Auth 和 RLS 保护。
- 旧仓库 `office-assistant` 已设为私有，其旧公开页面已停用；计划笔记只依赖公开源码仓库 `tasknote` 和 `tasknote-site` 分发仓库。该仓库过去的公开历史可能仍被外部缓存，不能视为从未公开。
- 如发现凭据或笔记内容曾经进入公开 Git 历史，应立刻更换凭据，并在新的干净仓库中重新开始历史。
