import assert from 'node:assert/strict'
import test from 'node:test'
import { T0Engine } from './t0Engine.ts'
import type { Bar, TrainingConfig } from './types.ts'

const config: TrainingConfig = {
  initialEquity: 100000,
  baseAmount: 60000,
  tRatioOfBase: 0.1,
  lotSize: 100,
  maxCyclesPerDay: 1,
  commissionRate: 0,
  stampTaxRate: 0,
  slippage: 0,
}

const bars: Bar[] = [
  { symbol: '600000', exchange: 'SH', timestamp: '2025-01-02T09:35:00+08:00', tradeDate: '2025-01-02', open: 10, high: 10.2, low: 9.9, close: 10, volume: 1, },
  { symbol: '600000', exchange: 'SH', timestamp: '2025-01-02T09:40:00+08:00', tradeDate: '2025-01-02', open: 9.8, high: 10, low: 9.7, close: 9.8, volume: 1, },
  { symbol: '600000', exchange: 'SH', timestamp: '2025-01-02T09:45:00+08:00', tradeDate: '2025-01-02', open: 10.1, high: 10.2, low: 10, close: 10.1, volume: 1, },
]

const multiDayBars: Bar[] = [
  ...bars,
  { symbol: '600000', exchange: 'SH', timestamp: '2025-01-03T09:35:00+08:00', tradeDate: '2025-01-03', open: 10.2, high: 10.3, low: 10.1, close: 10.2, volume: 1 },
  { symbol: '600000', exchange: 'SH', timestamp: '2025-01-03T09:40:00+08:00', tradeDate: '2025-01-03', open: 10.0, high: 10.1, low: 9.9, close: 10.0, volume: 1 },
  { symbol: '600000', exchange: 'SH', timestamp: '2025-01-03T09:45:00+08:00', tradeDate: '2025-01-03', open: 9.8, high: 9.9, low: 9.7, close: 9.8, volume: 1 },
]

test('supports low buy then high sell with next-bar fills', () => {
  const engine = new T0Engine(bars, config)
  assert.equal(engine.baseTargetQty, 6000)
  assert.equal(engine.tUnitQty, 600)
  engine.act('buy')
  engine.next()
  assert.equal(engine.snapshot.events[0].price, 9.8)
  engine.act('sell')
  engine.next()
  assert.equal(engine.snapshot.events[1].price, 10.1)
  assert.equal(engine.snapshot.account.realizedTProfit, 180)
  assert.equal(engine.snapshot.account.tPositionQty, 0)
})

test('leaves an unfinished T open and excludes it from profit', () => {
  const engine = new T0Engine(bars, config)
  engine.act('sell')
  engine.next()
  assert.equal(engine.snapshot.events[0].price, 9.8)
  engine.next()
  assert.equal(engine.snapshot.events.length, 1)
  assert.equal(engine.snapshot.account.tPositionQty, 600)
  assert.equal(engine.snapshot.account.realizedTProfit, 0)
  assert.match(engine.snapshot.notice, /不计入做 T 收益/)
})

test('locks actions on the final bar', () => {
  const engine = new T0Engine(bars, config)
  engine.next()
  engine.next()
  assert.equal(engine.snapshot.actionLocked, true)
  assert.throws(() => engine.act('buy'), /最后一根/)
})

test('rejects an action in the wrong direction before advancing', () => {
  const engine = new T0Engine(bars, config)
  engine.act('buy')
  engine.next()
  assert.throws(() => engine.act('buy'), /只能高卖/)
})

test('resets the daily cycle without settling an unfinished T', () => {
  const engine = new T0Engine(multiDayBars, config)
  engine.act('buy')
  engine.next()
  engine.next()
  assert.equal(engine.snapshot.bar.tradeDate, '2025-01-02')
  assert.equal(engine.snapshot.account.tPositionQty, 600)
  assert.equal(engine.snapshot.account.realizedTProfit, 0)
  assert.equal(engine.snapshot.actionLocked, true)

  engine.next()
  assert.equal(engine.snapshot.bar.tradeDate, '2025-01-03')
  engine.act('sell')
  engine.next()
  engine.next()
  assert.equal(engine.snapshot.account.tPositionQty, 0)
  assert.equal(engine.snapshot.account.realizedTProfit, 120)
})

test('uses the configured base amount for each training session', () => {
  const engine = new T0Engine(bars, { ...config, baseAmount: 50000 })
  assert.equal(engine.baseTargetQty, 5000)
  assert.equal(engine.tUnitQty, 500)
  assert.throws(() => new T0Engine(bars, { ...config, baseAmount: 100000 }), /底仓金额过高/)
})

test('checks cash against the next-bar fill price', () => {
  const expensiveNextOpen = [...bars]
  expensiveNextOpen[1] = { ...expensiveNextOpen[1], open: 200 }
  const engine = new T0Engine(expensiveNextOpen, { ...config, initialEquity: 100000 })
  assert.throws(() => engine.act('buy'), /现金不足/)
})
