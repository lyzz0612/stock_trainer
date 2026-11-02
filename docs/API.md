# Cloudflare Worker API

## 1. 约定

基础地址由部署环境配置。读取接口使用简单 App Token：

```http
X-App-Token: <client-read-token>
```

这个 Token 会出现在 Web 资源或 APK 中，只能作为基础访问门槛，不能当作真正的秘密。

采集发布使用独立的服务端凭证，不与客户端 Token 共用。

## 2. 接口

### GET /v1/health

检查 Worker 是否可用。

响应：

```json
{
  "ok": true,
  "release": "2026-10-26T01-00-00Z"
}
```

### GET /v1/manifest

返回当前发布版本、数据粒度、可训练股票统计和分片索引。

查询参数：

```text
?version=latest
```

### GET /v1/stocks

返回可用于训练的股票列表。

查询参数：

```text
?market=cn
?min_days=20
?search=600000
```

响应字段至少包括：

```text
symbol
name
exchange
first_date
last_date
complete_days
bar_count
```

### GET /v1/bars

查询指定股票和日期范围的 5 分钟 K 线。

必填参数：

```text
symbol=600000
from=2025-01-02
to=2025-01-31
```

限制：

- 单次日期范围有限制。
- 单次返回总 bar 数有限制。
- 只允许读取 manifest 中存在的股票和日期。
- 不支持客户端自定义上游数据源查询。

### GET /v1/training-sample

可选的服务端抽样接口，用于返回可训练样本元数据。首版也可以由客户端读取 manifest 后本地抽样。

参数：

```text
?days=20
?seed=optional
```

返回：

```json
{
  "symbol": "600000",
  "from": "2025-01-02",
  "to": "2025-01-29",
  "available": true
}
```

## 3. 缓存策略

- 版本化行情分片：长缓存，因为对象不可变。
- `current.json`：短缓存。
- `manifest`：短到中等缓存。
- 股票列表：中等缓存。
- 健康检查：不缓存或极短缓存。

Worker 应尽量只负责路由、权限、分片定位和缓存，不在请求路径中解析全量数据。

## 4. 错误格式

```json
{
  "error": {
    "code": "INVALID_RANGE",
    "message": "requested range is too large"
  }
}
```

推荐错误码：

```text
UNAUTHORIZED
INVALID_PARAMETER
INVALID_RANGE
SYMBOL_NOT_FOUND
DATA_NOT_READY
RATE_LIMITED
INTERNAL_ERROR
```

## 5. 最小安全措施

- 校验 `X-App-Token`。
- 限制单次查询范围和响应大小。
- 对 IP、Token 或设备指纹做基础限流。
- 对外开放 CORS 时只允许必要来源；Android WebView 可使用应用专用来源策略。
- 不在响应中暴露 R2 访问密钥。
- 服务端采集凭证与客户端读取 Token 分离。

## 6. Worker 实现基线

仓库中的 `worker/` 已提供 R2 读取 Worker。它使用 `releases/{releaseId}/manifest.json` 和 `manifests/current.json` 定位版本，通过 manifest 中的 `shards` 列表读取 JSON 分片，并限制单次查询最多 31 个自然日、6 个分片和 20,000 根 K 线。Worker 不解析上游数据源，也不暴露 R2 凭证。
