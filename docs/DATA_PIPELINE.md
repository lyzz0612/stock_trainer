# 数据采集与发布

## 1. 目标

在本地机器采集免费行情，统一成可回放的 5 分钟数据，做质量校验后发布到 Cloudflare R2，再由 Worker 提供查询接口。

本项目定位为个人使用（见 D-021），数据不对外分发。采集在本地运行，GitHub Actions 只保留手动触发的辅助流程（见第 7 节）。

行情数据与 Web 热更资源使用不同的 R2 前缀和发布版本：

```text
releases/{release_id}/bars/...
web/{web_version}/...
mobile/{native_version}/...
manifests/current.json
```

更新行情不应触发 Android 原生包重建；更新原生 Capacitor 插件或权限时必须重新构建 APK/AAB。

## 2. 采集范围

默认采集入口：当前价格低于 20 元的股票。

手工指定股票：不受价格限制。

采集入口筛选不影响训练资格。只要数据已采集、完整且通过质量检查，训练时就可以随机到该股票，无论其训练历史价格是否高于 20 元。

个人使用不需要覆盖全市场。股票池规模和选取方式（按价格筛选，或手工列表）尚未确定，下文估算以 300 只为例。

## 3. 预算策略

采用总数据量预算，而不是每只股票固定年限：

1. 优先覆盖更多股票。
2. 保证每只进入训练池的股票有最小连续交易日数量。
3. 数据预算有剩余时，再扩展已有股票的历史年份。
4. 手工指定股票可以获得更高的采集优先级。

每次发布记录：

```text
compressed_bytes
bar_count
stock_count
available_days
first_date
last_date
```

按第 4 节实测（单只股票每年 gzip 后约 174 KB、拉取约 17 秒）估算：

| 股票池 | 存储（2020-01 至 2026-11，约 6.8 年） | 首次回填（不被限流时的下限） | 每日增量 |
|---|---:|---:|---:|
| 300 只 | 约 355 MB | 约 9.6 小时 | 约 1.5 分钟 |
| 5,223 只（全部 A 股） | 约 6.2 GB | 约 168 小时 | 约 25 分钟 |

存储在 R2 免费额度（10 GB）内。瓶颈是回填时长和 BaoStock 限流，因此回填必须可中断续跑。

## 4. 数据源适配

数据源通过适配器接入，客户端不直接依赖任何上游数据源格式。首版主数据源改为 BaoStock（见 D-022）。仓库中的 `scripts/collect_data.py` 目前只支持 `--provider akshare` 和本地 CSV fixture，BaoStock 适配器尚未实现。

### 4.1 数据源探针结果（2026-11-02，本地网络实测）

| 项目 | BaoStock | AKShare 东方财富 `stock_zh_a_hist_min_em` | AKShare 新浪 `stock_zh_a_minute` |
|---|---|---|---|
| 连接 | 可用 | 每次请求被服务端重置（WinError 10054） | 可用 |
| 5 分钟历史起点 | 2020-01-02（2019 年无数据） | 未测出 | 只有最近约 42 个交易日 |
| 每日根数 | 600000 在 2020–2025 年每个交易日都是 48 根 | — | — |
| 覆盖 | 沪深主板、创业板、科创板 | — | — |
| 北交所 | 不支持（错误码 10004011） | — | — |

其他实测数据：

- 600000 的 2025 全年 5 分钟数据：11,664 根、243 个交易日，单次拉取 16.8 秒，JSON 原始 750 KB，gzip 后 174 KB。
- `query_all_stock(day="2026-10-30")` 返回 7,445 个代码，其中 60/68/00/30 开头的 A 股 5,223 只。该接口只返回当日仍在上市的股票，按它建池会排除已退市股票。
- 停牌日（日线 `tradestatus=0`）没有 5 分钟数据，会自然落入“不完整交易日”，不需要单独识别。
- 服务器为 `public-api.baostock.com:10030`（上海电信，原始 TCP 协议，非 HTTP）。

### 4.2 BaoStock 限流

累计查询约 25 个“股票×年”后，登录仍成功但查询不再返回，之后连登录也超时。无法确认是限流还是服务端临时故障，安全的请求速率仍未测出。因此采集脚本必须：

- 按股票、年份记录进度，支持中断后续跑。
- 请求之间留间隔，单次查询设置超时，超时后跳过并在下次重试。
- 默认串行，在测出可用速率前不并发。

### 4.3 BaoStock 字段差异

- 时间字段格式为 `20200102093500000`（`yyyyMMddHHmmssSSS`），需要转换为 `2020-01-02T09:35:00+08:00`。
- 成交量单位为股；东方财富接口一般为手，两者相差 100 倍。适配器统一输出为股。
- 价格使用 `adjustflag="3"`（不复权），与日内训练默认不复权一致。

适配器输出统一字段：

```text
symbol
exchange
trade_date
timestamp
open
high
low
close
volume
amount
source
adjust_type
```

日内训练默认使用不复权价格。复权字段保留在数据元信息中，用于以后扩展长期收益分析。

