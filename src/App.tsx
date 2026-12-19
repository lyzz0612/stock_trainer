import { useState } from 'react'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import { applyHotUpdate, checkForHotUpdate } from './hotUpdate'
import { T0Engine } from './engine/t0Engine'
import { TabBar, type TabKey } from './components/TabBar'
import { TrainPage } from './pages/TrainPage'
import { TrainingHomePage } from './pages/TrainingHomePage'
import { RecordsPage } from './pages/RecordsPage'
import { AccountPage } from './pages/AccountPage'
import { ProfilePage } from './pages/ProfilePage'
import { DEFAULT_CONFIG, ENGINE_BARS } from './mockData'
import { formatBarTime } from './format'

const TITLES: Record<TabKey, string> = { train: '训练', records: '成交记录', account: '训练设置', profile: '我的' }
const INITIAL_NOTICE = '点击“开始训练”逐根回放 K 线'

function createEngine(baseAmount: number) {
  return new T0Engine(ENGINE_BARS, { ...DEFAULT_CONFIG, baseAmount })
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('train')
  const [trainingView, setTrainingView] = useState<'home' | 't0'>('home')
  const [baseAmount, setBaseAmount] = useState(DEFAULT_CONFIG.baseAmount)
  const [engine, setEngine] = useState(() => createEngine(DEFAULT_CONFIG.baseAmount))
  const [, forceEngineRender] = useState(0)
  const [notice, setNotice] = useState(INITIAL_NOTICE)
  const [sessionStarted, setSessionStarted] = useState(false)
  const [updateReady, setUpdateReady] = useState(false)
  const [updateBusy, setUpdateBusy] = useState(false)
  const snapshot = engine.snapshot

  const act = (type: 'buy' | 'sell') => {
    try {
      engine.act(type)
      setNotice(engine.snapshot.notice)
      forceEngineRender((value) => value + 1)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '操作失败')
    }
  }

  const nextBar = () => {
    if (!sessionStarted) {
      setSessionStarted(true)
      setNotice('训练开始，判断方向后提交低买或高卖')
      return
    }
    if (engine.isLastBar) return
    const { notice: engineNotice, bar } = engine.next()
    // The engine reports a raw ISO timestamp for ordinary bars; show it as market time instead.
    setNotice(engineNotice.startsWith('已揭示') ? `已揭示 ${formatBarTime(bar.timestamp)} K 线` : engineNotice)
    forceEngineRender((value) => value + 1)
  }

  const reset = () => {
    setEngine(createEngine(baseAmount))
    setSessionStarted(false)
    setNotice(INITIAL_NOTICE)
    setTab('train')
    setTrainingView('t0')
  }

  const saveBaseAmount = (amount: number) => {
    const nextEngine = createEngine(amount)
    setBaseAmount(amount)
    if (!sessionStarted) setEngine(nextEngine)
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

  return <div className="app-shell">
    <header className="app-bar">
      {tab === 'train' && trainingView === 't0' && <button className="app-bar-back" onClick={() => setTrainingView('home')} aria-label="返回训练目录"><ArrowLeft size={19} /></button>}
      <h1>{tab === 'train' && trainingView === 't0' ? 'T0 做 T 训练' : TITLES[tab]}</h1>
      {tab === 'train' && trainingView === 't0' && sessionStarted && <button className="app-bar-action" onClick={reset} aria-label="重置训练"><RotateCcw size={18} /></button>}
    </header>

    <main className="app-content">
      {tab === 'train' && trainingView === 'home' && <TrainingHomePage sessionStarted={sessionStarted} onOpenT0={() => setTrainingView('t0')} />}
      {tab === 'train' && trainingView === 't0' && <TrainPage
        snapshot={snapshot}
        totalBars={ENGINE_BARS.length}
        dayOpen={ENGINE_BARS[0].open}
        tUnit={engine.tUnitQty}
        sessionStarted={sessionStarted}
        notice={notice}
        onAct={act}
        onNext={nextBar}
        onReset={reset}
      />}
      {tab === 'records' && <RecordsPage events={snapshot.events} />}
      {tab === 'account' && <AccountPage baseAmount={baseAmount} sessionStarted={sessionStarted} onSave={saveBaseAmount} />}
      {tab === 'profile' && <ProfilePage updateReady={updateReady} updateBusy={updateBusy} onHotUpdate={handleHotUpdate} />}
    </main>

    <TabBar active={tab} onChange={setTab} badges={{ records: snapshot.events.length }} />
  </div>
}
