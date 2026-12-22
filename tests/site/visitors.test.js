import { afterEach, expect, test, vi } from 'vitest'
import { interactivePage, page } from './page.js'
import { watchVisitors } from '../../src/visitors.js'

afterEach(() => vi.useRealTimers())

test('static homepage stays dormant and the panel is exclusive to Home', () => {
  const { $ } = page('/')
  expect($('#visitors .dashboard').hidden).toBe(true)
  expect($('#visitors[data-active]')).toBeNull()
  expect(page('/blog/').$('#visitors')).toBeNull()
})

test('loads on approach, pauses off screen or in a hidden tab, then stops on cutoff', async () => {
  const { window, document, $ } = interactivePage('/')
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
  expect($('.reading .people a').textContent).toBe('Home')
  expect($('.reading .robots li').textContent).toBe('No recent visits')
  expect($('[data-sampled]').hidden).toBe(false)
  $('svg .both').dispatchEvent(new window.Event('focusin', { bubbles: true }))
  expect($('.country').textContent).toBe('United States · 3 people · 1 robot')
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
