import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const origin = 'https://www.luis-gonzalez.dev'
const pages = ['/', '/blog/', '/experience/', '/talks/', '/projects/', '/projects/galton-board/']
const api = '/api/visitors'

export function verifyRoutes(response) {
  const routes = (response.result ?? response).filter(route => route.script === 'portfolio-visitors')
  const expected = [...pages, api].map(path => origin + path).sort()
  assert.deepEqual(routes.map(route => route.pattern).sort(), expected, 'Unexpected or missing visitor routes')
  for (const route of routes) {
    assert.equal(route.request_limit_fail_open, true, 'Fail open required on ' + route.pattern)
  }
}

function checkCounts(counts, validKey, total) {
  assert.ok(counts && typeof counts === 'object' && !Array.isArray(counts))
  let sum = 0
  for (const [key, count] of Object.entries(counts)) {
    assert.ok(validKey(key), 'Unexpected aggregate key')
    assert.ok(Number.isSafeInteger(count) && count > 0 && count <= total)
    sum += count
  }
  return sum
}

export async function verifyLive(request = fetch) {
  async function get(path) {
    const response = await request(origin + path, {
      headers: { DNT: '1' },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    assert.equal(response.status, 200, 'Unexpected status for ' + path)
    return response
  }

  for (const path of pages) {
    const response = await get(path)
    assert.match(response.headers.get('content-type') || '', /^text\/html/i)
    // Multiple enforced policies combine restrictively. Within one, the first directive wins.
    const policies = response.headers.get('content-security-policy') || ''
    const protectedFrame = policies.split(',').some(policy => {
      const directive = policy.split(';').map(s => s.trim()).find(s => /^frame-ancestors\b/i.test(s))
      return /^frame-ancestors\s+'(?:self|none)'$/i.test(directive || '')
    })
    assert.ok(protectedFrame, 'Missing restrictive frame-ancestors header on ' + path)
    const html = await response.text()
    const panel = html.match(/<section\b[^>]*\bid="visitors"[^>]*>/)?.[0]
    if (path === '/') {
      assert.match(panel || '', /\bdata-active\b/, 'Worker did not activate the homepage panel')
    } else {
      assert.equal(panel, undefined, 'Unexpected panel on ' + path)
    }
  }

  const snapshot = await (await get(api)).json()
  assert.deepEqual(Object.keys(snapshot).sort(), ['people', 'robots', 'sampled', 'types'])
  assert.equal(typeof snapshot.sampled, 'boolean')
  const kinds = ['AI', 'Search', 'Feed readers', 'Other']
  const robots = snapshot.robots.total
  assert.equal(checkCounts(snapshot.types, kind => kinds.includes(kind), robots), robots)
  for (const group of [snapshot.people, snapshot.robots]) {
    assert.deepEqual(Object.keys(group).sort(), ['countries', 'pages', 'total'])
    assert.ok(Number.isSafeInteger(group.total) && group.total >= 0)
    checkCounts(group.pages, page => pages.includes(page), group.total)
    assert.equal(checkCounts(group.countries, code => /^[A-Z]{2}$/.test(code), group.total), group.total)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2]) {
    verifyRoutes(JSON.parse(readFileSync(process.argv[2], 'utf8')))
    console.log('Verified seven exact fail-open routes.')
  }
  await verifyLive()
  console.log('Verified six public pages, homepage activation and aggregate visitor API.')
}
