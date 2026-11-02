import type { AccountState, Bar, EngineSnapshot, TradeEvent, TrainingConfig, TDirection } from './types.ts'

const EPSILON = 1e-8

function roundMoney(value: number) {
  return Math.round((value + EPSILON) * 100) / 100
}

function lotFloor(value: number, lotSize: number) {
  return Math.floor(value / lotSize) * lotSize
}

function eventId(index: number, role: string) {
  return `trade-${index}-${role}`
}

export class T0Engine {
  readonly bars: Bar[]
  readonly config: TrainingConfig
  readonly baseTargetQty: number
  readonly tUnitQty: number
  readonly referencePrice: number

  private index: number
  private accountState: AccountState
  private eventsState: TradeEvent[]
  private dayCyclesState: number
  private pendingActionState: 'buy' | 'sell' | undefined
  private pendingVisibleTimestamp: string | undefined
  private noticeState: string

  constructor(bars: Bar[], config: TrainingConfig) {
    if (bars.length < 2) throw new Error('至少需要两根 K 线才能进行训练')
    this.bars = bars
    this.config = config
    this.referencePrice = bars[0].open
    const baseValue = config.initialEquity * config.baseRatio
    this.baseTargetQty = lotFloor(baseValue / this.referencePrice, config.lotSize)
    this.tUnitQty = lotFloor(this.baseTargetQty * config.tRatioOfBase, config.lotSize)
    if (this.baseTargetQty < config.lotSize || this.tUnitQty < config.lotSize) {
      throw new Error('当前资金和股价不足以形成一个最小 T 单元')
    }

    const baseCost = this.baseTargetQty * this.referencePrice
    this.accountState = {
      cash: roundMoney(config.initialEquity - baseCost),
      baseTargetQty: this.baseTargetQty,
      baseQty: this.baseTargetQty,
      tPositionQty: 0,
      equity: config.initialEquity,
      realizedTProfit: 0,
      closeSettlementProfit: 0,
      fees: 0,
      benchmarkEquity: config.initialEquity,
    }
    this.index = 0
    this.eventsState = []
    this.dayCyclesState = 0
    this.noticeState = '准备开始训练'
    this.markToMarket(this.currentBar.close)
  }

  get snapshot(): EngineSnapshot {
    const bar = this.bars[this.index]
    return {
      barIndex: this.index,
      bar,
      account: { ...this.accountState },
      events: [...this.eventsState],
      dayCycles: this.dayCyclesState,
      pendingAction: this.pendingActionState,
      actionLocked: this.isEndOfDay || Boolean(this.pendingActionState) || this.dayCyclesState >= this.config.maxCyclesPerDay,
      notice: this.noticeState,
    }
  }

  get isLastBar() {
    return this.index === this.bars.length - 1
  }

  get isEndOfDay() {
    return this.isLastBar || this.bars[this.index + 1]?.tradeDate !== this.currentBar.tradeDate
  }

  act(action: 'buy' | 'sell') {
    if (this.isEndOfDay) throw new Error('当天最后一根 K 线只结算，不允许操作')
    if (this.pendingActionState) throw new Error('已有一笔待成交操作')
    if (this.dayCyclesState >= this.config.maxCyclesPerDay) throw new Error('当天完整 T 次数已达上限')
    if (this.accountState.tDirection === 'long_then_sell' && action !== 'sell') throw new Error('低买后只能高卖平仓')
    if (this.accountState.tDirection === 'sell_then_buyback' && action !== 'buy') throw new Error('高卖后只能低价买回')
    const nextOpen = this.bars[this.index + 1]?.open ?? this.currentBar.close
    const estimatedFillPrice = this.priceWithSlippage(action, nextOpen)
    if (action === 'buy' && this.accountState.cash + EPSILON < this.tUnitQty * estimatedFillPrice + this.feeFor('buy', this.tUnitQty, estimatedFillPrice)) {
      throw new Error('T 现金不足，无法提交买入')
    }
    if (action === 'sell' && this.accountState.baseQty < this.tUnitQty) {
      throw new Error('可卖底仓不足，无法提交卖出')
    }
    this.pendingActionState = action
    this.pendingVisibleTimestamp = this.currentBar.timestamp
    this.noticeState = `${action === 'buy' ? '买入' : '卖出'}已提交，将在下一根 K 线开盘成交`
    return this.snapshot
  }

  next() {
    if (this.isLastBar) return this.snapshot
    const previous = this.currentBar
    this.index += 1
    const fillBar = this.currentBar
    if (this.pendingActionState) {
      this.fillOpen(this.pendingActionState, fillBar.open, this.pendingVisibleTimestamp ?? previous.timestamp, fillBar)
      this.pendingActionState = undefined
      this.pendingVisibleTimestamp = undefined
    }
    this.markToMarket(fillBar.close)
    if (this.isEndOfDay) {
      this.settleAtClose()
      if (!this.isLastBar) {
        this.dayCyclesState = 0
        this.noticeState = `交易日 ${fillBar.tradeDate} 已结算，下一交易日可以重新做 T`
      }
    } else this.noticeState = `已揭示 ${fillBar.timestamp}`
    return this.snapshot
  }

  private get currentBar() {
    return this.bars[this.index]
  }

  private priceWithSlippage(side: 'buy' | 'sell', price: number) {
    return roundMoney(side === 'buy' ? price + this.config.slippage : price - this.config.slippage)
  }

