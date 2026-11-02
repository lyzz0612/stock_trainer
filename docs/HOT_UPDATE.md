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
web/{web_version}/index.html
web/{web_version}/assets/...
manifests/web/{web_version}.json
manifests/current.json
bundles/{web_version}.zip
```

manifest 至少包含：

```json
{
  "webVersion": "2026.10.26.1",
  "minNativeVersion": "1.0.0",
  "entry": "index.html",
  "baseUrl": "https://assets.example.com/web/2026.10.26.1/",
  "sha256": "...",
  "publishedAt": "2026-10-26T00:00:00Z",
  "rollbackTo": "2026.10.25.3"
}
```

当前实现使用 `@capawesome/capacitor-live-update` 的自托管 ZIP 模式。`dist/hot-update.json` 是客户端读取的最小清单，字段为 `bundleId`、`bundleUrl`、可选的 SHA-256 `checksum` 和可选的 `signature`。本项目按 Capacitor 7 Android 插件实现生成小写十六进制 SHA-256；Web 浏览器不执行 OTA 切换，只使用普通 HTTP 缓存；Android 端才会下载 ZIP、校验、设置下一版本并在重启后调用 `ready()`。

注意：插件的 `downloadBundle()` 没有提供自定义请求头参数，因此 `bundleUrl` 必须是原生端可直接访问的 HTTPS URL。可以使用 R2 自定义域名、Worker 公共下载路由或短期签名 URL；不要把需要 `X-App-Token` 请求头才能访问的 Worker 路由直接填入 `bundleUrl`。manifest 查询可以保留简单 token 校验，但客户端内置的 `VITE_APP_TOKEN` 不是服务器秘密，只能作为低权限、可轮换的访问标识。

manifest 的 `baseUrl`、文件清单和哈希由发布流水线生成，不允许客户端自行拼接未声明的资源路径。

## 4. Android 启动流程

生产环境不能把 Capacitor 的 Live Reload 配置当成热更实现。Live Reload 的 `server.url` 用于开发时连接本地 Web 服务；生产热更由 Live Update 插件的原生启动层负责把已校验的资源目录提供给 WebView。

```text
启动 Capacitor 容器
  -> 读取本地 last-known-good 资源
  -> 请求当前 manifest
  -> 校验 minNativeVersion
  -> 下载到临时目录
  -> 校验文件哈希和 manifest 签名
  -> 原子写入 active 指针
  -> 加载新资源
  -> 启动成功后标记为 last-known-good
```

任何一步失败都继续使用上一个成功资源版本。不能直接覆盖当前正在使用的资源目录。

阶段 0 的验收至少要验证：冷启动加载内置资源、下载后加载热更资源、断网启动、校验失败回滚和从旧版本恢复。当前代码已接入 `ready()`、`downloadBundle()`、`setNextBundle()` 和 `reload()`；真实 R2/Worker URL 与签名密钥通过构建环境注入。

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

回滚只需要把 `manifests/current.json` 指回上一个 Web 版本。资源包不可变，不在原目录覆盖文件。

Android 客户端至少保留两个本地可用版本：当前版本和上一个稳定版本。首次安装或没有可用缓存时才必须联网下载初始资源。

## 8. 安全

- 只允许 HTTPS。
- manifest 和资源包使用 SHA-256 校验。
- Android 端建议增加发布签名校验，避免 R2 上的资源被替换后直接执行。
- 客户端 Token 不作为热更签名密钥。
- 热更模块不下载或执行任意用户输入的脚本地址。
