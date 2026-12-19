import type { Time } from 'lightweight-charts'
import type { Bar, TrainingConfig } from './engine/types'

export type Candle = { time: Time; open: number; high: number; low: number; close: number }

export type Instrument = { name: string; code: string; date: string }

export const INSTRUMENTS: Instrument[] = [
  { name: '浦发银行', code: '600000.SH', date: '2025-01-02' },
  { name: '平安银行', code: '000001.SZ', date: '2025-01-02' },
  { name: '招商银行', code: '600036.SH', date: '2025-01-02' },
  { name: '中国平安', code: '601318.SH', date: '2025-01-02' },
  { name: '贵州茅台', code: '600519.SH', date: '2025-01-02' },
  { name: '宁德时代', code: '300750.SZ', date: '2025-01-02' },
]

export const DEFAULT_INSTRUMENT = INSTRUMENTS[0]

const BAR_COUNT = 42

function seedFrom(code: string) {
  let seed = 0
  for (const char of code) seed = (seed * 31 + char.charCodeAt(0)) % 2147483647
  return seed || 1
}

function createRandom(seed: number) {
  let state = seed
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}

/** Unknown codes still get a stable, code-specific walk so the same code always replays the same bars. */
export function resolveInstrument(code: string): Instrument {
  const normalized = code.trim().toUpperCase()
  return INSTRUMENTS.find((item) => item.code.toUpperCase() === normalized || item.code.split('.')[0] === normalized)
    ?? { name: '模拟标的', code: normalized, date: DEFAULT_INSTRUMENT.date }
}

export function randomInstrument(): Instrument {
  return INSTRUMENTS[Math.floor(Math.random() * INSTRUMENTS.length)]
}

export function buildCandles(instrument: Instrument): Candle[] {
  const random = createRandom(seedFrom(instrument.code))
  let price = 8 + random() * 22
  const start = Date.UTC(2025, 0, 2, 9, 35) / 1000
  return Array.from({ length: BAR_COUNT }, (_, index) => {
    const open = price
    const drift = (random() - 0.5) * price * 0.012 + Math.sin(index / 4.2) * 0.02
    const close = Math.max(1, open + drift)
    const high = Math.max(open, close) + random() * price * 0.004
    const low = Math.min(open, close) - random() * price * 0.004
    price = close
    return { time: (start + index * 300) as Time, open, high, low, close }
  })
}

export function buildBars(instrument: Instrument): Bar[] {
  return buildCandles(instrument).map((candle) => {
    const date = new Date(Number(candle.time) * 1000)
    const [symbol, exchange] = instrument.code.split('.')
    return {
      symbol,
      exchange: exchange ?? 'SH',
      timestamp: date.toISOString(),
      tradeDate: date.toISOString().slice(0, 10),
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: 100000,
    }
  })
}

export const DEFAULT_CONFIG: TrainingConfig = {
  initialEquity: 100000,
  baseAmount: 60000,
  tRatioOfBase: 0.1,
  lotSize: 100,
  maxCyclesPerDay: 1,
  commissionRate: 0,
  stampTaxRate: 0,
  slippage: 0,
}
