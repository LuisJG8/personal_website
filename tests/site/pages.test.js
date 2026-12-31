import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { page } from './page.js'

const routes = ['/', '/blog/', '/experience/', '/talks/', '/projects/']

test.each([...routes, '/projects/galton-board/'])('%s keeps the page CSP and leaves framing to HTTP', path => {
  const { $ } = page(path)
  const policy = $('meta[http-equiv="Content-Security-Policy"]').content
  expect(policy).not.toMatch(/frame-ancestors/i)
  expect(policy.split(/;\s*/)).toEqual(expect.arrayContaining([
    "script-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
  ]))
})

test.each([...routes, '/projects/galton-board/'])('%s declares dark mode without a theme switcher', path => {
  const { $ } = page(path)
  expect($('meta[name="color-scheme"]').content).toBe('dark')
  expect($('#theme-toggle, #theme-icon-moon, #theme-icon-sun')).toBeNull()
})

test.each(routes)('%s keeps the shared layout, current link and working assets', path => {
  const { document, $, all } = page(path)
  expect(document.title).toContain('Luis Gonzalez')
  expect($('meta[name="description"]').content).toBeTruthy()
  expect(all('main h1')).toHaveLength(1)
  expect($($('.skip-link').hash)).toBe($('main'))
  expect(all('#primary-links a').map(a => a.pathname)).toEqual(routes)
  expect($('#primary-links a[href="/"]').textContent).toBe('About')
  expect(all('a[aria-current="page"]').map(a => a.pathname)).toEqual([path])
  expect($('script[type="module"][src]')).toBeTruthy()
  expect($('script:not([src])')).toBeNull()
  for (const asset of all('img[src], script[src], link[rel="stylesheet"]')) {
    const url = new URL(asset.src || asset.href)
    if (url.origin === document.location.origin) {
      expect(existsSync('dist' + url.pathname), url.pathname).toBe(true)
    }
  }
})

test.each(routes)('%s serves its critical assets locally and preloads the font', path => {
  const { document, $, all } = page(path)
  const font = $('link[rel="preload"][as="font"]')
  expect(font.hasAttribute('crossorigin')).toBe(true)
  expect(existsSync('dist' + new URL(font.href).pathname)).toBe(true)
  for (const asset of all('img[src], script[src], link[rel="stylesheet"], link[rel="preload"]')) {
    expect(new URL(asset.src || asset.href).origin).toBe(document.location.origin)
  }
})

test('About and event scripts stay off unrelated pages', () => {
  const scripts = path => page(path).all('script[type="module"][src]').map(script => script.src)
  const shared = scripts('/blog/')
  const board = scripts('/projects/galton-board/')
  expect(board.length).toBeGreaterThan(0)
  expect(scripts('/projects/')).toEqual(shared)
  const specific = path => scripts(path).filter(src => !shared.includes(src))
  const experience = specific('/experience/')
  expect(experience).toHaveLength(1)
  for (const path of routes.filter(path => path !== '/experience/')) {
    expect(scripts(path)).not.toContain(experience[0])
  }
  const home = specific('/')
  const events = specific('/talks/')
  expect(home.length).toBeGreaterThan(0)
  expect(events.length).toBeGreaterThan(0)
  expect(events.some(src => home.includes(src))).toBe(false)
})