  private feeFor(side: 'buy' | 'sell', quantity: number, price: number) {
    const turnover = quantity * price
    const commission = turnover * this.config.commissionRate
    const stampTax = side === 'sell' ? turnover * this.config.stampTaxRate : 0
    return roundMoney(commission + stampTax)
  }

  private fillOpen(action: 'buy' | 'sell', open: number, visibleTimestamp: string, fillBar: Bar) {
    const price = this.priceWithSlippage(action, open)
    const fee = this.feeFor(action, this.tUnitQty, price)
    const role: TradeEvent['role'] = this.accountState.tPositionQty === 0 ? 't_open' : 't_close'
    let pnl: number | undefined

    if (role === 't_open') {
      if (action === 'buy') {
        this.accountState.cash = roundMoney(this.accountState.cash - this.tUnitQty * price - fee)
        this.accountState.tPositionQty = this.tUnitQty
        this.accountState.tEntryPrice = price
        this.accountState.tDirection = 'long_then_sell'
      } else {
        this.accountState.cash = roundMoney(this.accountState.cash + this.tUnitQty * price - fee)
        this.accountState.baseQty -= this.tUnitQty
        this.accountState.tPositionQty = this.tUnitQty
        this.accountState.tEntryPrice = price
        this.accountState.tDirection = 'sell_then_buyback'
      }
    } else {
      const direction = this.accountState.tDirection
      if (direction === 'long_then_sell' && action !== 'sell') throw new Error('低买后只能高卖平仓')
      if (direction === 'sell_then_buyback' && action !== 'buy') throw new Error('高卖后只能低买回补')
      const entry = this.accountState.tEntryPrice ?? price
      pnl = roundMoney(direction === 'long_then_sell' ? this.tUnitQty * (price - entry) : this.tUnitQty * (entry - price))
      if (action === 'sell') this.accountState.cash = roundMoney(this.accountState.cash + this.tUnitQty * price - fee)
      else this.accountState.cash = roundMoney(this.accountState.cash - this.tUnitQty * price - fee)
      if (direction === 'sell_then_buyback') this.accountState.baseQty += this.tUnitQty
      this.accountState.tPositionQty = 0
      this.accountState.tEntryPrice = undefined
      this.accountState.tDirection = undefined
      this.accountState.realizedTProfit = roundMoney(this.accountState.realizedTProfit + (pnl ?? 0))
      this.dayCyclesState += 1
    }

    this.accountState.fees = roundMoney(this.accountState.fees + fee)
    this.eventsState.push({
      id: eventId(this.eventsState.length, role),
      visibleBarTimestamp: visibleTimestamp,
      fillBarTimestamp: fillBar.timestamp,
      tradeDate: fillBar.tradeDate,
      side: action,
      quantity: this.tUnitQty,
      price,
      source: 'user',
      role,
      fee,
      pnl,
    })
  }

  private settleAtClose() {
    if (this.accountState.tPositionQty === 0) {
      this.noticeState = '尾盘已锁定，当前没有待结算 T 仓位'
      return
    }
    const action = this.accountState.tDirection === 'long_then_sell' ? 'sell' : 'buy'
    const price = this.priceWithSlippage(action, this.currentBar.close)
    const fee = this.feeFor(action, this.tUnitQty, price)
    const entry = this.accountState.tEntryPrice ?? price
    const pnl = roundMoney(this.accountState.tDirection === 'long_then_sell' ? this.tUnitQty * (price - entry) : this.tUnitQty * (entry - price))
    if (action === 'sell') this.accountState.cash = roundMoney(this.accountState.cash + this.tUnitQty * price - fee)
    else this.accountState.cash = roundMoney(this.accountState.cash - this.tUnitQty * price - fee)
    if (this.accountState.tDirection === 'sell_then_buyback') this.accountState.baseQty += this.tUnitQty
    this.accountState.tPositionQty = 0
    this.accountState.tEntryPrice = undefined
    this.accountState.tDirection = undefined
    this.accountState.closeSettlementProfit = roundMoney(this.accountState.closeSettlementProfit + pnl)
    this.accountState.fees = roundMoney(this.accountState.fees + fee)
    this.accountState.realizedTProfit = roundMoney(this.accountState.realizedTProfit + pnl)
    this.eventsState.push({
      id: eventId(this.eventsState.length, 'close_settlement'),
      visibleBarTimestamp: this.currentBar.timestamp,
      fillBarTimestamp: this.currentBar.timestamp,
      tradeDate: this.currentBar.tradeDate,
      side: action,
      quantity: this.tUnitQty,
      price,
      source: 'close_settlement',
      role: 't_close',
      fee,
      pnl,
    })
    this.noticeState = '尾盘自动结算完成，未完成 T 按收盘价结算'
    this.markToMarket(this.currentBar.close)
  }

  private markToMarket(markPrice: number) {
    const temporaryTValue = this.accountState.tDirection === 'long_then_sell' ? this.accountState.tPositionQty * markPrice : 0
    this.accountState.equity = roundMoney(this.accountState.cash + this.accountState.baseQty * markPrice + temporaryTValue)
    this.accountState.benchmarkEquity = roundMoney(this.config.initialEquity + this.baseTargetQty * (markPrice - this.referencePrice))
  }
}

