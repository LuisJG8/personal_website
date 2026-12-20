import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { afterEach, vi } from 'vitest'

// Use the actual static output so changes to Astro markup reach the unit tests.
export function page(path) {
  const html = readFileSync(`dist${path}index.html`, 'utf8')
  const { window } = new JSDOM(html, { url: 'https://example.org' + path })
  const { document } = window
  const $ = selector => document.querySelector(selector)
  const all = selector => [...document.querySelectorAll(selector)]
  return { window, document, $, all }
}

export function interactivePage(path) {
  const view = page(path)
  const { window } = view
  const theme = Object.assign(new window.EventTarget(), { matches: false })
  const motion = Object.assign(new window.EventTarget(), { matches: true })
  window.matchMedia = query => query.includes('color-scheme') ? theme : motion

  for (const key of ['window', 'document', 'HTMLElement', 'HTMLDialogElement', 'localStorage', 'AbortController']) {
    vi.stubGlobal(key, window[key])
  }
  vi.stubGlobal('requestAnimationFrame', callback => callback())
  vi.stubGlobal('ResizeObserver', class { observe() {} })
  return { ...view, theme, motion }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.resetModules()
})
