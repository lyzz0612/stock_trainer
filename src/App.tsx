import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import { applyHotUpdate, checkForHotUpdate } from './hotUpdate'
import { T0Engine } from './engine/t0Engine'
import { TabBar, type TabKey } from './components/TabBar'
import { TrainPage } from './pages/TrainPage'
import { T0SetupPage, type T0Setup } from './pages/T0SetupPage'
import { TrainingHomePage } from './pages/TrainingHomePage'
import { RecordsPage } from './pages/RecordsPage'
import { AccountPage } from './pages/AccountPage'
import { ProfilePage } from './pages/ProfilePage'
import { buildBars, buildCandles, DEFAULT_CONFIG, DEFAULT_INSTRUMENT, resolveInstrument, type Instrument } from './mockData'
import { formatBarTime } from './format'

const TITLES: Record<TabKey, string> = { train: '训练', records: '成交记录', account: '训练设置', profile: '我的' }
const TRAIN_START_NOTICE = '训练开始，判断方向后提交低买或高卖'

function createEngine(instrument: Instrument, baseAmount: number) {
  return new T0Engine(buildBars(instrument), {
    ...DEFAULT_CONFIG,
    initialEquity: Math.max(DEFAULT_CONFIG.initialEquity, Math.round(baseAmount * 2)),
    baseAmount,
  })
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('train')
  const [trainingView, setTrainingView] = useState<'home' | 'setup' | 't0'>('home')
  const [instrument, setInstrument] = useState<Instrument>(DEFAULT_INSTRUMENT)
  const [baseAmount, setBaseAmount] = useState(DEFAULT_CONFIG.baseAmount)
  const [intervalSeconds, setIntervalSeconds] = useState(2)
  const [playing, setPlaying] = useState(false)
  const [engine, setEngine] = useState(() => createEngine(DEFAULT_INSTRUMENT, DEFAULT_CONFIG.baseAmount))
  const [, forceEngineRender] = useState(0)
  const [notice, setNotice] = useState(TRAIN_START_NOTICE)
  const [sessionStarted, setSessionStarted] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [updateBusy, setUpdateBusy] = useState(false)
  const snapshot = engine.snapshot
  const candles = useMemo(() => buildCandles(instrument), [instrument])
  const bars = useMemo(() => buildBars(instrument), [instrument])
  const finished = engine.isLastBar

  const refresh = () => forceEngineRender((value) => value + 1)

  const act = (type: 'buy' | 'sell') => {
    try {
      engine.act(type)
      setNotice(engine.snapshot.notice)
      refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '操作失败')
    }
  }

  const advance = () => {
    if (engine.isLastBar) return
    const { notice: engineNotice, bar } = engine.next()
    // The engine reports a raw ISO timestamp for ordinary bars; show it as market time instead.
    setNotice(engineNotice.startsWith('已揭示') ? `已揭示 ${formatBarTime(bar.timestamp)} K 线` : engineNotice)
    refresh()
  }

  useEffect(() => {
    if (!playing || !sessionStarted || trainingView !== 't0') return
    const timer = window.setInterval(() => {
      if (engine.isLastBar) {
        setPlaying(false)
        return
      }
      const { notice: engineNotice, bar } = engine.next()
      setNotice(engineNotice.startsWith('已揭示') ? `已揭示 ${formatBarTime(bar.timestamp)} K 线` : engineNotice)
      forceEngineRender((value) => value + 1)
      if (engine.isLastBar) setPlaying(false)
    }, Math.max(1, intervalSeconds) * 1000)
    return () => window.clearInterval(timer)
  }, [playing, sessionStarted, trainingView, intervalSeconds, engine])

  const startTraining = (setup: T0Setup) => {
    const nextInstrument = resolveInstrument(setup.code)
    const nextEngine = createEngine(nextInstrument, setup.baseAmount)
    setInstrument(nextInstrument)
    setBaseAmount(setup.baseAmount)
    setIntervalSeconds(setup.intervalSeconds)
    setEngine(nextEngine)
    setSessionStarted(true)
    setTrainingView('t0')
    setNotice(TRAIN_START_NOTICE)
    refresh()
  }

  const openT0 = () => {
    if (sessionStarted) {
      setTrainingView('t0')
      return
    }
    setTrainingView('setup')
  }

  const backToHome = () => {
    setPlaying(false)
    setTrainingView('home')
  }

  const reset = () => {
    setPlaying(false)
    setEngine(createEngine(instrument, baseAmount))
    setSessionStarted(true)
    setNotice(TRAIN_START_NOTICE)
    setTab('train')
    setTrainingView('t0')
    refresh()
  }

  const saveBaseAmount = (amount: number) => {
    setBaseAmount(amount)
    if (!sessionStarted) setEngine(createEngine(instrument, amount))
  }

  const handleHotUpdate = async () => {
    if (updateBusy) return
    setUpdateBusy(true)
    try {
      if (updateReady) {
        await applyHotUpdate()
        return
      }
      const result = await checkForHotUpdate()
      if (result.status === 'ready') setUpdateReady(true)
      setNotice(result.message ?? (result.status === 'ready' ? '热更已准备好' : '暂无可用热更'))
    } finally {
      setUpdateBusy(false)
    }
  }

  const inTraining = tab === 'train' && trainingView !== 'home'

  return <div className="app-shell">
    <header className="app-bar">
      {inTraining && <button className="app-bar-back" onClick={backToHome} aria-label="返回训练目录"><ArrowLeft size={19} /></button>}
      <h1>{tab === 'train' ? (trainingView === 't0' ? 'T0 做 T 训练' : trainingView === 'setup' ? 'T0 开始前设置' : TITLES.train) : TITLES[tab]}</h1>
      {tab === 'train' && trainingView === 't0' && sessionStarted && <button className="app-bar-action" onClick={reset} aria-label="重置训练"><RotateCcw size={18} /></button>}
    </header>

    <main className="app-content">
      {tab === 'train' && trainingView === 'home' && <TrainingHomePage sessionStarted={sessionStarted} onOpenT0={openT0} />}
      {tab === 'train' && trainingView === 'setup' && <T0SetupPage
        code={instrument.code}
        baseAmount={baseAmount}
        intervalSeconds={intervalSeconds}
        onStart={startTraining}
      />}
      {tab === 'train' && trainingView === 't0' && <TrainPage
        snapshot={snapshot}
        candles={candles}
        instrument={instrument}
        totalBars={bars.length}
        dayOpen={bars[0].open}
        tUnit={engine.tUnitQty}
        sessionStarted={sessionStarted}
        notice={notice}
        playing={playing}
        finished={finished}
        intervalSeconds={intervalSeconds}
        onAct={act}
        onNext={advance}
        onTogglePlay={() => setPlaying((value) => !value)}
        onReset={reset}
      />}
      {tab === 'records' && <RecordsPage events={snapshot.events} />}
      {tab === 'account' && <AccountPage baseAmount={baseAmount} sessionStarted={sessionStarted} onSave={saveBaseAmount} />}
      {tab === 'profile' && <ProfilePage updateReady={updateReady} updateBusy={updateBusy} onHotUpdate={handleHotUpdate} />}
    </main>

    <TabBar active={tab} onChange={setTab} badges={{ records: snapshot.events.length }} />
  </div>
}
