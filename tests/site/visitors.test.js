import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'
import { interactivePage, page } from './page.js'
import { watchVisitors } from '../../src/visitors.js'

afterEach(() => vi.useRealTimers())

test('static homepage stays dormant and the panel is exclusive to About', () => {
  const { $ } = page('/')
  expect($('#visitors .dashboard').hidden).toBe(true)
  expect($('#visitors[data-active]')).toBeNull()
  expect(page('/blog/').$('#visitors')).toBeNull()
})

test('the visitor legend stays visible on hover, keyboard focus and data refresh', async () => {
  const { window, document, $, all } = interactivePage('/')
  for (const link of all('link[rel="stylesheet"]')) {
    const style = document.createElement('style')
    style.textContent = readFileSync('dist' + link.getAttribute('href'), 'utf8')
    document.head.append(style)
  }
  vi.useFakeTimers()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) { this.observe = () => callback([{ isIntersecting: true }]) }
  })
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.stubGlobal('fetch', async () => Response.json({
    people: { total: 1, countries: { BR: 1 }, pages: {} },
    robots: { total: 0, countries: {}, pages: {} },
    types: {},
  }))
  watchVisitors($('#visitors'))
  await vi.advanceTimersByTimeAsync(1)
  await vi.dynamicImportSettled()
  const map = $('#visitors svg')
  const brazil = map.querySelector('[tabindex]')
  const checkLegend = () => {
    const legend = $('#visitors figcaption')
    expect(legend.hidden).toBe(false)
    expect(window.getComputedStyle(legend).display).toBe('flex')
    expect([...legend.children].map(item => item.textContent)).toEqual(['People', 'Robots', 'Both'])
  }
  checkLegend()
  brazil.dispatchEvent(new window.Event('pointerover', { bubbles: true }))
  checkLegend()
  brazil.focus()
  checkLegend()
  await vi.advanceTimersByTimeAsync(60000)
  checkLegend()
  map.dispatchEvent(new window.Event('pointerleave'))
  brazil.blur()
  checkLegend()
})

test('loads on approach, pauses off screen or in a hidden tab, then stops on cutoff', async () => {
  const { document, $ } = interactivePage('/')
  vi.useFakeTimers()
  let intersect
  const disconnect = vi.fn()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(fn) { intersect = value => fn([{ isIntersecting: value }]) }
    observe() {}
    disconnect = disconnect
  })
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const data = {
    people: { total: 4, countries: { US: 3, GB: 1 }, pages: { '/blog/': 2, '/': 3 } },
    robots: { total: 2, countries: { US: 1, JP: 1 }, pages: {} },
    types: { AI: 2 },
    sampled: true,
  }
  const fetch = vi.fn().mockResolvedValueOnce(Response.json(data))
    .mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetch)
  watchVisitors($('#visitors'))
  expect(fetch).not.toHaveBeenCalled()
  intersect(true)
  await vi.advanceTimersByTimeAsync(1)
  await vi.dynamicImportSettled()
  expect(fetch).toHaveBeenCalledTimes(1)
  expect($('.dashboard').hidden).toBe(false)
  expect($('.stats .people [data-total]').textContent).toBe('4')
  expect($('.reading .people a').textContent).toBe('About')
  expect($('.reading .people a').pathname).toBe('/')
  expect($('.reading .robots li').textContent).toBe('No recent visits')
  expect($('[data-sampled]').hidden).toBe(false)
  expect($('svg .both').getAttribute('aria-label')).toBe('United States · 3 people · 1 robot')
  intersect(false)
  await vi.advanceTimersByTimeAsync(61000)
  hidden.mockReturnValue(true)
  intersect(true)
  await vi.advanceTimersByTimeAsync(61000)
  expect(fetch).toHaveBeenCalledTimes(1)
  hidden.mockReturnValue(false)
  document.dispatchEvent(new window.Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(180000)
  expect(fetch).toHaveBeenCalledTimes(2)
  expect($('.dashboard').hidden).toBe(true)
  expect(disconnect).toHaveBeenCalled()
})
