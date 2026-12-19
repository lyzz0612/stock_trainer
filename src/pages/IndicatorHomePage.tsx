import { ChevronRight, LineChart } from 'lucide-react'
import { INDICATOR_DOCS } from '../engine/indicatorCatalog'
import type { IndicatorId } from '../engine/indicators'

type Props = {
  onOpen: (id: IndicatorId) => void
}

export function IndicatorHomePage({ onOpen }: Props) {
  return <div className="page indicator-home">
    <section className="training-intro">
      <span>指标训练</span>
      <h2>先选一个指标</h2>
      <p>每个指标都能单独练习：先看懂，再认得出，最后用得上。</p>
    </section>

    <ul className="indicator-list">
      {INDICATOR_DOCS.map((doc) => <li key={doc.id}>
        <button className="indicator-card" onClick={() => onOpen(doc.id)} aria-label={`选择 ${doc.name}`}>
          <span className="indicator-icon"><LineChart size={19} strokeWidth={1.7} /></span>
          <span className="indicator-main">
            <span className="indicator-title"><strong>{doc.name}</strong><i>{doc.category}</i></span>
            <span className="indicator-desc">{doc.oneLiner}</span>
          </span>
          <ChevronRight size={17} className="indicator-arrow" />
        </button>
      </li>)}
    </ul>
  </div>
}
