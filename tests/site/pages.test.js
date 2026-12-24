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

test('home and event scripts stay off unrelated pages', () => {
  const scripts = path => page(path).all('script[type="module"][src]').map(script => script.src)
  const shared = scripts('/blog/')
  const board = scripts('/projects/galton-board/')
  expect(board.length).toBeGreaterThan(0)
  const plot = scripts('/projects/').filter(src => !shared.includes(src) && !board.includes(src))
  expect(plot).toHaveLength(1)
  expect(scripts('/projects/').sort()).toEqual([...shared, ...board, ...plot].sort())
  for (const path of routes.filter(path => path !== '/projects/')) {
    expect(scripts(path)).not.toContain(plot[0])
  }
  expect(scripts('/experience/')).toEqual(shared)
  const specific = path => scripts(path).filter(src => !shared.includes(src))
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

test('Home exposes the portrait, bio links and four named social profiles', () => {
  const { $, all } = page('/')
  expect($('.bio-portrait img').alt).toContain('Luis Gonzalez')
  expect(all('#about a').map(a => a.hostname)).toEqual(['developers.openai.com', 'usergroups.databricks.com'])
  expect(all('.social-links a').map(a => a.ariaLabel)).toEqual(['GitHub', 'LinkedIn', 'X', 'YouTube'])
})

test('Writing keeps the existing blog URL and links to the correct Medium author', () => {
  const { $, document } = page('/blog/')
  expect($('#primary-links a[aria-current="page"]').textContent).toBe('Writing')
  expect(document.title).toBe('Writing | Luis Gonzalez')
  expect($('main h1').textContent).toBe('Writing')
  expect($('.blog-profile').href).toBe('https://medium.com/@luisjorgegonzalez828')
  expect($('.blog-profile').target).toBe('_blank')
  expect($('#medium-profile-title').textContent).toBe('Luis Gonzalez on Medium')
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

test('Projects keeps the compact Galton animation separate from the project listings', () => {
  const { $, all } = page('/projects/')
  expect($('img[src="/images/projects/betterbite.jpg"]')).toBeTruthy()
  expect(all('[data-galton-embed]')).toHaveLength(1)
  const board = $('main figure [data-galton-embed].compact')
  expect(board.closest('.project-feature, #projects')).toBeNull()
  expect(board.querySelector('[data-galton-canvas]')).toBeTruthy()
  expect(board.querySelector('button[data-galton-playback]')).toBeTruthy()
  expect(all('.project-feature h2').map(el => el.textContent)).not.toContain('Galton Board')
  const lab = page('/projects/galton-board/')
  expect(lab.$('#root [data-galton-embed]:not(.compact)')).toBeTruthy()
})
