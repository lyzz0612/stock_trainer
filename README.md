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
- Web/Android 热更：版本化 Web 资源包 + manifest 校验
- 行情粒度：5 分钟
- 训练规则：底仓 60%，每次 T 为底仓目标数量的 10%，每天最多一轮
- 最后一根 K 线：只展示，不允许手动操作
- 未完成交易：按收盘价结算，不带到下一交易日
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

阶段 0 基线已经落地：Web 占位训练页、Capacitor Android 工程、Live Update 自托管 ZIP 接入、Web/Android GitHub Actions 和 R2 发布清单均已建立。

当前已补充 Worker API 骨架、T0 状态机和可运行的数据标准化/校验脚本；真实数据采集、R2 数据发布和多交易日会话持久化仍待完成。

采集脚本默认要求每天至少 48 根 5 分钟 K 线才将交易日标记为可训练；本地小 fixture 可用 `--min-bars-per-day 1` 做格式测试。

本地验证命令：

```powershell
npm run typecheck
npm run build
npm run hot-update:manifest
$env:JAVA_HOME = 'D:\java\java22'
npm run android:build
```

Android Debug APK 输出到 `android/app/build/outputs/apk/debug/app-debug.apk`。生产热更发布前，需要在 GitHub Environment 配置 `HOT_UPDATE_BASE_URL`、R2 凭证和可选的 `VITE_HOT_UPDATE_PUBLIC_KEY`；热更只能替换 Web 资源，原生代码和插件变化仍需重新发布 APK/AAB。
