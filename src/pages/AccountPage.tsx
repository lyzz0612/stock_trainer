import type { AccountState } from '../engine/types'
import { formatMoney, formatPercent, formatSignedMoney, trendClass } from '../format'

type Props = {
  account: AccountState
  initialEquity: number
  markPrice: number
}

export function AccountPage({ account, initialEquity, markPrice }: Props) {
  const pnl = account.equity - initialEquity
  const benchmarkPnl = account.benchmarkEquity - initialEquity
  const baseValue = account.baseQty * markPrice
  const tValue = account.tDirection === 'long_then_sell' ? account.tPositionQty * markPrice : 0
  const stockRatio = account.equity > 0 ? (baseValue + tValue) / account.equity : 0

  const rows: [string, string, string?][] = [
    ['可用现金', formatMoney(account.cash)],
    ['底仓数量', `${account.baseQty.toLocaleString()} 股`],
    ['底仓目标', `${account.baseTargetQty.toLocaleString()} 股`],
    ['底仓市值', formatMoney(baseValue)],
    ['临时 T 仓', account.tPositionQty ? `${account.tPositionQty} 股 @ ${account.tEntryPrice?.toFixed(2)}` : '无'],
  ]
  const profitRows: [string, number][] = [
    ['主动 T 收益', account.realizedTProfit - account.closeSettlementProfit],
    ['收盘结算收益', account.closeSettlementProfit],
    ['累计费用', -account.fees],
  ]

  return <div className="page">
    <section className="equity-card">
      <span>账户权益</span>
      <strong>{formatMoney(account.equity)}</strong>
      <div className="equity-sub">
        <span className={trendClass(pnl)}>{formatSignedMoney(pnl)} · {formatPercent(pnl / initialEquity)}</span>
        <span>初始 {formatMoney(initialEquity)}</span>
      </div>
      <div className="allocation-bar"><span style={{ width: `${stockRatio * 100}%` }} /></div>
      <div className="allocation-legend"><span><i className="dot-stock" />持股 {(stockRatio * 100).toFixed(0)}%</span><span><i className="dot-cash" />现金 {((1 - stockRatio) * 100).toFixed(0)}%</span></div>
    </section>

    <h3 className="section-title">与底仓持有对比</h3>
    <section className="list-card compare-card">
      <div className="compare-col"><span>我的收益</span><strong className={trendClass(pnl)}>{formatSignedMoney(pnl)}</strong></div>
      <div className="compare-col"><span>底仓基准</span><strong className={trendClass(benchmarkPnl)}>{formatSignedMoney(benchmarkPnl)}</strong></div>
      <div className="compare-col"><span>超额</span><strong className={trendClass(pnl - benchmarkPnl)}>{formatSignedMoney(pnl - benchmarkPnl)}</strong></div>
    </section>

    <h3 className="section-title">持仓</h3>
    <ul className="list-card">
      {rows.map(([label, value]) => <li key={label} className="kv-row"><span>{label}</span><strong>{value}</strong></li>)}
    </ul>

    <h3 className="section-title">收益构成</h3>
    <ul className="list-card">
      {profitRows.map(([label, value]) => <li key={label} className="kv-row"><span>{label}</span><strong className={trendClass(value)}>{formatSignedMoney(value)}</strong></li>)}
    </ul>
  </div>
}
