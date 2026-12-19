import type { IndicatorId } from './indicators.ts'

export type IndicatorQuiz = {
  question: string
  options: string[]
  answer: number
  explanation: string
}

export type IndicatorDoc = {
  id: IndicatorId
  name: string
  category: string
  oneLiner: string
  params: { name: string; value: string; note: string }[]
  usage: string[]
  pitfalls: string[]
  overlay: 'ma' | 'boll' | 'none'
  sub: 'macd' | 'rsi' | 'kdj' | 'none'
  quiz: IndicatorQuiz[]
}

export const INDICATOR_DOCS: IndicatorDoc[] = [
  {
    id: 'ma',
    name: 'MA 均线',
    category: '趋势',
    oneLiner: '把过去 N 根收盘价取平均，用一条线表示这段时间市场的平均成本。',
    params: [
      { name: 'MA5', value: '5 根', note: '贴近价格，灵敏但噪音大，适合看短线节奏' },
      { name: 'MA10', value: '10 根', note: '短中期折中，常用作短线支撑' },
      { name: 'MA20', value: '20 根', note: '月线级别，代表中期成本，也是最常被引用的分水岭' },
      { name: 'MA60', value: '60 根', note: '季度成本，趋势行情里常作为最后防线' },
    ],
    usage: [
      '价格站在均线上方，说明这段时间买入的人平均是赚的，多头占优。',
      '短期均线上穿长期均线叫金叉，反向下穿叫死叉。',
      '多条均线自上而下依次排列叫多头排列，是趋势最直接的证据。',
      '均线本身可以作为支撑与压力的参考，回踩不破往往比追高更安全。',
    ],
    pitfalls: [
      '均线是滞后指标，拐点永远晚于价格，别指望它抄底逃顶。',
      '震荡行情里短长均线反复交叉，金叉死叉会连续失效，此时均线几乎没用。',
      '周期越短越容易被一两根 K 线带偏，别把 MA5 的方向当成趋势。',
    ],
    overlay: 'ma',
    sub: 'none',
    quiz: [
      {
        question: 'MA20 这个数值代表什么？',
        options: ['最近 20 根 K 线的算术平均收盘价', '最近 20 天的最高价', '第 20 根 K 线的收盘价'],
        answer: 0,
        explanation: 'MA 是移动平均，MA20 就是最近 20 根收盘价相加再除以 20。',
      },
      {
        question: '横盘震荡时，MA5 和 MA20 一周内交叉了四次，最合理的判断是？',
        options: ['四次金叉死叉都可以跟着做', '没有趋势时均线频繁失效，应当降低对信号的信任', '说明马上要大涨'],
        answer: 1,
        explanation: '均线在无趋势环境下会反复穿插，这类信号被称为假信号，正是均线最不适用的场景。',
      },
      {
        question: '价格刚创新低，MA20 还在缓慢下行。这说明？',
        options: ['均线提前反映了新低', '均线滞后于价格，转向需要时间', '均线计算错了'],
        answer: 1,
        explanation: '均线由过去 N 根价格决定，天然滞后。价格转向后，均线要等旧数据被挤出窗口才会跟上。',
      },
    ],
  },
  {
    id: 'macd',
    name: 'MACD',
    category: '动能',
    oneLiner: '用快慢两条均线的差，衡量趋势是在加速还是减速。',
    params: [
      { name: '快线', value: '12', note: '短周期 EMA，反应快' },
      { name: '慢线', value: '26', note: '长周期 EMA，代表基准趋势' },
      { name: '信号线', value: '9', note: '对 DIF 再做一次平滑，得到 DEA' },
      { name: '柱状图', value: '(DIF-DEA)×2', note: '国内惯例放大两倍，红柱代表多头动能' },
    ],
    usage: [
      'DIF 上穿 DEA 是金叉，下穿是死叉。',
      '柱状图由绿转红、或红柱持续变长，说明上涨在加速。',
      'DIF 与 DEA 都在零轴上方，属于多头格局；都在下方则是空头格局。',
      '价格新高但 DIF 没有新高，就是顶背离，提示上涨动能在衰减。',
    ],
    pitfalls: [
      '零轴下方的金叉只是反弹级别，可靠性明显低于零轴上方。',
      '柱状图缩短只代表加速度变小，不代表价格马上要跌。',
      '背离至少要两个峰做对比，单个峰无法构成背离。',
    ],
    overlay: 'none',
    sub: 'macd',
    quiz: [
      {
        question: 'MACD 柱状图由绿转红，最直接的含义是？',
        options: ['DIF 上穿 DEA，短期动能转强', '成交量放大了', '价格一定会上涨'],
        answer: 0,
        explanation: '柱值是 DIF 与 DEA 的差。由负转正说明 DIF 超过了 DEA，即金叉发生。',
      },
      {
        question: '同样一次金叉，出现在零轴上方和下方，区别是？',
        options: ['没有区别', '零轴上方属于多头趋势中的回调结束，可信度更高', '零轴下方更可靠'],
        answer: 1,
        explanation: '零轴代表快慢均线的平衡点。在零轴上方金叉，说明大方向仍是多头，属于强势中的回调买点。',
      },
      {
        question: '参数里的 9 指什么？',
        options: ['9 日均线', 'DEA 的平滑周期', '柱子放大 9 倍'],
        answer: 1,
        explanation: 'MACD 的 9 是信号线周期，用来对 DIF 再做一次 EMA 平滑得到 DEA。',
      },
    ],
  },
  {
    id: 'rsi',
    name: 'RSI 相对强弱',
    category: '强弱',
    oneLiner: '统计一段时间内涨跌幅度的比例，衡量买卖双方谁的力量更强。',
    params: [
      { name: '周期', value: '14', note: '最常用；6 更敏感，24 更平滑' },
      { name: '超买', value: '70 以上', note: '短期涨幅偏大，注意回调风险' },
      { name: '超卖', value: '30 以下', note: '短期跌幅偏大，注意反弹机会' },
      { name: '分界', value: '50', note: '多空力量的分界线' },
    ],
    usage: [
      'RSI 长期在 50 上方运行，说明买盘持续占优。',
      '冲上 70 进入超买区，跌到 30 以下进入超卖区。',
      '价格新高而 RSI 没有新高，说明上涨力度在减弱。',
      'RSI 在 30 附近形成双底，比单次触底更值得关注。',
    ],
    pitfalls: [
      '强趋势中 RSI 可以在 70 以上钝化很久，超买不等于要跌。',
      '超卖之后还能更超卖，别把 30 当成自动买入信号。',
      '周期越短，RSI 抖动越厉害，噪音也越多。',
    ],
    overlay: 'none',
    sub: 'rsi',
    quiz: [
      {
        question: 'RSI 冲上 75，最合理的理解是？',
        options: ['立刻卖出', '短期涨幅偏大，进入超买区，但不代表马上会跌', '一定还会继续涨'],
        answer: 1,
        explanation: '超买只描述强弱程度，不预测方向。趋势行情里 RSI 可以长期停在 70 以上。',
      },
      {
        question: '强势股 RSI 连续两周都在 70 上方，说明？',
        options: ['指标失效了', '指标钝化，反映的是强势延续，不能机械做空', '马上就要暴跌'],
        answer: 1,
        explanation: '这叫钝化。单边行情中摆动指标会长期停在一侧，此时它的方向意义大于绝对数值。',
      },
      {
        question: 'RSI 的计算基础是什么？',
        options: ['一段时间内平均涨幅与平均跌幅的比例', '成交量变化', '最高价与最低价之差'],
        answer: 0,
        explanation: 'RSI = 100 - 100/(1+平均涨幅/平均跌幅)，只看价格涨跌力度，与成交量无关。',
      },
    ],
  },
  {
    id: 'kdj',
    name: 'KDJ 随机指标',
    category: '超买超卖',
    oneLiner: '看收盘价落在最近 N 根高低区间的什么位置，判断短期强弱与转折。',
    params: [
      { name: '周期', value: '9', note: '统计最近 9 根的最高价与最低价' },
      { name: 'K、D 平滑', value: '3、3', note: '对 RSV 做两次平滑，降低抖动' },
      { name: 'J 值', value: '3K-2D', note: '最敏感的一条线，常用来判断极值' },
      { name: '超买超卖', value: 'J>100 / J<0', note: 'J 值突破 100 或跌破 0 属于极端区' },
    ],
    usage: [
      'K 线上穿 D 线是金叉，下穿是死叉。',
      'K、D 都在 80 上方属于高位区，20 下方属于低位区。',
      'J 值突破 100 说明短期极度强势，跌破 0 说明极度弱势。',
      '低位金叉的参考价值高于高位金叉。',
    ],
    pitfalls: [
      '强势股 KDJ 会在高位反复钝化，看到 80 以上就卖很容易卖飞。',
      '震荡市里 KDJ 金叉死叉极其频繁，几乎无法单独使用。',
      'KDJ 只看最高最低价与收盘价，完全忽略成交量与趋势结构。',
    ],
    overlay: 'none',
    sub: 'kdj',
    quiz: [
      {
        question: 'K 线上穿 D 线通常被称为什么？',
        options: ['金叉，偏多信号', '死叉，偏空信号', '背离'],
        answer: 0,
        explanation: 'K 是快线，上穿慢线 D 就是金叉。',
      },
      {
        question: 'J 值突破 100 意味着？',
        options: ['进入极端超买区', '计算错误', '价格会立刻回落'],
        answer: 0,
        explanation: 'J = 3K - 2D，波动被放大了约三倍，所以能突破 0 到 100 的常规区间，代表短期极值状态。',
      },
      {
        question: 'KDJ 在 80 上方反复金叉死叉，说明什么？',
        options: ['指标失效，应换成 MACD', '高位钝化，说明强势延续，卖出需要额外证据', '马上要跌'],
        answer: 1,
        explanation: '高位钝化是 KDJ 在单边上涨中的正常表现，此时它的超买提示会长期失效。',
      },
    ],
  },
  {
    id: 'boll',
    name: 'BOLL 布林带',
    category: '波动',
    oneLiner: '用一条均线加一个标准差通道，描述价格波动的正常范围。',
    params: [
      { name: '中轨', value: '20 根均线', note: '通常视为多空分界与动态支撑' },
      { name: '上轨', value: '中轨+2σ', note: '价格触及上轨说明偏强' },
      { name: '下轨', value: '中轨-2σ', note: '价格触及下轨说明偏弱' },
      { name: '带宽', value: '上下轨差值', note: '带宽收窄代表波动率下降' },
    ],
    usage: [
      '价格在中轨上方运行偏强，在下方运行偏弱。',
      '开口放大说明波动加剧，往往伴随趋势启动。',
      '收口说明波动收敛，是变盘前的酝酿，但方向未定。',
      '上涨趋势中中轨常成为回踩支撑，下跌趋势中则是反弹压力。',
    ],
    pitfalls: [
      '碰到上轨不是卖出信号，强趋势会沿着上轨一路向上。',
      '收口只说明波动变小，不能预设会往哪个方向突破。',
      '标准差对极端行情敏感，暴涨暴跌后带宽会突然失真。',
    ],
    overlay: 'boll',
    sub: 'none',
    quiz: [
      {
        question: '价格连续多根沿着上轨向上运行，说明？',
        options: ['马上要跌，应当卖出', '属于强势趋势，不是即时卖出信号', '布林带参数错了'],
        answer: 1,
        explanation: '强势行情会贴着上轨走，此时上轨是趋势的证明，而不是阻力。',
      },
      {
        question: '布林带明显收口代表？',
        options: ['波动率下降，方向尚未确定', '一定会向上突破', '成交量会放大'],
        answer: 0,
        explanation: '带宽由标准差决定，收口只说明价格波动收敛，突破方向需要其他证据配合。',
      },
      {
        question: '布林带中轨是什么？',
        options: ['20 根收盘价的移动平均线', '成交量均线', '固定价格'],
        answer: 0,
        explanation: '默认参数下中轨就是 MA20，上下轨是在它基础上加减两倍标准差。',
      },
    ],
  },
]

export function getIndicatorDoc(id: IndicatorId): IndicatorDoc {
  const doc = INDICATOR_DOCS.find((item) => item.id === id)
  if (!doc) throw new Error(`未知指标：${id}`)
  return doc
}
