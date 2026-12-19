import { useState } from 'react'
import { BookOpen, CheckCircle2, Target, TrendingUp } from 'lucide-react'
import { IndicatorChart } from '../components/IndicatorChart'
import { getIndicatorDoc } from '../engine/indicatorCatalog'
import type { IndicatorId } from '../engine/indicators'
import { buildBars, buildCandles, DEFAULT_INSTRUMENT } from '../mockData'

type Mode = 'intro' | 'drill' | 'trade'

type Props = {
  indicatorId: IndicatorId
}

const MODES: { key: Mode; label: string; hint: string }[] = [
  { key: 'intro', label: '基础概念', hint: '看懂定义与参数' },
  { key: 'drill', label: '识别训练', hint: '在图上找出信号' },
  { key: 'trade', label: '实战训练', hint: '按指标做交易' },
]

const bars = buildBars(DEFAULT_INSTRUMENT)
const candles = buildCandles(DEFAULT_INSTRUMENT)

export function IndicatorPage({ indicatorId }: Props) {
  const doc = getIndicatorDoc(indicatorId)
  const [mode, setMode] = useState<Mode>('intro')
  const [visibleCount, setVisibleCount] = useState(40)
  const [answers, setAnswers] = useState<Record<number, number>>({})

  const correctCount = doc.quiz.reduce((total, item, index) => total + (answers[index] === item.answer ? 1 : 0), 0)
  const answeredCount = Object.keys(answers).length

  const pick = (questionIndex: number, optionIndex: number) => {
    if (answers[questionIndex] !== undefined) return
    setAnswers((current) => ({ ...current, [questionIndex]: optionIndex }))
  }

  return <div className="page indicator-page">
    <section className="indicator-head">
      <div className="indicator-head-title">
        <h2>{doc.name}</h2>
        <i>{doc.category}</i>
      </div>
      <p>{doc.oneLiner}</p>
    </section>

    <div className="mode-strip">
      {MODES.map((item) => <button
        key={item.key}
        className={item.key === mode ? 'mode-tab active' : 'mode-tab'}
        onClick={() => setMode(item.key)}
      >
        <strong>{item.label}</strong>
        <span>{item.hint}</span>
      </button>)}
    </div>

    {mode === 'intro' && <>
      <h3 className="section-title"><BookOpen size={13} />参数含义</h3>
      <ul className="list-card param-list">
        {doc.params.map((param) => <li key={param.name} className="param-row">
          <span className="param-name">{param.name}<i>{param.value}</i></span>
          <span className="param-note">{param.note}</span>
        </li>)}
      </ul>

      <h3 className="section-title">示例图</h3>
      <section className="chart-card indicator-demo">
        <IndicatorChart bars={bars} candles={candles} visibleCount={visibleCount} overlay={doc.overlay} sub={doc.sub} />
      </section>
      <div className="reveal-row">
        <span>已揭示 {visibleCount} / {bars.length} 根</span>
        <input
          type="range"
          min={10}
          max={bars.length}
          value={visibleCount}
          onChange={(event) => setVisibleCount(Number(event.target.value))}
          aria-label="调整已揭示的 K 线数量"
        />
      </div>

      <h3 className="section-title"><TrendingUp size={13} />怎么看</h3>
      <ul className="list-card text-list">
        {doc.usage.map((item) => <li key={item}>{item}</li>)}
      </ul>

      <h3 className="section-title"><Target size={13} />易错点</h3>
      <ul className="list-card text-list pitfall-list">
        {doc.pitfalls.map((item) => <li key={item}>{item}</li>)}
      </ul>

      <h3 className="section-title">
        <CheckCircle2 size={13} />概念自测
        <span className="quiz-score">{answeredCount === 0 ? `共 ${doc.quiz.length} 题` : `答对 ${correctCount} / ${doc.quiz.length}`}</span>
      </h3>
      <div className="quiz-list">
        {doc.quiz.map((item, questionIndex) => {
          const picked = answers[questionIndex]
          const done = picked !== undefined
          return <section key={item.question} className="quiz-card">
            <p className="quiz-question">{questionIndex + 1}. {item.question}</p>
            <div className="quiz-options">
              {item.options.map((option, optionIndex) => {
                const isAnswer = optionIndex === item.answer
                const isPicked = picked === optionIndex
                const className = !done ? 'quiz-option' : isAnswer ? 'quiz-option correct' : isPicked ? 'quiz-option wrong' : 'quiz-option muted'
                return <button key={option} className={className} onClick={() => pick(questionIndex, optionIndex)} disabled={done}>
                  {option}
                </button>
              })}
            </div>
            {done && <p className="quiz-explain">{picked === item.answer ? '正确。' : '答错了。'}{item.explanation}</p>}
          </section>
        })}
      </div>
    </>}

    {mode === 'drill' && <section className="mode-placeholder">
      <strong>识别训练还没开放</strong>
      <p>下一步会给你一段已揭示的行情，让你直接在图上点出{indicatorName(doc.id)}的信号那根 K 线，并统计命中率。</p>
    </section>}

    {mode === 'trade' && <section className="mode-placeholder">
      <strong>实战训练还没开放</strong>
      <p>后续会复用 T0 的引擎，只显示{indicatorName(doc.id)}，让你按指标信号逐根推进做低买高卖，最后统计盈亏与胜率。</p>
    </section>}
  </div>
}

function indicatorName(id: IndicatorId) {
  if (id === 'ma') return '均线'
  if (id === 'macd') return 'MACD'
  if (id === 'rsi') return 'RSI'
  if (id === 'kdj') return 'KDJ'
  return '布林带'
}
