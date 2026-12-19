import { useState } from 'react'
import { Play, Shuffle } from 'lucide-react'
import { randomInstrument } from '../mockData'

export type T0Setup = {
  code: string
  baseAmount: number
  intervalSeconds: number
}

type Props = {
  code: string
  baseAmount: number
  intervalSeconds: number
  onStart: (setup: T0Setup) => void
}

const INTERVAL_OPTIONS = [1, 2, 3, 5]

export function T0SetupPage({ code, baseAmount, intervalSeconds, onStart }: Props) {
  const [codeDraft, setCodeDraft] = useState(code)
  const [amountDraft, setAmountDraft] = useState(String(baseAmount))
  const [intervalDraft, setIntervalDraft] = useState(intervalSeconds)
  const [error, setError] = useState('')

  const roll = () => {
    setCodeDraft(randomInstrument().code)
    setError('')
  }

  const start = () => {
    const normalized = codeDraft.trim().toUpperCase()
    const amount = Number(amountDraft)
    if (!normalized) {
      setError('请输入股票代码，或点击随机')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('请输入有效的入场资金')
      return
    }
    try {
      onStart({ code: normalized, baseAmount: amount, intervalSeconds: intervalDraft })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法开始训练')
    }
  }

  return <div className="page setup-page">
    <section className="setup-head">
      <span>开始前设置</span>
      <h2>先选标的，再定节奏</h2>
      <p>同一代码会回放同一段行情，换代码就换一段。</p>
    </section>

    <section className="setup-card">
      <label htmlFor="setup-code">股票代码</label>
      <div className="setup-code-row">
        <input
          id="setup-code"
          value={codeDraft}
          placeholder="600000.SH"
          autoCapitalize="characters"
          autoComplete="off"
          onChange={(event) => { setCodeDraft(event.target.value); setError('') }}
        />
        <button type="button" className="setup-random" onClick={roll}><Shuffle size={15} />随机</button>
      </div>

      <label htmlFor="setup-amount">入场资金</label>
      <div className="base-amount-input">
        <span>¥</span>
        <input
          id="setup-amount"
          type="number"
          inputMode="decimal"
          min="0"
          step="1000"
          value={amountDraft}
          onChange={(event) => { setAmountDraft(event.target.value); setError('') }}
        />
        <span>元</span>
      </div>

      <label>自动播放间隔</label>
      <div className="chip-group">
        {INTERVAL_OPTIONS.map((value) => <button
          key={value}
          type="button"
          className={value === intervalDraft ? 'chip active' : 'chip'}
          onClick={() => setIntervalDraft(value)}
        >{value} 秒</button>)}
      </div>
    </section>

    {error && <p className="settings-error" role="alert">{error}</p>}

    <button className="setup-start" onClick={start}><Play size={17} fill="currentColor" />开始训练</button>
  </div>
}
