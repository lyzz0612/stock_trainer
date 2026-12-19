import type { Bar } from './types.ts'

/** A series aligned to the bar array; `null` means the value is not yet defined at that index. */
export type Line = (number | null)[]

export type MacdResult = { dif: Line; dea: Line; histogram: Line }
export type BollResult = { upper: Line; middle: Line; lower: Line }
export type KdjResult = { k: Line; d: Line; j: Line }

export type IndicatorId = 'ma' | 'macd' | 'rsi' | 'kdj' | 'boll'

function assertPeriod(period: number) {
  if (!Number.isInteger(period) || period <= 0) throw new Error(`指标周期必须是正整数：${period}`)
}

function emptyLine(length: number): Line {
  return new Array<number | null>(length).fill(null)
}

export function sma(values: number[], period: number): Line {
  assertPeriod(period)
  const result = emptyLine(values.length)
  let sum = 0
  for (let index = 0; index < values.length; index += 1) {
    sum += values[index]
    if (index >= period) sum -= values[index - period]
    if (index >= period - 1) result[index] = sum / period
  }
  return result
}

export function ema(values: number[], period: number): Line {
  assertPeriod(period)
  const result = emptyLine(values.length)
  if (values.length < period) return result
  const weight = 2 / (period + 1)
  let previous = 0
  for (let index = 0; index < period; index += 1) previous += values[index]
  previous /= period
  result[period - 1] = previous
  for (let index = period; index < values.length; index += 1) {
    previous = values[index] * weight + previous * (1 - weight)
    result[index] = previous
  }
  return result
}

/** Re-runs an EMA over the defined part of a line, keeping the original alignment. */
function emaOfLine(line: Line, period: number): Line {
  const positions: number[] = []
  const values: number[] = []
  line.forEach((value, index) => {
    if (value !== null) {
      positions.push(index)
      values.push(value)
    }
  })
  const smoothed = ema(values, period)
  const result = emptyLine(line.length)
  positions.forEach((position, index) => {
    result[position] = smoothed[index]
  })
  return result
}

/** DIF = EMA(fast) - EMA(slow), DEA = EMA(DIF, signal). The histogram follows the A-share convention of (DIF - DEA) * 2. */
export function macd(closes: number[], fast = 12, slow = 26, signal = 9): MacdResult {
  assertPeriod(fast)
  assertPeriod(slow)
  assertPeriod(signal)
  const fastLine = ema(closes, fast)
  const slowLine = ema(closes, slow)
  const dif = emptyLine(closes.length)
  for (let index = 0; index < closes.length; index += 1) {
    const fastValue = fastLine[index]
    const slowValue = slowLine[index]
    if (fastValue !== null && slowValue !== null) dif[index] = fastValue - slowValue
  }
  const dea = emaOfLine(dif, signal)
  const histogram = emptyLine(closes.length)
  for (let index = 0; index < closes.length; index += 1) {
    const difValue = dif[index]
    const deaValue = dea[index]
    if (difValue !== null && deaValue !== null) histogram[index] = (difValue - deaValue) * 2
  }
  return { dif, dea, histogram }
}

/** Wilder's RSI. A completely flat window reports 50 instead of dividing by zero. */
export function rsi(closes: number[], period = 14): Line {
  assertPeriod(period)
  const result = emptyLine(closes.length)
  if (closes.length <= period) return result

  let gain = 0
  let loss = 0
  for (let index = 1; index <= period; index += 1) {
    const change = closes[index] - closes[index - 1]
    if (change > 0) gain += change
    else loss -= change
  }
  gain /= period
  loss /= period

  const settle = (averageGain: number, averageLoss: number) => {
    if (averageGain === 0 && averageLoss === 0) return 50
    if (averageLoss === 0) return 100
    return 100 - 100 / (1 + averageGain / averageLoss)
  }

  result[period] = settle(gain, loss)
  for (let index = period + 1; index < closes.length; index += 1) {
    const change = closes[index] - closes[index - 1]
    gain = (gain * (period - 1) + (change > 0 ? change : 0)) / period
    loss = (loss * (period - 1) + (change < 0 ? -change : 0)) / period
    result[index] = settle(gain, loss)
  }
  return result
}

/** RSV is normalised over the last `period` bars; K and D are smoothed from 50. */
export function kdj(bars: Bar[], period = 9, kSmooth = 3, dSmooth = 3): KdjResult {
  assertPeriod(period)
  assertPeriod(kSmooth)
  assertPeriod(dSmooth)
  const k = emptyLine(bars.length)
  const d = emptyLine(bars.length)
  const j = emptyLine(bars.length)
  let previousK = 50
  let previousD = 50

  for (let index = 0; index < bars.length; index += 1) {
    if (index < period - 1) continue
    let highest = -Infinity
    let lowest = Infinity
    for (let window = index - period + 1; window <= index; window += 1) {
      if (bars[window].high > highest) highest = bars[window].high
      if (bars[window].low < lowest) lowest = bars[window].low
    }
    const range = highest - lowest
    const rsv = range === 0 ? 50 : ((bars[index].close - lowest) / range) * 100
    previousK = ((kSmooth - 1) * previousK + rsv) / kSmooth
    previousD = ((dSmooth - 1) * previousD + previousK) / dSmooth
    k[index] = previousK
    d[index] = previousD
    j[index] = 3 * previousK - 2 * previousD
  }
  return { k, d, j }
}

/** Bollinger bands using the population standard deviation of the window. */
export function boll(closes: number[], period = 20, multiplier = 2): BollResult {
  assertPeriod(period)
  const middle = sma(closes, period)
  const upper = emptyLine(closes.length)
  const lower = emptyLine(closes.length)
  for (let index = period - 1; index < closes.length; index += 1) {
    const mean = middle[index]
    if (mean === null) continue
    let variance = 0
    for (let window = index - period + 1; window <= index; window += 1) {
      variance += (closes[window] - mean) ** 2
    }
    const deviation = Math.sqrt(variance / period)
    upper[index] = mean + multiplier * deviation
    lower[index] = mean - multiplier * deviation
  }
  return { upper, middle, lower }
}

export function closesOf(bars: Bar[]): number[] {
  return bars.map((bar) => bar.close)
}
