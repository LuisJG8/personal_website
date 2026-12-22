const pages = new Set(['/', '/blog/', '/experience/', '/talks/', '/projects/', '/projects/galton-board/'])
const encoder = new TextEncoder()

function classify(agent) {
  if (/gptbot|chatgpt|oai-search|claude|anthropic|perplexity|google-extended|bytespider|amazonbot/i.test(agent)) return 'AI'
  if (/feedly|rss|feedfetcher|feedbin|inoreader/i.test(agent)) return 'Feed readers'
  if (/googlebot|bingbot|duckduckbot|baiduspider|yandexbot|applebot/i.test(agent)) return 'Search'
  if (/bot|crawler|spider|preview|headless|curl|wget|python|facebookexternalhit/i.test(agent)) return 'Other'
  return 'People'
}

// D1 serializes the upsert. At most 12 samples and one overflow flag per
// minute, even across concurrent requests and different edge locations.
const append = `
  INSERT INTO minutes(slot, minute, events)
  SELECT (unixepoch()/60)%30, unixepoch()/60, json_array(json(?1))
  WHERE NOT EXISTS (SELECT 1 FROM snapshots WHERE id = 1 AND day = unixepoch()/86400 AND used >= 2000)
  ON CONFLICT(slot) DO UPDATE SET
    minute = excluded.minute,
    events = CASE
      WHEN excluded.minute > minutes.minute THEN excluded.events
      WHEN json_array_length(minutes.events) < 12 THEN json_insert(minutes.events, '$[#]', json(?1))
      ELSE minutes.events END,
    overflow = excluded.minute = minutes.minute AND json_array_length(minutes.events) >= 12
  WHERE excluded.minute > minutes.minute OR (excluded.minute = minutes.minute AND minutes.overflow = 0)
`

async function record(request, env, path, local) {
  const h = request.headers
  const ip = h.get('cf-connecting-ip') || (local && 'localhost')
  const agent = h.get('user-agent')
  if (!ip || !agent || h.get('dnt') === '1' || h.get('sec-gpc') === '1' ||
      /prefetch/i.test([h.get('purpose'), h.get('sec-purpose')].join(' '))) return

  const country = request.cf?.country
  const day = Math.floor(Date.now() / 86400000)
  const secret = local ? 'local-preview' : env.VISITOR_KEY
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode([day, ip, agent].join('\n')))
  const id = btoa(String.fromCharCode(...new Uint8Array(digest, 0, 12)))
  const event = { id, path, kind: classify(agent), country: /^[A-Z]{2}$/.test(country) ? country : 'XX' }
  await env.DB.prepare(append).bind(JSON.stringify(event)).run()
}

function group() {
  return { total: 0, countries: {}, pages: {} }
}

function summarize(rows) {
  const people = group()
  const robots = group()
  const types = {}
  const seen = new Set()
  const reads = new Set()
  for (const row of rows) {
    for (const { id, path, country, kind } of JSON.parse(row.events)) {
      const bucket = kind === 'People' ? people : robots
      if (!seen.has(id)) {
        seen.add(id)
        bucket.total++
        bucket.countries[country] = (bucket.countries[country] || 0) + 1
        if (bucket === robots) types[kind] = (types[kind] || 0) + 1
      }
      if (!reads.has(id + path)) {
        reads.add(id + path)
        bucket.pages[path] = (bucket.pages[path] || 0) + 1
      }
    }
  }
  return { people, robots, types, sampled: rows.some(row => row.overflow) }
}

function unavailable() {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}

async function snapshot(db, cache, url, ctx) {
  const cached = await cache.match(url)
  if (cached) return cached

  // Charge only cache misses. Refused requests cannot increment the counter.
  const allowed = await db.prepare(`
    INSERT INTO snapshots(id, day, used) VALUES (1, unixepoch()/86400, 1)
    ON CONFLICT(id) DO UPDATE SET day = excluded.day,
      used = CASE WHEN excluded.day > snapshots.day THEN 1 ELSE snapshots.used + 1 END
    WHERE excluded.day > snapshots.day OR (excluded.day = snapshots.day AND snapshots.used < 2000)
    RETURNING used`).first()
  if (!allowed) return unavailable()

  const { results } = await db.prepare(`
    SELECT events, overflow FROM minutes WHERE minute > unixepoch()/60 - 30
    ORDER BY minute DESC`).all()
  const response = Response.json(summarize(results), {
    headers: { 'Cache-Control': 'public, max-age=45, must-revalidate' },
  })
  ctx.waitUntil(cache.put(url, response.clone()).catch(() => {}))
  return response
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    const local = env.MODE === 'local' && ['localhost', '127.0.0.1'].includes(url.hostname)
    const portfolio = url.hostname === 'www.luis-gonzalez.dev' || url.hostname === 'luis-gonzalez.dev'
    const enabled = local || (env.MODE === 'enabled' && portfolio && env.VISITOR_KEY?.length >= 32)
    if (url.pathname === '/api/visitors') {
      if (!enabled || request.method !== 'GET' || url.search) return unavailable()
      return snapshot(env.DB, caches.default, url.origin + url.pathname, ctx).catch(unavailable)
    }

    if (!local) ctx.passThroughOnException()
    const path = url.pathname
    if (local) url.host = '127.0.0.1:4321'
    const response = await fetch(local ? new Request(url, request) : request)
    if (!enabled || request.method !== 'GET' || !pages.has(path) ||
        response.status !== 200 || !response.headers.get('content-type')?.includes('text/html')) return response

    ctx.waitUntil(record(request, env, path, local).catch(() => {}))
    if (path !== '/') return response
    // Only proxied homepages activate the client. GitHub Pages stays standalone.
    return new HTMLRewriter().on('#visitors', {
      element(element) { element.setAttribute('data-active', '') },
    }).transform(response)
  },

  async scheduled(_event, env) {
    if (env.MODE === 'enabled') {
      await env.DB.prepare('DELETE FROM minutes WHERE minute <= unixepoch()/60 - 30').run()
    }
  },
}
