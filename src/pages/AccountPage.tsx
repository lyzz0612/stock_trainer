import { useState } from 'react'

type Props = {
  baseAmount: number
  sessionStarted: boolean
  onSave: (amount: number) => void
}

export function AccountPage({ baseAmount, sessionStarted, onSave }: Props) {
  const [draft, setDraft] = useState(String(baseAmount))
  const [error, setError] = useState('')

  const save = () => {
    const amount = Number(draft)
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('请输入有效的底仓金额')
      return
    }
    try {
      onSave(amount)
      setDraft(String(amount))
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '底仓金额设置失败')
    }
  }

  return <div className="page base-settings-page">
    <section className="base-settings-card">
      <label htmlFor="base-amount">每次训练底仓金额</label>
      <div className="base-amount-input">
        <span>¥</span>
        <input
          id="base-amount"
          type="number"
          inputMode="decimal"
          min="0"
          step="1000"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            setError('')
          }}
        />
        <span>元</span>
      </div>
      <p>{sessionStarted ? '当前训练不受影响，下一局使用新金额。' : '进入或重置 T0 训练时使用此金额。'}</p>
      {error && <p className="settings-error" role="alert">{error}</p>}
      <button className="settings-save" onClick={save} disabled={Number(draft) === baseAmount}>保存设置</button>
    </section>
  </div>
}
