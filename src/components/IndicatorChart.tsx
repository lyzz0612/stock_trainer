import { useEffect, useRef } from 'react'
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts'
import { boll, kdj, macd, rsi, sma, type Line } from '../engine/indicators'
import type { Bar } from '../engine/types'
import type { Candle } from '../mockData'

export type ChartOverlay = 'ma' | 'boll' | 'none'
export type ChartSubPane = 'macd' | 'rsi' | 'kdj' | 'none'

type AnySeries = ISeriesApi<'Line'> | ISeriesApi<'Histogram'> | ISeriesApi<'Candlestick'>

type Props = {
  bars: Bar[]
  candles: Candle[]
  visibleCount: number
  overlay?: ChartOverlay
  sub?: ChartSubPane
}

const UP = '#67c58b'
const DOWN = '#ef765e'
const ACCENT = '#df9a4b'
const BLUE = '#7fa6d8'
const VIOLET = '#b58cd6'

const MA_PERIODS = [5, 10, 20]
const MA_COLORS: Record<number, string> = { 5: ACCENT, 10: BLUE, 20: VIOLET }

const LEGENDS: Record<string, string[]> = {
  ma: ['MA5', 'MA10', 'MA20'],
  boll: ['BOLL 上轨', '中轨', '下轨'],
  macd: ['DIF', 'DEA', 'MACD 柱'],
  rsi: ['RSI14', '30', '70'],
  kdj: ['K', 'D', 'J'],
}

function toLine(line: Line, candles: Candle[], visibleCount: number) {
  const data: { time: Candle['time']; value: number }[] = []
  const end = Math.min(visibleCount, line.length)
  for (let index = 0; index < end; index += 1) {
    const value = line[index]
    if (value === null || value === undefined) continue
    data.push({ time: candles[index].time, value })
  }
  return data
}

