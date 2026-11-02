import { ChevronRight, CircleHelp, CloudDownload, Database, Settings2, ShieldAlert } from 'lucide-react'
import type { TrainingConfig } from '../engine/types'
import { formatMoney } from '../format'

type Props = {
  config: TrainingConfig
  updateReady: boolean
  updateBusy: boolean
  onHotUpdate: () => void
}

export function ProfilePage({ config, updateReady, updateBusy, onHotUpdate }: Props) {
  const params: [string, string][] = [
    ['初始资金', formatMoney(config.initialEquity)],
    ['底仓比例', `${config.baseRatio * 100}%`],
    ['单次 T 比例', `底仓的 ${config.tRatioOfBase * 100}%`],
    ['每日 T 次数', `${config.maxCyclesPerDay} 轮`],
    ['成交规则', '下一根开盘价'],
  ]

  return <div className="page">
    <section className="profile-card">
      <span className="avatar">训</span>
      <div><strong>训练者</strong><span>本地训练 · 数据不上传</span></div>
    </section>

    <h3 className="section-title"><Settings2 size={13} />训练参数</h3>
    <ul className="list-card">
      {params.map(([label, value]) => <li key={label} className="kv-row"><span>{label}</span><strong>{value}</strong></li>)}
    </ul>

    <h3 className="section-title"><Database size={13} />数据与版本</h3>
    <ul className="list-card">
      <li className="kv-row"><span>行情数据</span><strong>模拟数据 · 5m</strong></li>
      <li className="kv-row"><span>Web 版本</span><strong>0.1.0</strong></li>
      <li>
        <button className="kv-row link-row" onClick={onHotUpdate} disabled={updateBusy}>
          <span><CloudDownload size={16} />{updateReady ? '应用热更' : '检查更新'}</span>
          <strong className={updateReady ? 'accent' : ''}>{updateBusy ? '检查中…' : updateReady ? '已就绪' : ''}<ChevronRight size={16} /></strong>
        </button>
      </li>
    </ul>

    <h3 className="section-title"><CircleHelp size={13} />训练规则</h3>
    <ul className="list-card rules">
      <li>每个交易日最多完成一轮 T：先低买后高卖，或先高卖后买回。</li>
      <li>提交的操作在下一根 K 线开盘价成交。</li>
      <li>当天最后一根 K 线只展示，不允许操作；未完成的 T 按收盘价结算。</li>
    </ul>

    <p className="disclaimer"><ShieldAlert size={13} />历史回放模拟训练，不构成投资建议</p>
  </div>
}
