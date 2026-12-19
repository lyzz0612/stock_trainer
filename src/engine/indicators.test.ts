import assert from 'node:assert/strict'
import test from 'node:test'
import { boll, closesOf, ema, kdj, macd, rsi, sma, type Line } from './indicators.ts'
import type { Bar } from './types.ts'

const bars: Bar[] = Array.from({ length: 60 }, (_, index) => {
  const close = 10 + Math.sin(index / 3.4) * 0.6 + index * 0.02
  return {
    symbol: '600000',
    exchange: 'SH',
    timestamp: new Date(Date.UTC(2025, 0, 2, 1, 35) + index * 300_000).toISOString(),
    tradeDate: '2025-01-02',
    open: close - 0.03,
    high: close + 0.08,
    low: close - 0.09,
    close,
    volume: 1000,
  }
})
const closes = closesOf(bars)

function sliceLine(line: Line, count: number): Line {
  return line.slice(0, count)
}

test('sma averages the trailing window and stays undefined before it', () => {
  assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4])
})

test('ema is seeded with the sma of the first window', () => {
  const values = ema([1, 2, 3, 4, 5], 3)
  assert.equal(values[0], null)
  assert.equal(values[1], null)
  assert.equal(values[2], 2)
  assert.ok((values[3] as number) > 2)
})

test('every indicator ignores bars that are not revealed yet', () => {
  const counts = [5, 12, 26, 40]
  for (const count of counts) {
    const partialBars = bars.slice(0, count)
    const partialCloses = closes.slice(0, count)

    assert.deepEqual(sma(partialCloses, 5), sliceLine(sma(closes, 5), count))
    assert.deepEqual(ema(partialCloses, 12), sliceLine(ema(closes, 12), count))

    const partialMacd = macd(partialCloses)
    const fullMacd = macd(closes)
    assert.deepEqual(partialMacd.dif, sliceLine(fullMacd.dif, count))
    assert.deepEqual(partialMacd.dea, sliceLine(fullMacd.dea, count))
    assert.deepEqual(partialMacd.histogram, sliceLine(fullMacd.histogram, count))

    assert.deepEqual(rsi(partialCloses), sliceLine(rsi(closes), count))

    const partialBoll = boll(partialCloses)
    const fullBoll = boll(closes)
    assert.deepEqual(partialBoll.middle, sliceLine(fullBoll.middle, count))
    assert.deepEqual(partialBoll.upper, sliceLine(fullBoll.upper, count))
    assert.deepEqual(partialBoll.lower, sliceLine(fullBoll.lower, count))

    const partialKdj = kdj(partialBars)
    const fullKdj = kdj(bars)
    assert.deepEqual(partialKdj.k, sliceLine(fullKdj.k, count))
    assert.deepEqual(partialKdj.d, sliceLine(fullKdj.d, count))
    assert.deepEqual(partialKdj.j, sliceLine(fullKdj.j, count))
  }
})

test('rsi stays within 0 and 100', () => {
  for (const value of rsi(closes)) {
    if (value === null) continue
    assert.ok(value >= 0 && value <= 100, `rsi out of range: ${value}`)
  }
})

test('macd histogram follows the doubled dif-dea convention', () => {
  const { dif, dea, histogram } = macd(closes)
  for (let index = 0; index < closes.length; index += 1) {
    const difValue = dif[index]
    const deaValue = dea[index]
    if (difValue === null || deaValue === null) {
      assert.equal(histogram[index], null)
      continue
    }
    assert.ok(Math.abs((histogram[index] as number) - (difValue - deaValue) * 2) < 1e-9)
  }
})

test('kdj keeps j equal to three k minus two d', () => {
  const { k, d, j } = kdj(bars)
  for (let index = 0; index < bars.length; index += 1) {
    const kValue = k[index]
    const dValue = d[index]
    if (kValue === null || dValue === null) continue
    assert.ok(Math.abs((j[index] as number) - (3 * kValue - 2 * dValue)) < 1e-9)
  }
})

test('bollinger bands wrap the moving average', () => {
  const { upper, middle, lower } = boll(closes)
  assert.deepEqual(middle, sma(closes, 20))
  for (let index = 0; index < closes.length; index += 1) {
    const upperValue = upper[index]
    const lowerValue = lower[index]
    if (upperValue === null || lowerValue === null) continue
    assert.ok(upperValue >= (middle[index] as number))
    assert.ok(lowerValue <= (middle[index] as number))
  }
})

test('periods must be positive integers', () => {
  assert.throws(() => sma(closes, 0), /正整数/)
  assert.throws(() => ema(closes, 2.5), /正整数/)
})
