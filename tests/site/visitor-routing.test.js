import { expect, test } from 'vitest'
import { verifyLive, verifyRoutes } from '../../visitors-worker/verify-live.js'

const host = 'https://www.luis-gonzalez.dev'
const routes = ['/', '/experience/', '/blog/', '/projects/', '/projects/galton-board/', '/talks/', '/api/visitors']
  .map(path => ({ script: 'portfolio-visitors', pattern: host + path, request_limit_fail_open: true }))

test('requires exactly the intended fail-open routes without catching static assets', () => {
  verifyRoutes({ result: routes })
  expect(() => verifyRoutes(routes.slice(1))).toThrow()
  expect(() => verifyRoutes([...routes, { ...routes[0], pattern: host + '/*' }])).toThrow()
  expect(() => verifyRoutes([{ ...routes[0], request_limit_fail_open: false }, ...routes.slice(1)])).toThrow()
})

const empty = { total: 0, countries: {}, pages: {} }
const snapshot = { people: empty, robots: empty, types: {}, sampled: false }

function fixture({ marker = 'data-active=""', data = snapshot, status = 200, policy = "frame-ancestors 'self'" } = {}) {
  return async (url, options) => {
    expect(options.headers.DNT).toBe('1')
    expect(options.redirect).toBe('error')
    if (url.endsWith('/api/visitors')) return status === 204 ? new Response(null, { status }) : Response.json(data)
    const home = '<section id="visitors" ' + marker + '></section>'
    const headers = new Headers({ 'Content-Type': 'text/html' })
    if (policy) headers.set('Content-Security-Policy', policy)
    return new Response(url === host + '/' ? home : '', { headers })
  }
}

test('accepts an empty dashboard and opts out of analytics on every check', async () => {
  await verifyLive(fixture())
})

test('requires an enforced framing policy on every HTML route, including Galton Lab', async () => {
  await verifyLive(fixture({ policy: "default-src 'self', frame-ancestors 'self';" }))
  await verifyLive(fixture({ policy: "frame-ancestors 'none'" }))
  for (const policy of ['', "default-src 'self'", "frame-ancestors 'self' https:"]) {
    const request = fixture()
    const unprotected = fixture({ policy })
    await expect(verifyLive((url, options) =>
      (url.endsWith('/galton-board/') ? unprotected : request)(url, options)
    )).rejects.toThrow(/frame-ancestors/)
  }
})

test('detects a bypassed Worker, exhausted budget or exposed event data', async () => {
  await expect(verifyLive(fixture({ marker: '' }))).rejects.toThrow(/activate/)
  await expect(verifyLive(fixture({ status: 204 }))).rejects.toThrow(/status/)
  await expect(verifyLive(fixture({ data: { ...snapshot, events: [] } }))).rejects.toThrow()
})

test('checks nonempty counts, allowed labels and robot breakdowns', async () => {
  const robots = { total: 1, countries: { US: 1 }, pages: { '/': 1, '/blog/': 1 } }
  const data = { ...snapshot, robots, types: { Search: 1 } }
  await verifyLive(fixture({ data }))
  await expect(verifyLive(fixture({ data: { ...data, types: {} } }))).rejects.toThrow()
  await expect(verifyLive(fixture({ data: { ...data, types: { unexpected: 1 } } }))).rejects.toThrow()
  const invalid = { ...robots, pages: { '/': 'anything' } }
  await expect(verifyLive(fixture({ data: { ...data, robots: invalid } }))).rejects.toThrow()
})
