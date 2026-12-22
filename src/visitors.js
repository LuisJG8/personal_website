const labels = {
  '/': 'Home',
  '/blog/': 'Writing',
  '/experience/': 'Experience',
  '/projects/': 'Projects',
  '/projects/galton-board/': 'Galton Board',
  '/talks/': 'Speaking & Events',
}

function rank(list, counts, label, links = false) {
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3)
  // Avoid disturbing keyboard focus when the snapshot hasn't changed.
  const key = JSON.stringify(top)
  if (list.dataset.ranking === key || list.contains(document.activeElement)) return
  list.dataset.ranking = key
  const items = top.map(([key, count]) => {
    const item = document.createElement('li')
    const name = document.createElement(links ? 'a' : 'span')
    if (links && Object.hasOwn(labels, key)) name.href = key
    name.textContent = label(key)
    const value = document.createElement('b')
    value.textContent = count
    item.append(name, value)
    return item
  })
  if (!items.length) {
    const empty = document.createElement('li')
    empty.textContent = 'No recent visits'
    items.push(empty)
  }
  list.replaceChildren(...items)
}

function drawMap(section, paths, countryName) {
  const svg = section.querySelector('svg')
  const legend = section.querySelector('.legend')
  const country = section.querySelector('.country')
  const dots = new Map()
  for (const [code, d] of Object.entries(paths)) {
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', d)
    dots.set(code, path)
    svg.append(path)
  }
  function caption(path) {
    const label = path?.getAttribute('aria-label')
    legend.hidden = Boolean(label)
    country.hidden = !label
    country.textContent = label || ''
  }
  // Keep the label stable across the small gaps between a country's dots.
  svg.addEventListener('pointerover', event => {
    if (event.target !== svg) caption(event.target)
  })
  svg.addEventListener('pointerleave', () => caption(svg.querySelector(':focus')))
  svg.addEventListener('focusin', event => caption(event.target))
  svg.addEventListener('focusout', () => caption(null))
  return (people, robots) => {
    for (const [code, path] of dots) {
      const p = people[code] || 0
      const r = robots[code] || 0
      if (!p && !r) {
        path.removeAttribute('tabindex')
        path.removeAttribute('aria-label')
        path.removeAttribute('class')
        continue
      }
      path.setAttribute('class', p && r ? 'both' : p ? 'people' : 'robots')
      path.setAttribute('tabindex', '0')
      path.setAttribute('aria-label', countryName(code) + ' · ' + p + (p === 1 ? ' person' : ' people') + ' · ' + r + (r === 1 ? ' robot' : ' robots'))
    }
    caption(svg.querySelector('[tabindex]:hover, [tabindex]:focus'))
  }
}

export function watchVisitors(section) {
  const panel = section.querySelector('.dashboard')
  let visible = false
  let timer
  let busy = false
  let next = 0
  let map
  let names
  const country = code => code === 'XX' ? 'Unknown' : names?.of(code) || code

  function schedule() {
    clearTimeout(timer)
    if (busy || !visible || document.hidden) return
    timer = setTimeout(refresh, Math.max(0, next - Date.now()))
  }

  async function refresh() {
    busy = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)
    try {
      const response = await fetch('/api/visitors', { signal: controller.signal, credentials: 'omit' })
      if (response.status !== 200) throw new Error('No snapshot')
      const { people, robots, types, sampled } = await response.json()
      if (!map) {
        if (Intl.DisplayNames) names = new Intl.DisplayNames('en', { type: 'region' })
        map = drawMap(section, (await import('./visitor-map.json')).default, country)
      }
      map(people.countries, robots.countries)
      for (const [kind, data] of [['people', people], ['robots', robots]]) {
        const stats = section.querySelector('.stats .' + kind)
        stats.querySelector('[data-total]').textContent = data.total
        const human = kind === 'people'
        rank(stats.querySelector('ul'), human ? people.countries : types, human ? country : key => key)
        rank(section.querySelector('.reading .' + kind + ' ol'), data.pages, path => labels[path], true)
      }
      section.querySelector('[data-sampled]').hidden = !sampled
      panel.hidden = false
      next = Date.now() + 60000
      busy = false
      schedule()
    } catch {
      // No automatic retries against an exhausted budget or an unavailable service.
      panel.hidden = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', schedule)
    } finally {
      clearTimeout(timeout)
    }
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    schedule()
  })
  document.addEventListener('visibilitychange', schedule)
  observer.observe(section)
}
