# Cloudflare R2 限制与成本

## 1. 结论

R2 没有“1GB 以上就不能存”的固定存储上限。截至 2026 年 10 月，Cloudflare 官方文档列出的限制是：每个 bucket 的数据存储量和对象数量均 unlimited，单个对象最大 5 TiB；单次上传最大 5 GiB，多段上传最大约 4.995 TiB，最多 10,000 个分片；同一对象 key 的并发写入上限为每秒 1 次。【Cloudflare R2 Limits】

因此，本项目不需要因为数据超过 1GB 就更换存储。是否需要服务器，主要由以下因素决定：

- 是否要公开给多个用户。
- 首次下载和按需加载体验。
- Worker 请求量和 CPU 限制。
- 数据更新频率。
- 可接受的月度成本。

## 2. 当前标准存储价格

Cloudflare 当前 R2 Standard 的公开价格为：

```text
存储：$0.015 / GB-month
Class A 操作：$4.50 / 百万次
Class B 操作：$0.36 / 百万次
互联网出口：免费
```

R2 Standard 当前每月免费额度为：

```text
存储：10 GB-month
Class A：100 万次
Class B：1,000 万次
互联网出口：免费
```

按平均存储量计费。例如持续存储 100GB，一个月的存储费用约为 `(100 - 10) × $0.015 = $1.35`，还未计入操作费用。实际账单以 Cloudflare 账户当前定价为准。【Cloudflare R2 Pricing】

## 3. 对本项目的影响

### 数据文件

行情分片建议按 `symbol/year/month` 拆分，单个对象保持在几 MB 到几十 MB 级别，不要把全市场或全年份合并为一个大对象。这样可以：

- 避免客户端下载无关数据。
- 控制 Worker 内存和响应大小。
- 提高缓存命中率。
- 让单只股票或单个月份可以独立重采集。

### 发布版本

旧版本数据会继续占用 R2 存储空间，因此需要生命周期策略：

```text
保留 current 版本
保留最近 N 个稳定版本
更早版本转归档或删除
```

如果训练会话需要可复现，则不能在训练记录引用的版本仍被删除。可以保留会话使用的 release，或把会话固定到长期归档版本。

### Worker 查询

Worker 只做鉴权、路由、分片定位和转发，不在请求中扫描大文件或拼接全市场数据。一次请求尽量只读取一个 R2 对象，必要时由客户端并行获取少量连续分片。

## 4. Worker 免费计划边界

Cloudflare Workers 当前免费计划的关键限制包括：

```text
请求：100,000 / 天
每个 HTTP 请求 CPU：10ms
每次请求子请求：50
每个 isolate 内存：128MB
```

Worker 对 R2 的 `get` 计为内部子请求。客户端查询 API 如果设计为一次请求只读一个分片，首版通常足够；不要在 Worker 中为一个查询逐对象扫描几十或几百个分片。【Cloudflare Workers Limits】

Worker HTTP 响应本身没有统一的响应体硬限制，但 Workers Cache API 单对象上限为 512MB；Workers Free 计划还限制每日 100,000 请求、每请求 10ms CPU、每请求 50 个子请求和 128MB 内存。因此本项目仍应使用小分片和按需查询，而不是返回巨大的全量数据包。【Cloudflare Workers Limits】

## 5. 发布端限制

GitHub Actions 上传数据时建议使用 S3 兼容 API 或 Wrangler，而不是频繁调用 Cloudflare REST 管理 API。Cloudflare 文档说明 R2 REST API 的管理调用有账户级速率限制，高吞吐对象操作应使用 S3 兼容 API 或 Workers API。【Cloudflare R2 Limits】

采集发布必须使用不可变版本目录，避免对同一个对象 key 高频并发覆盖。发布完成后只更新一个很小的 `current.json` 指针。

## 6. 推荐结论

本项目从第一版开始就使用：

```text
R2 Standard
版本化对象
按股票/年份/月分片
Worker 按需读取
客户端 IndexedDB 缓存
保留最近稳定版本并清理旧版本
```

对于个人使用或小规模测试，R2 免费额度可能覆盖早期成本。公开使用时，成本主要会随着请求数量、旧版本保留量和 Worker 计划增长，而不是被“1GB 存储上限”卡住。

## 7. 资料来源

- [Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/)
- [Cloudflare R2 Limits](https://developers.cloudflare.com/r2/platform/limits/)
- [Cloudflare Workers Limits](https://developers.cloudflare.com/workers/platform/limits/)

以上数字是截至 2026 年 10 月 26 日查阅官方页面后的工程基线；Cloudflare 会调整价格、免费额度和平台限制，部署前应重新核对官方页面。
