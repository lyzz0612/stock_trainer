import assert from 'node:assert/strict'
import test from 'node:test'
import worker from './index.ts'

type StoredObject = { body: string; httpMetadata?: { contentEncoding?: string } }

function createBucket(objects: Record<string, StoredObject>) {
  return {
    async get(key: string) {
      const object = objects[key]
      if (!object) return null
      return {
        body: object.body,
        httpMetadata: object.httpMetadata,
        async text() { return object.body },
      }
    },
  } as unknown as R2Bucket
}

const manifest = {
  releaseId: 'r1',
  interval: '5m',
  symbols: [{ symbol: '600000', exchange: 'SH', first_date: '2025-01-02', last_date: '2025-01-06', complete_days: 3, complete_dates: ['2025-01-02', '2025-01-03', '2025-01-06'], bar_count: 2 }],
  shards: [{ symbol: '600000', from: '2025-01-02', to: '2025-01-06', key: 'releases/r1/bars/600000/2025/01.json.gz', bar_count: 2 }],
}

const bucket = createBucket({
  'manifests/current.json': { body: JSON.stringify({ releaseId: 'r1' }) },
  'releases/r1/manifest.json': { body: JSON.stringify(manifest) },
  'releases/r1/bars/600000/2025/01.json.gz': { body: JSON.stringify({ symbol: '600000', interval: '5m', bars: [['2025-01-02T09:35:00+08:00', 10, 10.2, 9.9, 10.1, 1000], ['2025-01-06T09:35:00+08:00', 10.1, 10.3, 10, 10.2, 1200]] }) },
})

const env = { DATA: bucket, APP_TOKEN: 'test-token', RELEASE_PREFIX: 'releases' }

function request(path: string, token = 'test-token') {
  return new Request(`https://api.example.test${path}`, { headers: { 'X-App-Token': token } })
}

test('rejects requests without app token', async () => {
  const response = await worker.fetch(request('/v1/health', 'bad'), env)
  assert.equal(response.status, 401)
})

test('reads the current manifest and bars from R2', async () => {
  const manifestResponse = await worker.fetch(request('/v1/manifest'), env)
  assert.equal(manifestResponse.status, 200)
  assert.equal((await manifestResponse.json() as { releaseId: string }).releaseId, 'r1')

  const barsResponse = await worker.fetch(request('/v1/bars?symbol=600000&from=2025-01-02&to=2025-01-06'), env)
  assert.equal(barsResponse.status, 200)
  assert.equal((await barsResponse.json() as { bars: unknown[] }).bars.length, 2)
})

test('training samples use complete trading dates, not calendar subtraction', async () => {
  const response = await worker.fetch(request('/v1/training-sample?days=2&seed=fixed'), env)
  const result = await response.json() as { dates: string[]; from: string; to: string }
  assert.equal(response.status, 200)
  assert.equal(result.dates.length, 2)
  assert.equal(result.from, result.dates[0])
  assert.equal(result.to, result.dates[1])
  assert.ok(result.dates[1] === '2025-01-03' || result.dates[1] === '2025-01-06')
})
