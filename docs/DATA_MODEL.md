# 数据模型

## 1. 行情数据

```ts
type Bar = {
  symbol: string;
  exchange: string;
  timestamp: string;
  tradeDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  amount?: number;
};
```

## 2. 训练配置

```ts
type TrainingConfig = {
  initialEquity: number;
  baseRatio: 0.6;
  tRatioOfBase: 0.1;
  lotSize: 100;
  interval: '5m';
  trainingDays: number;
  maxCyclesPerDay: 1;
  fillMode: 'next_bar_open';
  lastBarActionAllowed: false;
  closeSettlement: true;
  commissionRate: number;
  stampTaxRate: number;
  slippage: number;
};
```

## 3. 账户状态

```ts
type AccountState = {
  cash: number;
  baseTargetQty: number;
  baseQty: number;
  tPositionQty: number;
  tEntryPrice?: number;
  tDirection?: 'long_then_sell' | 'sell_then_buyback';
  equity: number;
  realizedTProfit: number;
  closeSettlementProfit: number;
  fees: number;
  benchmarkEquity: number;
};
```

## 4. 订单事件

```ts
type TradeEvent = {
  id: string;
  sessionId: string;
  symbol: string;
  tradeDate: string;
  visibleBarTimestamp: string;
  fillBarTimestamp?: string;
  side: 'buy' | 'sell';
  quantity: number;
  price: number;
  source: 'user' | 'close_settlement';
  role: 't_open' | 't_close' | 'base_rebalance';
  fee: number;
  pnl?: number;
};
```

## 5. 训练会话

```ts
type TrainingSession = {
  id: string;
  seed: string;
  dataRelease: string;
  symbol: string;
  fromDate: string;
  toDate: string;
  config: TrainingConfig;
  currentDate: string;
  currentBarIndex: number;
  account: AccountState;
  events: TradeEvent[];
  status: 'ready' | 'running' | 'day_complete' | 'complete' | 'abandoned';
};
```

## 6. 可复现性

训练会话必须保存：

- 数据发布版本。
- 随机种子。
- 训练配置。
- 股票和日期范围。
- 用户操作事件。

这样可以复盘同一局训练，且 Web 和 Android 的结果可以对比。
