import { ArrowDownRight, ArrowUpRight, ChevronsRight, LockKeyhole, Pause, Play, RotateCcw, Zap } from 'lucide-react'
import type { EngineSnapshot } from '../engine/types'
import type { Candle, Instrument } from '../mockData'
import { ChartPanel } from '../components/ChartPanel'
import { formatBarTime, formatSignedMoney, trendClass } from '../format'

type Props = {
  snapshot: EngineSnapshot
  candles: Candle[]
  instrument: Instrument
  totalBars: number
  dayOpen: number
  tUnit: number
  sessionStarted: boolean
  notice: string
  playing: boolean
  finished: boolean
  intervalSeconds: number
  onAct: (type: 'buy' | 'sell') => void
  onNext: () => void
  onTogglePlay: () => void
  onReset: () => void
  onEnd: () => void
}

export function TrainPage({
  snapshot, candles, instrument, totalBars, dayOpen, tUnit, sessionStarted, notice,
  playing, finished, intervalSeconds, onAct, onNext, onTogglePlay, onReset, onEnd,
}: Props) {
  const { account, bar } = snapshot
  const visibleCount = snapshot.barIndex + 1
  const progress = Math.round((visibleCount / totalBars) * 100)
  const lastPrice = bar.close
  const dayChange = lastPrice - dayOpen
  const dayChangePercent = dayOpen > 0 ? (dayChange / dayOpen) * 100 : 0
  const completedCycles = snapshot.events.filter((event) => event.role === 't_close').length
  const tState = account.tDirection === 'long_then_sell' ? '已低买，待高卖' : account.tDirection === 'sell_then_buyback' ? '已高卖，待买回' : snapshot.dayCycles > 0 ? '今日 T 已完成' : '空闲'
  const buyLabel = account.tDirection === 'sell_then_buyback' ? '买回' : '低买'
  const sellLabel = account.tDirection === 'long_then_sell' ? '卖出' : '高卖'
  const buyDisabled = !sessionStarted || snapshot.actionLocked || account.tDirection === 'long_then_sell'
  const sellDisabled = !sessionStarted || snapshot.actionLocked || account.tDirection === 'sell_then_buyback'

  return <div className="page train-page">
    <section className="quote-card">
      <div className="quote-head">
        <div>
          <div className="quote-name">{instrument.name}<span>{instrument.code}</span></div>
          <div className="quote-meta">{bar.tradeDate} · 5 分钟 · {formatBarTime(bar.timestamp)}</div>
        </div>
        <div className="quote-price">
          <strong className={trendClass(dayChange)}>{lastPrice.toFixed(2)}</strong>
          <em className={trendClass(dayChange)}>{dayChangePercent >= 0 ? '+' : ''}{dayChangePercent.toFixed(2)}%</em>
          <span>第 {visibleCount}/{totalBars} 根</span>
        </div>
      </div>
      <div className="progress-track"><div style={{ width: `${progress}%` }} /></div>
    </section>

    <section className="chart-card">
      <ChartPanel candles={candles} visibleCount={visibleCount} baseline={dayOpen} />
    </section>

    <section className="metric-row">
      <div className="metric"><span>做 T 收益</span><strong className={trendClass(account.realizedTProfit)}>{formatSignedMoney(account.realizedTProfit)}</strong></div>
      <div className="metric"><span>完成 T</span><strong>{completedCycles} 轮</strong></div>
      <div className="metric"><span>未完成 T</span><strong>{account.tPositionQty ? `${account.tPositionQty} 股` : '无'}</strong></div>
    </section>

    <section className="status-row">
      <span className="t-state"><i className={account.tDirection ? 'busy' : ''} />{tState}</span>
      <span>单次 {tUnit} 股 · 每 {intervalSeconds} 秒</span>
    </section>

    <div className="notice-bar">
      {snapshot.actionLocked && sessionStarted ? <LockKeyhole size={14} /> : <Zap size={14} />}
      <span>{finished ? `训练结束，做 T 收益 ${formatSignedMoney(account.realizedTProfit)}${account.tPositionQty ? '，未完成 T 未计入' : ''}` : notice}</span>
    </div>

    <div className="action-dock">
      <button className="trade-btn buy" disabled={buyDisabled} onClick={() => onAct('buy')}><ArrowDownRight size={18} />{buyLabel}</button>
      <button className="trade-btn sell" disabled={sellDisabled} onClick={() => onAct('sell')}><ArrowUpRight size={18} />{sellLabel}</button>
      {finished
        ? <button className="next-btn wide" onClick={onReset}><RotateCcw size={18} />再来一局</button>
        : <>
          <button className="play-btn" onClick={onTogglePlay} aria-label={playing ? '暂停自动播放' : '自动播放'}>
            {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </button>
          <button className="next-btn" onClick={onNext}><ChevronsRight size={18} />下一根</button>
        </>}
    </div>

    <button className="end-session" onClick={onEnd}>结束本次训练</button>
  </div>
}
