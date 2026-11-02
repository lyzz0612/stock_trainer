# 交易规则与收益模型

## 1. 账户结构

训练开始时，使用用户配置的初始资金建立账户：

```text
initial_equity = 用户配置
base_value = initial_equity * 60%
t_cash_value = initial_equity - base_value
```

底仓数量按训练区间第一根 K 线的参考建仓价计算，并按 100 股向下取整：

```text
base_target_qty = floor(base_value / reference_price / 100) * 100
t_unit_qty = floor(base_target_qty * 10% / 100) * 100
```

如果 `t_unit_qty < 100`，该训练样本不满足首版做 T 条件，应重新抽样或提示用户提高初始资金。

底仓目标数量在整个训练区间内固定，不因股价变化自动再平衡。

## 2. 支持的两种 T 方向

### 2.1 低买高卖

```text
现金 -> 买入 t_unit_qty -> 后续卖出 t_unit_qty
```

买入成交后形成临时 T 仓位。平仓成交后临时 T 仓位归零，差价计入做 T 收益。

### 2.2 高卖低买

```text
底仓 -> 卖出 t_unit_qty -> 后续买回 t_unit_qty
```

卖出成交后，底仓暂时低于目标数量。买回成交后恢复底仓目标数量，差价计入做 T 收益。

## 3. 每日交易限制

- 每日最多一轮完整 T。
- 一轮只能是“买入后卖出”或“卖出后买回”。
- 同一时间只能存在一个未完成的 T 循环。
- 不允许做空。
- 交易数量必须是 100 股整数倍。
- T 单元数量固定为训练开始时计算出的 `t_unit_qty`。

## 4. 成交时机

用户在当前 K 线展示完成后提交操作，订单在下一根 K 线开盘价成交。

```text
visible_bar[i] -> user action -> fill at bar[i + 1].open
```

如果下一根 K 线不存在，则不能提交手动操作。

## 5. 尾盘规则

最后一根 K 线只展示，不允许用户提交新操作，也不允许主动平仓或买回。

收盘时：

- 未卖出的买入 T 仓，按最后一根 K 线收盘价自动卖出。
- 未买回的卖出 T 仓，按最后一根 K 线收盘价自动买回。
- 自动结算记录标记为 `close_settlement`。
- 结算后 `t_position = 0`，底仓恢复 `base_target_qty`。

收盘结算不是用户主动交易，但其盈亏进入账户累计收益，并单独统计。

## 6. 费用与滑点

费用和滑点必须是配置项，不能硬编码。首版可用默认值：

```text
commission_rate = 0
stamp_tax_rate = 0
slippage = 0
```

后续可提供“教学模式”和“接近 A 股模式”两套预设。费用计算必须在交易流水中保留明细。

## 7. 收益定义

低买高卖：

```text
gross_t_pnl = qty * (sell_price - buy_price)
net_t_pnl = gross_t_pnl - commission - stamp_tax - slippage_cost
```

高卖低买：

```text
gross_t_pnl = qty * (sell_price - buyback_price)
net_t_pnl = gross_t_pnl - commission - stamp_tax - slippage_cost
```

账户权益：

```text
equity = cash + (base_qty + t_position) * mark_price
```

训练报告至少展示：

- 主动交易收益。
- 收盘结算收益。
- 当日做 T 总收益。
- 累计做 T 收益。
- 账户总收益。
- 底仓持有不动的基准收益。
- 相对基准的超额收益。

## 8. 数据时点约束

指标只能使用当前已经展示的 K 线及之前的数据。随机训练只能选择完整交易日，并使用连续交易日区间，不能随机拼接未来或不完整数据。