test.each([
  ['/', '.bio-portrait img', 1],
  ['/experience/', 'img[src$="doeren-mayhew.jpg"]', 1],
  ['/projects/', '.project-feature > img', 1],
  ['/talks/', '.event-card > img[src$=".jpg"], .event-card > img[src$=".png"]', 5],
])('%s includes working responsive variants alongside the originals', (path, selector, count) => {
  const images = page(path).all(selector)
  expect(images).toHaveLength(count)
  for (const image of images) {
    expect(image.sizes).toBeTruthy()
    expect(image.getAttribute('src')).toMatch(/^\/images\//)
    const candidates = image.srcset.split(',')
    expect(candidates.length).toBeGreaterThan(1)
    for (const candidate of candidates) {
      const [src, width] = candidate.trim().split(/\s+/)
      expect(width).toMatch(/^\d+w$/)
      expect(existsSync('dist' + src), src).toBe(true)
    }
  }
})

test('About exposes the portrait, bio links and four named social profiles', () => {
  const { $, all } = page('/')
  expect($('.bio-portrait img').alt).toContain('Luis Gonzalez')
  expect(all('#about a').map(a => a.hostname)).toEqual(['developers.openai.com', 'usergroups.databricks.com'])
  expect(all('.social-links a').map(a => a.ariaLabel)).toEqual(['GitHub', 'LinkedIn', 'X', 'YouTube'])
})

test('Writing keeps the existing blog URL and links to the public Substack publication', () => {
  const { $, document } = page('/blog/')
  expect($('#primary-links a[aria-current="page"]').textContent).toBe('Writing')
  expect(document.title).toBe('Writing | Luis Gonzalez')
  expect($('main h1').textContent).toBe('Writing')
  expect($('.blog-profile').href).toBe('https://luisgonzalez146648.substack.com/')
  expect($('.blog-profile').target).toBe('_blank')
  expect($('#substack-title').textContent).toBe('Luis Gonzalez on Substack')
  expect($('#substack-action').textContent).toContain('Read on Substack')
  expect($('meta[name="description"]').content).toContain('Substack')
})

test('Experience keeps the current role first and both Boats Group positions in order', () => {
  const { $, all } = page('/experience/')
  expect($('.experience-entry-current .experience-company').textContent).toBe('Royal Caribbean Group')
  expect(all('.experience-role').map(el => el.textContent)).toEqual([
    'Data Engineer', 'Open Source Developer', 'Data Engineer', 'Data Engineer', 'Information Technology Support',
  ])
  const boats = all('.experience-entry').filter(entry => entry.querySelector('.experience-company').textContent === 'Boats Group')
  expect(boats.map(entry => entry.querySelector('.experience-meta').textContent)).toEqual(['Full-time', 'Internship'])
})

test('Career milestones link chronologically to the corresponding roles', () => {
  const { $, all } = page('/experience/')
  const entries = all('.experience-entry').reverse()
  const links = all('.career-chart a')
  expect(links.map(link => $(link.hash))).toEqual(entries)
  expect(links.map(link => link.querySelector('time').dateTime)).toEqual([
    '2024-10', '2025-06', '2025-09', '2026-02', '2026-08',
  ])
  for (const link of links) {
    expect(link.textContent).toContain($(link.hash).querySelector('.experience-company').textContent)
  }
})

test('Experience plots months worked at each start date, excluding gaps and duplicate months', () => {
  const { $, all } = page('/experience/')
  expect($('.career-chart .axis-title').textContent).toBe('Years of experience')
  expect(all('.career-chart .tick').map(tick => tick.textContent)).toEqual(['0', '0.5', '1', '1.5'])
  const months = [0, 4, 7, 12, 18]
  const links = all('.career-chart a')
  expect(links).toHaveLength(months.length)
  links.forEach((link, i) => {
    expect(link.textContent).toContain(`${months[i]} months of experience at start`)
    expect(Number(link.style.getPropertyValue('--level'))).toBeCloseTo(1 - months[i] / 18)
  })
})

test('Projects omits the GitHub ETL listing, link and metadata', () => {
  const { $, document } = page('/projects/')
  expect(document.body.textContent).not.toContain('GitHub ETL')
  expect($('a[href="https://github.com/LuisJG8/github_etl"]')).toBeNull()
  expect($('meta[name="description"]').content).not.toContain('GitHub ETL')
})

test('BetterBite renders its technologies and repository', () => {
  const { all } = page('/projects/')
  const card = all('.project-feature').find(el => el.querySelector('h2').textContent === 'BetterBite')
  const link = card.querySelector('.project-action')
  expect(link.href).toBe('https://github.com/LuisJG8/BetterBite')
  expect(link.ariaLabel).toContain('BetterBite')
  expect(link.relList.contains('noopener')).toBe(true)
  const badges = [...card.querySelectorAll('.project-tech-tag')]
  expect(badges.map(el => el.textContent.trim())).toEqual(['React', 'TypeScript', 'Rust'])
  const rustLogo = badges[2].querySelector('img')
  expect(rustLogo.getAttribute('src')).toBe('/images/technologies/rust.svg')
  expect(rustLogo.getAttribute('alt')).toBe('')
})

test('Projects omits both demos while the standalone Galton board remains available', () => {
  const { $, all } = page('/projects/')
  expect($('img[src="/images/projects/betterbite.jpg"]')).toBeTruthy()
  expect($('[data-galton-embed], .dinosaur-plot, [data-points]')).toBeNull()
  expect(all('main button').map(el => el.textContent.trim())).not.toContain('Plot')
  const lab = page('/projects/galton-board/')
  expect(lab.$('#root [data-galton-embed] [data-galton-canvas]')).toBeTruthy()
  expect(lab.$('[data-galton-embed] button')).toBeNull()
})