export function IndicatorChart({ bars, candles, visibleCount, overlay = 'ma', sub = 'macd' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<Record<string, AnySeries>>({})

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const height = container.clientHeight || 320
    const chart = createChart(container, {
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#8b9993', fontSize: 10 },
      grid: { vertLines: { color: '#1e2624' }, horzLines: { color: '#1e2624' } },
      rightPriceScale: { borderColor: '#2b3531', scaleMargins: { top: 0.08, bottom: 0.08 } },
      timeScale: { borderColor: '#2b3531', timeVisible: true, secondsVisible: false, barSpacing: 7, rightOffset: 2 },
      crosshair: { vertLine: { color: ACCENT, width: 1, style: 3 }, horzLine: { color: ACCENT, width: 1, style: 3 } },
      handleScale: { axisPressedMouseMove: false },
      width: container.clientWidth,
      height,
    })

    const series: Record<string, AnySeries> = {}
    series.candles = chart.addSeries(CandlestickSeries, {
      upColor: UP, downColor: DOWN, borderVisible: false, wickUpColor: UP, wickDownColor: DOWN,
    })

    const addLine = (key: string, color: string, pane = 0, dashed = false) => {
      series[key] = chart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
        lineStyle: dashed ? LineStyle.Dashed : LineStyle.Solid,
      }, pane)
    }

    if (overlay === 'ma') MA_PERIODS.forEach((period) => addLine(`ma${period}`, MA_COLORS[period]))
    if (overlay === 'boll') {
      addLine('bollUpper', BLUE, 0, true)
      addLine('bollMiddle', ACCENT)
      addLine('bollLower', BLUE, 0, true)
    }

    if (sub === 'macd') {
      series.histogram = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, 1)
      addLine('dif', ACCENT, 1)
      addLine('dea', BLUE, 1)
    }
    if (sub === 'rsi') {
      addLine('rsi', ACCENT, 1)
      const line = series.rsi as ISeriesApi<'Line'>
      line.createPriceLine({ price: 70, color: '#4a544f', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '70' })
      line.createPriceLine({ price: 30, color: '#4a544f', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '30' })
    }
    if (sub === 'kdj') {
      addLine('k', ACCENT, 1)
      addLine('d', BLUE, 1)
      addLine('j', VIOLET, 1)
    }

    if (sub !== 'none') {
      const panes = chart.panes()
      panes[1]?.setHeight(Math.max(72, Math.round(height * 0.3)))
    }

    chartRef.current = chart
    seriesRef.current = series
    const resize = () => chart.applyOptions({ width: container.clientWidth, height: container.clientHeight })
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    return () => {
      observer.disconnect()
      chart.remove()
      chartRef.current = null
      seriesRef.current = {}
    }
  }, [overlay, sub])

  useEffect(() => {
    const series = seriesRef.current
    const chart = chartRef.current
    if (!chart || !series.candles) return
    const revealedBars = bars.slice(0, visibleCount)
    const revealedCloses = revealedBars.map((bar) => bar.close)

    ;(series.candles as ISeriesApi<'Candlestick'>).setData(candles.slice(0, visibleCount) as never)

    if (overlay === 'ma') {
      MA_PERIODS.forEach((period) => {
        const target = series[`ma${period}`] as ISeriesApi<'Line'> | undefined
        target?.setData(toLine(sma(revealedCloses, period), candles, visibleCount) as never)
      })
    }
    if (overlay === 'boll') {
      const { upper, middle, lower } = boll(revealedCloses)
      ;(series.bollUpper as ISeriesApi<'Line'> | undefined)?.setData(toLine(upper, candles, visibleCount) as never)
      ;(series.bollMiddle as ISeriesApi<'Line'> | undefined)?.setData(toLine(middle, candles, visibleCount) as never)
      ;(series.bollLower as ISeriesApi<'Line'> | undefined)?.setData(toLine(lower, candles, visibleCount) as never)
    }

    if (sub === 'macd') {
      const { dif, dea, histogram } = macd(revealedCloses)
      ;(series.dif as ISeriesApi<'Line'> | undefined)?.setData(toLine(dif, candles, visibleCount) as never)
      ;(series.dea as ISeriesApi<'Line'> | undefined)?.setData(toLine(dea, candles, visibleCount) as never)
      const bars2: { time: Candle['time']; value: number; color: string }[] = []
      for (let index = 0; index < Math.min(visibleCount, histogram.length); index += 1) {
        const value = histogram[index]
        if (value === null || value === undefined) continue
        bars2.push({ time: candles[index].time, value, color: value >= 0 ? UP : DOWN })
      }
      ;(series.histogram as ISeriesApi<'Histogram'> | undefined)?.setData(bars2 as never)
    }
    if (sub === 'rsi') {
      ;(series.rsi as ISeriesApi<'Line'> | undefined)?.setData(toLine(rsi(revealedCloses), candles, visibleCount) as never)
    }
    if (sub === 'kdj') {
      const { k, d, j } = kdj(revealedBars)
      ;(series.k as ISeriesApi<'Line'> | undefined)?.setData(toLine(k, candles, visibleCount) as never)
      ;(series.d as ISeriesApi<'Line'> | undefined)?.setData(toLine(d, candles, visibleCount) as never)
      ;(series.j as ISeriesApi<'Line'> | undefined)?.setData(toLine(j, candles, visibleCount) as never)
    }

    chart.timeScale().scrollToRealTime()
  }, [bars, candles, visibleCount, overlay, sub])

  const legends = [...(overlay === 'none' ? [] : LEGENDS[overlay] ?? []), ...(sub === 'none' ? [] : LEGENDS[sub] ?? [])]

  return <div className="indicator-chart">
    <div className="indicator-legend">
      {legends.map((label) => <span key={label}>{label}</span>)}
      <span className="indicator-count">已揭示 {visibleCount} 根</span>
    </div>
    <div ref={containerRef} className="chart" />
  </div>
}
