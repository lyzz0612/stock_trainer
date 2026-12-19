# Stock Trainer

一个面向历史行情回放的股票日内做 T 训练应用。

首版目标是：在网页和 Android 上，基于历史 5 分钟 K 线，随机抽取股票和连续交易日，让用户在不看未来数据的前提下进行一次日内做 T，累计账户收益并与底仓持有基准比较。

## 当前方案

- 前端：React + Vite + TypeScript
- 图表：Lightweight Charts
- Android：Capacitor
- 数据采集：本地运行 BaoStock 采集脚本（个人使用，见 D-021、D-022）
- 数据存储：Cloudflare R2
- 数据接口：Cloudflare Worker
- Web/Android 热更：版本化 Web 文件 + 文件级 SHA-256 差量更新
- 行情粒度：5 分钟
- 训练规则：默认底仓金额 60,000 元，每次 T 为底仓目标数量的 10%，每天最多一轮
- 最后一根 K 线：只展示，不允许手动操作
- 未完成交易：不自动结算，不计入做 T 收益；后续闭环时才计入
- T0 引擎：Web/Android 共用 `src/engine/t0Engine.ts`

## 文档

- [产品需求与范围](docs/PRD.md)
- [交易规则与收益模型](docs/TRADING_RULES.md)
- [系统架构](docs/ARCHITECTURE.md)
- [数据采集与发布](docs/DATA_PIPELINE.md)
- [Worker API](docs/API.md)
- [数据模型](docs/DATA_MODEL.md)
- [实施路线图](docs/ROADMAP.md)
- [热更模块](docs/HOT_UPDATE.md)
- [CI/CD 与打包](docs/CI_CD.md)
- [R2 限制与成本](docs/R2_LIMITS.md)
- [决策记录](docs/DECISIONS.md)

## 当前状态

阶段 0 基线已经落地：Web 占位训练页、Capacitor Android 工程、基于 R2 静态文件的 Android 差量更新、Web/Android GitHub Actions 和 R2 发布清单均已建立。

当前已补充 Worker API 骨架、T0 状态机和可运行的数据标准化/校验脚本；真实数据采集、R2 数据发布和多交易日会话持久化仍待完成。

采集脚本默认要求每天至少 48 根 5 分钟 K 线才将交易日标记为可训练；本地小 fixture 可用 `--min-bars-per-day 1` 做格式测试。

本地验证命令：

```powershell
npm run typecheck
npm run build
$env:JAVA_HOME = 'D:\java\java22'
npm run android:build
```

Android Debug APK 输出到 `android/app/build/outputs/apk/debug/app-debug.apk`。Web 发布将逐文件上传到 R2 的 `stock_trainer/web/<版本>/`，并更新 `stock_trainer/updates/current.json`；Android 只下载新增或变化的文件。签名 Release 由 GitHub Action 通过 Secret Gate 获取 JKS 和 R2 凭证，APK/AAB 上传到 `stock_trainer/android/<版本>/`。热更只能替换 Web 资源，原生代码和插件变化仍需重新发布 APK/AAB。
