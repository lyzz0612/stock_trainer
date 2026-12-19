import { ChartCandlestick, ReceiptText, Settings2, UserRound, type LucideIcon } from 'lucide-react'

export type TabKey = 'train' | 'records' | 'account' | 'profile'

const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: 'train', label: '训练', icon: ChartCandlestick },
  { key: 'records', label: '记录', icon: ReceiptText },
  { key: 'account', label: '设置', icon: Settings2 },
  { key: 'profile', label: '我的', icon: UserRound },
]

export function TabBar({ active, onChange, badges }: { active: TabKey; onChange: (tab: TabKey) => void; badges?: Partial<Record<TabKey, number>> }) {
  return <nav className="tab-bar" role="tablist">
    {TABS.map(({ key, label, icon: Icon }) => {
      const selected = key === active
      const badge = badges?.[key]
      return <button key={key} role="tab" aria-selected={selected} className={`tab-item ${selected ? 'active' : ''}`} onClick={() => onChange(key)}>
        <span className="tab-icon">
          <Icon size={22} strokeWidth={selected ? 2.4 : 1.8} />
          {badge ? <span className="tab-badge">{badge > 99 ? '99+' : badge}</span> : null}
        </span>
        <span className="tab-label">{label}</span>
      </button>
    })}
  </nav>
}
