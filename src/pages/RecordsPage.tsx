import { ReceiptText } from 'lucide-react'
import type { TradeEvent } from '../engine/types'
import { formatBarTime, formatSignedMoney, trendClass } from '../format'

function eventTitle(event: TradeEvent) {
  if (event.source === 'close_settlement') return event.side === 'buy' ? '收盘买回' : '收盘卖出'
  if (event.role === 't_open') return event.side === 'buy' ? '低买开 T' : '高卖开 T'
  return event.side === 'buy' ? '买回平 T' : '高卖平 T'
}

export function RecordsPage({ events }: { events: TradeEvent[] }) {
  if (events.length === 0) {
    return <div className="page empty-page">
      <ReceiptText size={40} strokeWidth={1.4} />
      <strong>还没有成交记录</strong>
      <span>在训练页提交低买或高卖，成交后会显示在这里</span>
    </div>
  }

  const closed = events.filter((event) => event.pnl !== undefined)
  const wins = closed.filter((event) => (event.pnl ?? 0) > 0).length
  const total = closed.reduce((sum, event) => sum + (event.pnl ?? 0), 0)

  return <div className="page">
    <section className="summary-strip">
      <div><span>成交笔数</span><strong>{events.length}</strong></div>
      <div><span>完成 T</span><strong>{closed.length}</strong></div>
      <div><span>胜率</span><strong>{closed.length ? `${Math.round((wins / closed.length) * 100)}%` : '--'}</strong></div>
      <div><span>T 收益</span><strong className={trendClass(total)}>{formatSignedMoney(total)}</strong></div>
    </section>

    <ul className="list-card">
      {[...events].reverse().map((event) => <li key={event.id} className="record-item">
        <span className={`side-tag ${event.side}`}>{event.side === 'buy' ? '买' : '卖'}</span>
        <div className="record-main">
          <strong>{eventTitle(event)}</strong>
          <span>{event.tradeDate} {formatBarTime(event.fillBarTimestamp)} · {event.quantity} 股 @ {event.price.toFixed(2)}</span>
        </div>
        {event.pnl !== undefined
          ? <strong className={`record-pnl ${trendClass(event.pnl)}`}>{formatSignedMoney(event.pnl)}</strong>
          : <span className="record-open">持仓中</span>}
      </li>)}
    </ul>
  </div>
}
