export interface Env {
  DATA: R2Bucket
  APP_TOKEN: string
  RELEASE_PREFIX?: string
  ALLOW_ORIGIN?: string
}

type StockMeta = {
  symbol: string
  name?: string
  exchange: string
  first_date: string
  last_date: string
  complete_days: number
  complete_dates?: string[]
  bar_count: number
}

type ShardMeta = {
  symbol: string
  from: string
  to: string
  key: string
  bar_count?: number
}

type DataManifest = {
  releaseId?: string
  interval: '5m'
  generatedAt?: string
  stockCount?: number
  availableDays?: number
  symbols: StockMeta[]
  shards: ShardMeta[]
}

type BarPayload = {
  symbol: string
  interval?: string
  bars: Array<Record<string, unknown> | [string, number, number, number, number, number, number?]>
}

const MAX_RANGE_DAYS = 31
const MAX_SHARDS = 6
const MAX_BARS = 20_000

function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...init.headers,
    },
  })
}

function error(code: string, message: string, status: number) {
  return json({ error: { code, message } }, { status })
}

function cors(response: Response, env: Env) {
  const headers = new Headers(response.headers)
  headers.set('access-control-allow-origin', env.ALLOW_ORIGIN || '*')
  headers.set('access-control-allow-headers', 'Content-Type, X-App-Token')
  headers.set('access-control-allow-methods', 'GET, OPTIONS')
  headers.set('access-control-max-age', '86400')
  return new Response(response.body, { status: response.status, headers })
}

function authorized(request: Request, env: Env) {
  const expected = env.APP_TOKEN?.trim()
  return Boolean(expected && request.headers.get('X-App-Token') === expected)
}

function dateValue(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

function daySpan(from: Date, to: Date) {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1
}

async function readJson<T>(bucket: R2Bucket, key: string): Promise<T | null> {
  const object = await bucket.get(key)
  if (!object) return null
  const encoding = object.httpMetadata?.contentEncoding
  if (encoding === 'gzip' && object.body) {
    const stream = object.body.pipeThrough(new DecompressionStream('gzip'))
    return JSON.parse(await new Response(stream).text()) as T
  }
  return JSON.parse(await object.text()) as T
}

async function resolveManifest(env: Env, version: string | null) {
  const prefix = env.RELEASE_PREFIX || 'releases'
  if (version && version !== 'latest') {
    return readJson<DataManifest>(env.DATA, `${prefix}/${version}/manifest.json`)
  }
  const pointer = await readJson<{ releaseId?: string; manifestKey?: string }>(env.DATA, 'manifests/current.json')
  if (!pointer) return null
  if (pointer.manifestKey) return readJson<DataManifest>(env.DATA, pointer.manifestKey)
  if (pointer.releaseId) return readJson<DataManifest>(env.DATA, `${prefix}/${pointer.releaseId}/manifest.json`)
  return pointer as unknown as DataManifest
}

function asBar(item: BarPayload['bars'][number]) {
  if (Array.isArray(item)) {
    return { timestamp: item[0], open: item[1], high: item[2], low: item[3], close: item[4], volume: item[5], amount: item[6] }
  }
  return item
}

async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 })
  if (request.method !== 'GET') return error('METHOD_NOT_ALLOWED', 'only GET is supported', 405)
  if (!authorized(request, env)) return error('UNAUTHORIZED', 'missing or invalid app token', 401)

  const url = new URL(request.url)
  const route = url.pathname.replace(/\/$/, '')
  if (route === '/v1/health') {
    return json({ ok: true, release: env.RELEASE_PREFIX || 'releases' }, { headers: { 'cache-control': 'no-store' } })
  }

  const manifest = await resolveManifest(env, url.searchParams.get('version'))
  if (!manifest) return error('DATA_NOT_READY', 'no current data manifest is available', 503)

  if (route === '/v1/manifest') {
    return json(manifest, { headers: { 'cache-control': 'public, max-age=60' } })
  }

  if (route === '/v1/stocks') {
    const search = (url.searchParams.get('search') || '').toLowerCase()
    const minDays = Number(url.searchParams.get('min_days') || 0)
    const stocks = manifest.symbols.filter((stock) => stock.complete_days >= minDays && (!search || `${stock.symbol} ${stock.name || ''}`.toLowerCase().includes(search)))
    return json({ releaseId: manifest.releaseId, interval: manifest.interval, stocks }, { headers: { 'cache-control': 'public, max-age=300' } })
  }

  if (route === '/v1/bars') {
    const symbol = url.searchParams.get('symbol')
    const from = dateValue(url.searchParams.get('from'))
    const to = dateValue(url.searchParams.get('to'))
    if (!symbol || !from || !to || from > to) return error('INVALID_PARAMETER', 'symbol, from and to are required', 400)
    if (daySpan(from, to) > MAX_RANGE_DAYS) return error('INVALID_RANGE', `date range cannot exceed ${MAX_RANGE_DAYS} days`, 400)
    if (!manifest.symbols.some((stock) => stock.symbol === symbol)) return error('SYMBOL_NOT_FOUND', 'symbol is not in the current release', 404)
    const fromText = url.searchParams.get('from')!
    const toText = url.searchParams.get('to')!
    const shards = manifest.shards.filter((shard) => shard.symbol === symbol && shard.to >= fromText && shard.from <= toText)
    if (shards.length === 0) return error('DATA_NOT_READY', 'no shard covers the requested range', 404)
    if (shards.length > MAX_SHARDS) return error('INVALID_RANGE', 'too many shards requested', 400)
    const payloads = await Promise.all(shards.map((shard) => readJson<BarPayload>(env.DATA, shard.key)))
    const bars = payloads.flatMap((payload) => payload?.bars || []).map(asBar).filter((bar) => typeof bar.timestamp === 'string' && bar.timestamp.slice(0, 10) >= fromText && bar.timestamp.slice(0, 10) <= toText)
    if (bars.length > MAX_BARS) return error('INVALID_RANGE', `response cannot exceed ${MAX_BARS} bars`, 400)
    return json({ symbol, interval: manifest.interval, from: fromText, to: toText, bars }, { headers: { 'cache-control': 'public, max-age=3600' } })
  }

  if (route === '/v1/training-sample') {
    const days = Number(url.searchParams.get('days') || 20)
    if (!Number.isInteger(days) || days < 1 || days > 60) return error('INVALID_PARAMETER', 'days must be between 1 and 60', 400)
    const eligible = manifest.symbols.filter((stock) => (stock.complete_dates?.length ?? stock.complete_days) >= days)
    if (eligible.length === 0) return error('DATA_NOT_READY', 'no stock has enough complete days', 404)
    const seed = url.searchParams.get('seed') || crypto.randomUUID()
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed))
    const stockIndex = new DataView(hash).getUint32(0) % eligible.length
    const stock = eligible[stockIndex]
    const completeDates = stock.complete_dates?.length ? stock.complete_dates : [stock.last_date]
    const maxStart = completeDates.length - days
    const startIndex = maxStart > 0 ? new DataView(hash).getUint32(4) % (maxStart + 1) : 0
    return json({ symbol: stock.symbol, from: completeDates[startIndex], to: completeDates[startIndex + days - 1], dates: completeDates.slice(startIndex, startIndex + days), available: true, seed, releaseId: manifest.releaseId }, { headers: { 'cache-control': 'no-store' } })
  }

  return error('NOT_FOUND', 'route not found', 404)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return cors(await handle(request, env), env)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'unexpected worker error'
      return cors(error('INTERNAL_ERROR', message, 500), env)
    }
  },
}

