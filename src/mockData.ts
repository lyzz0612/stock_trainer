import type { Time } from 'lightweight-charts'
import type { Bar, TrainingConfig } from './engine/types'

export type Candle = { time: Time; open: number; high: number; low: number; close: number }

export const INSTRUMENT = { name: '浦发银行', code: '600000.SH', date: '2025-01-02' }

export const MOCK_CANDLES: Candle[] = Array.from({ length: 42 }, (_, index) => {
  const base = 10.08 + Math.sin(index / 4.2) * 0.22 + index * 0.012
  const open = base + Math.sin(index * 1.7) * 0.045
  const close = base + Math.cos(index * 1.25) * 0.065
  const high = Math.max(open, close) + 0.075 + (index % 3) * 0.012
  const low = Math.min(open, close) - 0.068 - (index % 4) * 0.01
  return { time: (Date.UTC(2025, 0, 2, 9, 35) / 1000 + index * 300) as Time, open, high, low, close }
})

export const ENGINE_BARS: Bar[] = MOCK_CANDLES.map((candle) => {
  const date = new Date(Number(candle.time) * 1000)
  return {
    symbol: '600000',
    exchange: 'SH',
    timestamp: date.toISOString(),
    tradeDate: date.toISOString().slice(0, 10),
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    volume: 100000,
  }
})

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
