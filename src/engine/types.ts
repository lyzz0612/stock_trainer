export type Bar = {
  symbol: string
  exchange: string
  timestamp: string
  tradeDate: string
  open: number
  high: number
  low: number
  close: number
  volume: number
  amount?: number
}

export type TrainingConfig = {
  initialEquity: number
  baseAmount: number
  tRatioOfBase: number
  lotSize: number
  maxCyclesPerDay: number
  commissionRate: number
  stampTaxRate: number
  slippage: number
}

export type TDirection = 'long_then_sell' | 'sell_then_buyback'

export type TradeEvent = {
  id: string
  visibleBarTimestamp: string
  fillBarTimestamp: string
  tradeDate: string
  side: 'buy' | 'sell'
  quantity: number
  price: number
  source: 'user'
  role: 't_open' | 't_close'
  fee: number
  pnl?: number
}

export type AccountState = {
  cash: number
  baseTargetQty: number
  baseQty: number
  tPositionQty: number
  tEntryPrice?: number
  tDirection?: TDirection
  realizedTProfit: number
  fees: number
}

export type EngineSnapshot = {
  barIndex: number
  bar: Bar
  account: AccountState
  events: TradeEvent[]
  dayCycles: number
  pendingAction?: 'buy' | 'sell'
  actionLocked: boolean
  notice: string
}

