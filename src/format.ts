const moneyFormatter = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', maximumFractionDigits: 2 })

export function formatMoney(value: number) {
  return moneyFormatter.format(value)
}

export function formatSignedMoney(value: number) {
  return `${value >= 0 ? '+' : '-'}${moneyFormatter.format(Math.abs(value))}`
}

export function formatPercent(value: number) {
  return `${value >= 0 ? '+' : ''}${(value * 100).toFixed(2)}%`
}

// Mock bars encode market time as UTC, which is also what the chart axis shows.
export function formatBarTime(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
}

export function trendClass(value: number) {
  if (value > 0) return 'positive'
  if (value < 0) return 'negative'
  return ''
}
