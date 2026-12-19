import { ChartCandlestick, ChevronRight, ListPlus } from 'lucide-react'

type Props = {
  sessionStarted: boolean
  onOpenT0: () => void
}

export function TrainingHomePage({ sessionStarted, onOpenT0 }: Props) {
  return <div className="page training-home">
    <section className="training-intro">
      <span>训练项目</span>
      <h2>选择一项，开始练习</h2>
      <p>把交易方法拆成独立训练，逐项积累盘感。</p>
    </section>

    <h3 className="section-title">交易训练</h3>
    <button className="training-entry" onClick={onOpenT0} aria-label="进入 T0 做 T 训练">
      <span className="training-entry-icon"><ChartCandlestick size={25} strokeWidth={1.7} /></span>
      <span className="training-entry-main">
        <strong>T0 做 T 训练</strong>
        <span className="training-entry-desc">逐根回放 K 线，练习低买高卖与仓位管理</span>
        <span className="training-entry-tags"><i>5 分钟回放</i><i>每日一轮</i></span>
      </span>
      <span className="training-entry-action">{sessionStarted ? '继续' : '开始'}<ChevronRight size={17} /></span>
    </button>

    <div className="training-future">
      <ListPlus size={18} strokeWidth={1.6} />
      <div><strong>更多训练</strong><span>指标训练等项目将陆续加入</span></div>
    </div>
  </div>
}
