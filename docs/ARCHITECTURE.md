# 系统架构

## 1. 总体架构

```text
                         GitHub Actions
              采集 / 校验 / 数据发布 / 打包
                              │
                              ▼
                        Cloudflare R2
       行情分片 + Web 资源包 + 版本 manifest
                              │
                              ▼
                       Cloudflare Worker
                Token 校验 / 查询 / 缓存 / 限流
                              │
                 ┌────────────┴────────────┐
                 ▼                         ▼
              Web 浏览器                Android APK
          React + Vite + TS          Capacitor WebView
                 │                         │
                 └────────────┬────────────┘
                              ▼
                     共享 TypeScript 核心
             回放引擎 / 账户引擎 / 指标计算
                              │
                              ▼
                  IndexedDB 本地缓存与训练记录
```

## 1.1 热更边界

热更只覆盖 Web 资源：HTML、JavaScript、CSS、图表配置和其他静态资源。Android 原生代码、Capacitor 插件、权限、签名和宿主容器的变化必须通过新的 APK/AAB 发布。

Android 在用户手动检查更新时读取热更 manifest，校验 `minNativeVersion` 和 API 版本，再按文件路径与 SHA-256 复用未变化文件、下载新增或变化文件。完整目录校验通过后原子安装，由用户应用更新；下载或校验失败不会切换，资源启动超时则回滚到内置版本。

数据发布、Web 热更和 Android 原生包发布是三条独立流水线，但使用同一套版本元数据。

## 2. 前端技术选型

### React + Vite + TypeScript

适合首版原因：

- Web 开发和 Android WebView 复用率高。
- 交易引擎、数据模型、指标计算可以放在独立 TypeScript 包。
- Vite 构建简单，适合 Capacitor 集成。

### Lightweight Charts

作为首选金融图表 SDK，用于：

- 5 分钟 K 线。
- 成交量。
- 十字光标和缩放。
- 交易点位标记。
- 移动端触摸交互。

指标计算、训练状态和账户逻辑不放进图表组件。图表组件只接收标准化 series 数据和标记数据。

### Capacitor

使用同一套 Web 前端打包 Android。原生能力仅在需要时增加，例如本地文件、通知、分享或应用版本信息。

## 3. 核心模块

```text
packages/core
  replay-engine       逐根展示、时间推进、尾盘状态
  trading-engine      订单校验、撮合、结算、费用
  account-model       账户、仓位、权益、流水
  indicator-engine    MA、MACD、RSI 等指标
  training-sampler    股票和连续交易日随机抽样

apps/web
  chart-view          图表与指标布局
  trading-panel       操作面板
  account-panel       账户与收益
  training-flow       训练配置和报告

apps/android
  Capacitor 壳和原生适配

packages/data-client
  Worker API 客户端
  manifest 解析
  分片下载与 IndexedDB 缓存
```

## 4. 数据访问策略

所有历史数据统一发布到 R2。小数据和大数据使用同一接口：

- 小范围：客户端下载后缓存。
- 大范围：按股票、年份、月份或训练区间按需下载。
- 数据文件版本化，不原地修改已发布分片。

## 5. 一致性要求

相同的：

- 数据版本。
- 训练配置。
- 随机种子。
- 用户操作序列。

必须在 Web 和 Android 得到相同的成交、结算和收益结果。账户引擎应设计为纯函数或可重放事件流，避免依赖 UI 状态。

## 6. 安全边界

客户端读取 Token 会被打包进浏览器或 APK，不是严格意义的秘密。它只能用于基础访问门槛，不可作为用户认证或数据保密手段。

真正的采集和发布凭证只存在于 GitHub Actions Secrets、Cloudflare Worker Secrets 或 R2 访问配置中。