## 5. 数据质量检查

每次发布前必须检查：

- 时间戳唯一且递增。
- OHLC 关系有效：`high >= max(open, close, low)`，`low <= min(open, close, high)`。
- 交易时段符合配置。
- 交易日的 K 线数量达到预期或被明确标记为不完整。
- 停牌日、节假日和异常空洞不被误认为完整交易日。
- 成交量和成交额没有明显格式错误。
- 同一股票同一天不重复发布。

不完整交易日不能进入随机训练样本，但可以保留在原始归档中供诊断。

## 6. 发布版本

不得直接覆盖当前线上数据。使用不可变版本目录：

```text
releases/{release_id}/manifest.json
releases/{release_id}/bars/{symbol}/{year}/{month}.json.gz
```

发布顺序：

1. GitHub Actions 采集到临时目录。
2. 标准化并校验。
3. 上传新版本数据分片。
4. 上传新版本 `manifest.json`。
5. 校验 R2 上的对象数量和 manifest 引用。
6. 最后更新 `current.json` 指向新版本。

如果中途失败，`current.json` 继续指向旧版本，不影响线上读取。

### 6.1 当前实现的缺口

- **没有增量合并。** `collect_data.py` 每次运行只把本次采集的数据写成一个新版本，然后由工作流把 `current.json` 指向它。第二次运行后，之前采集的数据就不在当前版本里了。
- **分片无法跨版本复用。** 分片路径在 `releases/{release_id}/` 下，每次发布都要重新上传全部历史分片。
- **manifest 随股票数线性增长。** 每只股票都带 `complete_dates` 列表，`shards` 也全部列在一个文件里。300 只股票时 manifest 约 6 MB，全部 A 股时约 140 MB。Worker 每个请求都会读取并解析整个 manifest，超出免费计划每次请求 10 ms CPU、128 MB 内存的限制。
- **时间戳没有时区。** 脚本输出 `2025-01-02T09:35:00`，第 8 节示例为 `+08:00`。

### 6.2 建议的对象布局（未实现）

```text
manifests/current.json                     { releaseId }，短缓存
releases/{release_id}/index.json           每只股票一行：symbol, name, exchange, first_date, last_date, complete_days
releases/{release_id}/meta/{symbol}.json   该股票的 complete_dates 和分片列表
bars/{symbol}/{yyyy}/{mm}/{content_hash}.json.gz   不可变，按内容寻址，各版本共享
```

- 增量发布只上传有变化的当月分片和对应的 `meta/{symbol}.json`，未变化的历史分片由新版本直接引用。
- Worker 处理 `/v1/bars` 时只读取对应股票的 `meta/{symbol}.json` 和所需分片，不再解析全量 manifest。
- `/v1/stocks` 读取 `index.json`；`/v1/training-sample` 先从 `index.json` 选股票，再读取该股票的 meta。

### 6.3 与训练规则的冲突

- Worker 的 `MAX_RANGE_DAYS = 31` 按自然日限制范围。20 个交易日跨春节时可能超过 31 个自然日，路线图阶段 7 的 60 个交易日（约 85 个自然日）一定会被拒绝。限制应改为按交易日计数，或由客户端分段请求。
- `training-sample` 从 `complete_dates` 中取连续项，而该列表跳过停牌日和不完整交易日，抽到的区间可能前后跨越长期停牌。是否允许这种区间尚未决定。

## 7. 采集位置与 GitHub Actions

BaoStock 服务器位于上海，GitHub 托管 runner 位于海外，跨境访问是否稳定尚未实测。按 D-021，回填和日常增量都在本地机器运行，由本地脚本上传到 R2。

`data-update.yml` 目前仍保留每个工作日的定时任务，且写死了 600000 和 2025 年 1 月，并使用 AKShare。在本地采集流程落地前，应去掉定时触发，只保留 `workflow_dispatch`，避免用单月数据覆盖 `current.json`。该工作流文件尚未修改。

原建议工作流（多用户场景）：

```text
data-update.yml
  schedule：每日收盘后运行
  workflow_dispatch：支持手动补采
  steps：采集 -> 清洗 -> 校验 -> 压缩 -> 上传 -> 发布 current

worker-deploy.yml
  Worker 代码变更时部署

web-deploy.yml
  Web 前端变更时构建和部署
```

定时工作流要允许延迟和重复运行，因此采集任务必须幂等。上传对象使用版本路径，重复运行不会污染当前版本。

所有上游和 Cloudflare 凭证放在 GitHub Secrets，不写入仓库。

## 8. 文件格式

采集端可使用 Parquet 作为归档和分析格式。发布端首版使用压缩 JSON，便于浏览器和 Worker 调试：

```json
{
  "symbol": "600000",
  "interval": "5m",
  "bars": [
    ["2025-01-02T09:35:00+08:00", 10.1, 10.2, 10.0, 10.15, 123456, 1250000]
  ]
}
```

当数据规模或性能需要变化时，可以切换为 MessagePack 或 Arrow IPC，但客户端 API 不变。
