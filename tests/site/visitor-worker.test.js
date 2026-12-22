import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import worker from '../../visitors-worker/index.js'

let sql, env, time, cache

beforeEach(() => {
  sql = new DatabaseSync(':memory:')
  time = Date.UTC(2026, 10, 2, 12) / 1000
  sql.function('unixepoch', () => BigInt(time))
  sql.exec(readFileSync('visitors-worker/migrations/0001_visitors.sql', 'utf8'))
  // Execute the Worker's actual statements, including conflicts and RETURNING.
  const DB = {
    prepare(query) {
      const stmt = sql.prepare(query)
      let values = []
      return {
        bind(...args) { values = args; return this },
        run: async () => stmt.run(...values),
        first: async () => stmt.get(...values),
        all: async () => ({ results: stmt.all(...values) }),
      }
    },
  }
  env = { MODE: 'enabled', VISITOR_KEY: 'K'.repeat(32), DB }
  cache = { match: vi.fn(), put: vi.fn(async () => {}) }
  vi.stubGlobal('caches', { default: cache })
  vi.stubGlobal('fetch', async () => new Response('Site', { headers: { 'Content-Type': 'text/html' } }))
})

afterEach(() => {
  sql.close()
  vi.unstubAllGlobals()
})

async function visit(path = '/projects/', agent = 'Mozilla', headers = {}, method = 'GET', host = 'www.luis-gonzalez.dev') {
  const request = new Request('https://' + host + path, {
    method, headers: { 'User-Agent': agent, 'cf-connecting-ip': '192.0.2.1', ...headers },
  })
  request.cf = { country: 'US' }
  const tasks = []
  const result = await worker.fetch(request, env, {
    waitUntil: task => tasks.push(task),
    passThroughOnException() {},
  })
  await Promise.all(tasks)
  return result
}

const api = '/api/visitors'
const snapshot = async () => (await visit(api)).json()

test('recognizes the www homepage and rejects lookalike domains', async () => {
  const setAttribute = vi.fn()
  vi.stubGlobal('HTMLRewriter', class {
    on(selector, handler) {
      expect(selector).toBe('#visitors')
      handler.element({ setAttribute })
      return this
    }
    transform(response) { return response }
  })
  await visit('/')
  expect(setAttribute).toHaveBeenCalledWith('data-active', '')
  expect((await snapshot()).people.pages).toEqual({ '/': 1 })
  expect((await visit(api, 'Mozilla', {}, 'GET', 'luis-gonzalez.dev')).status).toBe(200)
  expect((await visit(api, 'Mozilla', {}, 'GET', 'www.luis-gonzalez.dev.example.com')).status).toBe(204)
})

test('deduplicates visits per page, classifies robots and only publishes aggregates', async () => {
  await visit('/projects/?private=1')
  await visit()
  await visit('/blog/')
  for (const agent of ['GPTBot', 'Googlebot', 'Feedly', 'curl']) await visit('/talks/', agent)
  const data = await snapshot()
  expect(data.people).toEqual({ total: 1, countries: { US: 1 }, pages: { '/projects/': 1, '/blog/': 1 } })
  expect(data.robots.total).toBe(4)
  expect(data.types).toEqual({ AI: 1, Search: 1, 'Feed readers': 1, Other: 1 })
  const { events } = sql.prepare('SELECT events FROM minutes').get()
  expect(events).not.toMatch(/Mozilla|192\.0\.2\.1|private|Googlebot/)
  expect(JSON.stringify(data)).not.toContain(JSON.parse(events)[0].id)
})

test('ignores opt-outs, prefetches, non-GET requests and unknown pages', async () => {
  for (const headers of [{ DNT: '1' }, { 'Sec-GPC': '1' }, { 'Sec-Purpose': 'prefetch' }]) {
    await visit('/blog/', 'Mozilla', headers)
  }
  await visit('/favicon.svg')
  await visit('/blog/', 'Mozilla', {}, 'HEAD')
  expect((await snapshot()).people.total).toBe(0)
})

test('only keeps 30 minute slots and clears old events and the overflow marker on reuse', async () => {
  await Promise.all(Array.from({ length: 30 }, (_, i) => visit('/blog/', 'Test' + i)))
  expect(await snapshot()).toMatchObject({ sampled: true, people: { total: 12 } })
  time += 29 * 60
  expect((await snapshot()).people.total).toBe(12)
  time += 60
  expect((await snapshot()).people.total).toBe(0)
  await visit()
  expect(await snapshot()).toMatchObject({ sampled: false, people: { total: 1 } })
  time += 30 * 60
  await worker.scheduled({}, env)
  expect(sql.prepare('SELECT count(*) n FROM minutes').get().n).toBe(0)
})

test('caps cache misses and collection atomically until UTC rollover', async () => {
  sql.exec('INSERT INTO snapshots VALUES (1, unixepoch()/86400, 1999)')
  const responses = await Promise.all([visit(api), visit(api), visit(api)])
  expect(responses.map(r => r.status).sort()).toEqual([200, 204, 204])
  await visit()
  expect(sql.prepare('SELECT used FROM snapshots').get().used).toBe(2000)
  expect(sql.prepare('SELECT count(*) n FROM minutes').get().n).toBe(0)
  time += 86400
  await visit()
  expect((await snapshot()).people.total).toBe(1)
  expect(sql.prepare('SELECT used FROM snapshots').get().used).toBe(1)
})

test('cache hits do not touch D1 and errors never take down a page', async () => {
  env.DB.prepare = vi.fn(() => { throw new Error('D1 unavailable') })
  cache.match.mockResolvedValueOnce(Response.json({ cached: true }))
  expect(await snapshot()).toEqual({ cached: true })
  expect(env.DB.prepare).not.toHaveBeenCalled()
  expect((await visit(api)).status).toBe(204)
  expect(await (await visit()).text()).toBe('Site')
})

test('unverified production, missing secrets and malformed API requests do no work', async () => {
  await visit(api + '?cache=bust')
  await visit(api, 'Mozilla', {}, 'POST')
  for (const mode of ['off', 'local', 'enabled']) {
    env.MODE = mode
    env.VISITOR_KEY = ''
    await visit()
    expect((await visit(api)).status).toBe(204)
  }
  expect(cache.match).not.toHaveBeenCalled()
  expect(sql.prepare('SELECT count(*) n FROM minutes').get().n).toBe(0)
})
