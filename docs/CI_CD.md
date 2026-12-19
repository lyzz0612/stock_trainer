# CI/CD 与 GitHub Actions 打包

## 1. 优先级

热更模块和 Android 打包 Action 在行情采集与训练页面之前完成。先用占位页面验证完整发布链路，避免业务实现完成后才发现 Web、Android 和热更的版本边界不清楚。

## 2. 工作流

```text
web-ci.yml
  push/PR
  安装依赖 -> lint -> typecheck -> test -> build

android-build.yml
  手动触发或 release tag
  构建 Web -> 同步 Capacitor -> Gradle assemble/bundle
  上传签名 APK/AAB 到 R2 stock_trainer/android/{version}

web-release.yml
  master 每次推送或手动触发
  Action 自动递增 Web 版本号 -> 一次构建网页和 Android Web 更新文件
  从 Secret Gate 获取 R2 凭证 -> 生成逐文件哈希
  上传 R2 stock_trainer/web/{version} -> 更新 stock_trainer/updates/current.json

worker-deploy.yml
  Worker 变更时部署

data-update.yml
  定时采集 -> 清洗 -> 校验 -> 上传 R2 数据版本
  最后更新数据 current 指针
```

## 3. 发布产物

每次 Web 发布都保存：

- Web 版本号。
- Git commit SHA。
- API 版本。
- 资源 manifest。
- 资源文件 SHA-256。
- 构建时间。

每次 Android 发布都保存：

- 原生版本号。
- Web 版本号。
- APK/AAB。
- 签名校验信息。
- 最低支持的 Web manifest 版本。

## 4. 密钥来源

Web 和 Android 发布通过 `lyzz0612/shared-workflows/fetch-secrets@v1` 使用 GitHub OIDC 从 Secret Gate 获取密钥，不在调用方仓库重复配置 GitHub Secrets：

```text
android/jks: alias, base64, key_password, password
cf/r2: access_key_id, account_id, bucket, public_base_url, secret_access_key
```

两个工作流均需 `id-token: write`；stock_trainer 的 OIDC 身份需为 normal 并获授权读取这两个组。数据发布凭证、Android 签名凭证和客户端读取 Token 必须分开。

## 5. 环境

建议至少区分：

```text
preview：PR 或手动验证
staging：测试 R2 前缀和测试 Worker
production：正式 Web、Android 和行情数据
```

热更资源必须先发布到 staging，验证启动和回滚，再切换 production manifest。

## 6. 首个验收标准

在开始训练功能开发前完成：

- 浏览器访问线上 Web 资源。
- GitHub Action 能构建 Web。
- GitHub Action 能构建 Android Release APK/AAB。
- Android 能加载内置 Web 资源。
- Android 能下载一个新的 Web 资源版本。
- 新版本校验失败时自动回滚。
- Worker API 版本不兼容时阻止启用新资源。
- 手动把 current manifest 指回旧版本后，浏览器和 Android 都能恢复。

## 7. Android 构建环境

构建 Action 需要固定 Node、Java、Android SDK 和 Capacitor 版本，避免本地可以构建、CI 不能构建。当前 Capacitor 官方环境文档要求 Node.js 22 或更高版本，并依赖 Android Studio 和 Android SDK；具体 API level 以项目锁定的 Capacitor/Gradle 版本为准。【Capacitor Environment Setup】

Action 应缓存 npm 依赖和 Gradle 依赖，但不能缓存签名文件或任何 Cloudflare 凭证。Release 构建必须在 CI 中注入签名材料，构建完成后只上传 APK/AAB 到 R2。

## 8. 当前工作流文件

仓库中的 `.github/workflows/` 提供：

- `web-ci.yml`：PR 和主分支提交的 typecheck、build、manifest 验证。
- `android-build.yml`：独立的手动/安卓标签发布流程，从 Secret Gate 获取签名与 R2 凭证，构建签名 Release APK/AAB，并只上传到 R2 `stock_trainer/android/{version}/`，不发布 Android Web 热更。
- `web-release.yml`：每次推送 master 自动生成递增版本号，同一次 Web 构建同时发布网页和 Android Web 更新文件到 R2 `stock_trainer/web/{version}/`，再更新 `stock_trainer/updates/current.json`；版本号通过 `VITE_WEB_VERSION` 注入界面，不在源码中手工维护。

Release 工作流默认只发布不可变版本目录；只有最后一个小的 `current.json` 指针允许被覆盖。
