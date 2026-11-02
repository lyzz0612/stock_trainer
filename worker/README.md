# Stock Trainer Worker

首版 Worker 只负责读取 R2 的版本化 JSON 分片：

- `GET /v1/health`
- `GET /v1/manifest`
- `GET /v1/stocks`
- `GET /v1/bars?symbol=600000&from=2025-01-02&to=2025-01-31`
- `GET /v1/training-sample?days=20&seed=...`

所有接口都需要 `X-App-Token`。客户端 token 只是访问门槛，不是服务器秘密。部署前设置：

```sh
npx wrangler secret put APP_TOKEN
npx wrangler deploy
```

R2 对象约定：

```text
releases/{releaseId}/manifest.json
releases/{releaseId}/bars/{symbol}/{year}/{month}.json
manifests/current.json
```

`current.json` 可以是 `{ "releaseId": "..." }`，也可以是 `{ "manifestKey": "releases/.../manifest.json" }`。
