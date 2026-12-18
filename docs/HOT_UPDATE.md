# Web/Android 热更模块

## 1. 目标

在不重新安装 Android APK 的情况下更新 Web 层功能，同时保证版本可验证、可回滚，并让浏览器和 Android 使用同一套 Web 资源发布物。

## 2. 热更范围

允许热更：

- HTML、JavaScript、CSS。
- 图表配置、指标配置和训练 UI。
- Worker API 地址和非敏感客户端配置。
- 其他随 Web 构建产出的静态资源。

不允许通过热更替换：

- Android 原生代码。
- Capacitor 插件版本。
- Android 权限、签名和应用包信息。
- 需要应用商店重新审核的原生能力。
- 任何服务端私钥、R2 密钥或发布凭证。

## 3. 资源发布结构

```text
stock_trainer/web/{web_version}/index.html
stock_trainer/web/{web_version}/assets/...
stock_trainer/web/{web_version}/manifest.json
stock_trainer/updates/current.json
stock_trainer/android/{version}/...
```

manifest 包含版本边界和逐文件校验信息：

```json
{
  "webVersion": "web-v1.0.0-1",
  "minNativeVersion": "0.1.0",
  "apiVersion": "v1",
  "entry": "index.html",
  "generatedAt": "2026-10-26T00:00:00Z",
  "assets": [
    { "path": "index.html", "bytes": 1234, "sha256": "..." }
  ]
}
```

Android 使用 `StockTrainerUpdate` 原生插件和 `@capawesome/capacitor-live-update` 配合更新。前者读取当前与远端 manifest，按 `path + sha256` 对比文件：未变化的文件从内置或当前目录复制，新增和变化的文件直接从 R2 版本目录下载，不生成或下载完整 ZIP。所有文件的字节数和 SHA-256 校验通过后，临时目录才原子移动到 Live Update 的版本目录；后者负责设置下一版本、重载 WebView、`ready()` 和启动超时回滚。

`stock_trainer/updates/current.json` 和 R2 文件 URL 必须可由 Android 直接通过 HTTPS 访问。R2 只负责静态存储，不需要 Worker 下载路由或 `X-App-Token`。版本目录不可变，只有 current manifest 会被覆盖且使用短缓存。

## 4. Android 启动流程

生产环境不能把 Capacitor 的 Live Reload 配置当成热更实现。Live Reload 的 `server.url` 用于开发时连接本地 Web 服务；生产热更由 Live Update 插件的原生启动层负责把已校验的资源目录提供给 WebView。

```text
启动 Capacitor 容器
  -> 加载内置或当前已激活的资源目录
  -> 页面就绪后调用 ready()
  -> 用户手动检查更新
  -> 请求 current manifest 并校验版本边界
  -> 复制未变化文件，仅下载新增或变化文件
  -> 校验所有文件的字节数和 SHA-256
  -> 原子安装完整临时目录
  -> 设置下一版本并由用户应用热更
  -> 新页面调用 ready()
```

下载或校验失败不会改动当前版本。新页面未在 `readyTimeout` 内报告就绪时，Live Update 会恢复内置资源；不能直接覆盖当前正在使用的资源目录。

阶段 0 的验收至少要验证：冷启动加载内置资源、差量下载后加载热更资源、断网启动、校验失败不切换和启动失败回滚。当前代码已接入 `ready()`、`setNextBundle()`、`reload()` 和自定义差量下载插件；R2 更新地址通过 Android 构建环境注入。

## 5. 浏览器流程

浏览器使用 HTTP 缓存和资源文件名哈希完成更新。入口 manifest 设置短缓存，带 hash 的静态资源设置长缓存。浏览器更新失败时由服务端保留上一版入口或通过 CDN 回滚。

## 6. API 兼容策略

Web 资源 manifest 应声明所需 API 版本：

```text
apiVersion: v1
```

Worker 在保留旧 API 版本的情况下发布 Web 热更。推荐发布顺序：

1. 先发布向后兼容的 Worker。
2. 再发布 Web 资源。
3. 验证客户端和训练主流程。
4. 最后清理旧 API 或旧资源版本。

## 7. 回滚

回滚只需要把上一个版本目录中的 `manifest.json` 重新发布为 `stock_trainer/updates/current.json`。资源目录不可变，不在原目录覆盖文件。

下载失败的版本不会进入当前资源目录。启动超时回滚到内置资源后，已下载但未使用的版本会由 Live Update 清理；客户端仍可在断网时使用内置或已激活资源。

## 8. 安全

- 只允许 HTTPS。
- 每个资源文件使用 SHA-256 校验，完整目录校验通过后才可激活。
- Android 端建议增加发布签名校验，避免 R2 上的资源被替换后直接执行。
- 客户端 Token 不作为热更签名密钥。
- 热更模块不下载或执行任意用户输入的脚本地址。
