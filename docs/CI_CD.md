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
  上传 APK/AAB 和构建元数据

web-release.yml
  release tag 或手动触发
  构建 Web -> 生成文件哈希 -> 上传 R2 web/{version}
  生成并发布 web manifest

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

## 4. 必要 Secrets

GitHub Secrets 中至少包含：

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
R2_ACCESS_KEY_ID
R2_SECRET_ACCESS_KEY
R2_BUCKET
HOT_UPDATE_BASE_URL
ANDROID_KEYSTORE_BASE64
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS
ANDROID_KEY_PASSWORD
```

实际名称可以调整，但数据发布凭证、Android 签名凭证和客户端读取 Token 必须分开。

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
- GitHub Action 能构建 Android Debug APK。
- Android 能加载内置 Web 资源。
- Android 能下载一个新的 Web 资源版本。
- 新版本校验失败时自动回滚。
- Worker API 版本不兼容时阻止启用新资源。
- 手动把 current manifest 指回旧版本后，浏览器和 Android 都能恢复。

## 7. Android 构建环境

构建 Action 需要固定 Node、Java、Android SDK 和 Capacitor 版本，避免本地可以构建、CI 不能构建。当前 Capacitor 官方环境文档要求 Node.js 22 或更高版本，并依赖 Android Studio 和 Android SDK；具体 API level 以项目锁定的 Capacitor/Gradle 版本为准。【Capacitor Environment Setup】

Action 应缓存 npm 依赖和 Gradle 依赖，但不能缓存签名文件或任何 Cloudflare 凭证。Release 构建必须在 CI 中注入签名材料，构建完成后只上传 APK/AAB 和校验摘要。

## 8. 当前工作流文件

仓库中的 `.github/workflows/` 提供：

- `web-ci.yml`：PR 和主分支提交的 typecheck、build、manifest 验证。
- `android-build.yml`：构建 Web、同步 Capacitor、生成 Android Debug APK，并上传 APK 与元数据。
- `web-release.yml`：构建 Web ZIP、生成 SHA-256、生成热更清单；配置 R2 Secrets 后上传版本目录和 `current.json`。

Release 工作流默认只发布不可变版本目录；只有最后一个小的 `current.json` 指针允许被覆盖。
