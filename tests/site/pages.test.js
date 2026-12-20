import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { page } from './page.js'

const routes = ['/', '/blog/', '/experience/', '/talks/', '/projects/']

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

test('Home exposes the portrait, bio links and four named social profiles', () => {
  const { $, all } = page('/')
  expect($('.bio-portrait img').alt).toContain('Luis Gonzalez')
  expect(all('#about a').map(a => a.hostname)).toEqual(['developers.openai.com', 'usergroups.databricks.com'])
  expect(all('.social-links a').map(a => a.ariaLabel)).toEqual(['GitHub', 'LinkedIn', 'X', 'YouTube'])
})

test('Blog links the profile card to the correct Medium author', () => {
  const { $ } = page('/blog/')
  expect($('.blog-profile').href).toBe('https://medium.com/@luisjorgegonzalez828')
  expect($('.blog-profile').target).toBe('_blank')
  expect($('#medium-profile-title').textContent).toBe('Luis Gonzalez on Medium')
})

test('Experience keeps the current role first and distinct historical roles', () => {
  const { $, all } = page('/experience/')
  expect($('.experience-entry-current .experience-company').textContent).toBe('Royal Caribbean Group')
  expect(all('.experience-role').map(el => el.textContent)).toEqual([
    'Data Engineer', 'Open Source Developer', 'Software Engineer', 'Data Engineer', 'Information Technology Support',
  ])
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
  expect([...card.querySelectorAll('li')].map(el => el.textContent.trim())).toEqual(['React', 'TypeScript', 'Tauri'])
})

test('Projects has the BetterBite image and loads no standalone board scripts', () => {
  const { $, all } = page('/projects/')
  expect($('img[src="/images/projects/betterbite.jpg"]')).toBeTruthy()
  expect($('canvas, [data-galton-embed], #galton-board')).toBeNull()
  const lab = page('/projects/galton-board/')
  expect(lab.$('#root')).toBeTruthy()
  const script = lab.$('script[type=module]').src
  expect(existsSync('dist' + new URL(script).pathname)).toBe(true)
  expect(all('script').map(el => el.src)).not.toContain(script)
})
