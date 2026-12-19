import { useEffect, useRef } from 'react'
import { CandlestickSeries, ColorType, LineStyle, createChart, type IChartApi, type IPriceLine, type ISeriesApi } from 'lightweight-charts'
import type { Candle } from '../mockData'

type Props = {
  candles: Candle[]
  visibleCount: number
  /** Price that represents 0% for the session, drawn as a reference line. */
  baseline?: number
}

export function ChartPanel({ candles, visibleCount, baseline }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const baselineRef = useRef<IPriceLine | null>(null)

  useEffect(() => {
    if (!containerRef.current) return
    const chart = createChart(containerRef.current, {
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#8b9993', fontSize: 10 },
      grid: { vertLines: { color: '#1e2624' }, horzLines: { color: '#1e2624' } },
      rightPriceScale: { borderColor: '#2b3531', scaleMargins: { top: 0.1, bottom: 0.1 } },
      timeScale: { borderColor: '#2b3531', timeVisible: true, secondsVisible: false, barSpacing: 7, rightOffset: 2 },
      crosshair: { vertLine: { color: '#df9a4b', width: 1, style: 3 }, horzLine: { color: '#df9a4b', width: 1, style: 3 } },
      handleScale: { axisPressedMouseMove: false },
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#67c58b', downColor: '#ef765e', borderVisible: false,
      wickUpColor: '#67c58b', wickDownColor: '#ef765e',
    })
    chartRef.current = chart
    seriesRef.current = series
    const resize = () => chart.applyOptions({ width: containerRef.current?.clientWidth ?? 0, height: containerRef.current?.clientHeight ?? 0 })
    const observer = new ResizeObserver(resize)
    observer.observe(containerRef.current)
    return () => { observer.disconnect(); chart.remove(); chartRef.current = null; seriesRef.current = null; baselineRef.current = null }
  }, [])

  useEffect(() => {
    const series = seriesRef.current
    if (!series) return
    if (baselineRef.current) {
      series.removePriceLine(baselineRef.current)
      baselineRef.current = null
    }
    if (baseline === undefined || !Number.isFinite(baseline)) return
    baselineRef.current = series.createPriceLine({
      price: baseline,
      color: '#8b9993',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: '0%',
    })
  }, [baseline])

  useEffect(() => {
    const data = candles.slice(0, visibleCount)
    seriesRef.current?.setData(data)
    chartRef.current?.timeScale().scrollToRealTime()
  }, [candles, visibleCount])

  return <div ref={containerRef} className="chart" />
}
