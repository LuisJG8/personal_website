import { expect, test, vi } from 'vitest'
import { interactivePage } from './page.js'

test('the theme follows the OS, remembers an override and returns to automatic mode', async () => {
  const { theme, $, window } = interactivePage('/blog/')
  await import('../../src/main.js')
  expect($('html').className).toBe('dark')
  theme.matches = true
  theme.dispatchEvent(new window.Event('change'))
  expect($('#theme-toggle').ariaLabel).toBe('Switch to dark theme')
  $('#theme-toggle').click()
  expect(localStorage.getItem('theme')).toBe('dark')
  expect($('meta[name="color-scheme"]').content).toBe('dark')
  $('#theme-toggle').click()
  expect(localStorage.getItem('theme')).toBeNull()
  expect($('html').className).toBe('light')
})

test('stored preferences and cross-tab storage events update the theme', async () => {
  const { $, window } = interactivePage('/blog/')
  localStorage.setItem('theme', 'light')
  await import('../../src/main.js')
  expect($('html').className).toBe('light')
  localStorage.clear()
  window.dispatchEvent(new window.StorageEvent('storage', { key: null }))
  expect($('html').className).toBe('dark')
})

test('theme switching still works with storage blocked', async () => {
  const { $ } = interactivePage('/blog/')
  vi.stubGlobal('localStorage', null)
  await import('../../src/main.js')
  $('#theme-toggle').click()
  expect($('html').className).toBe('light')
})

test('navigation switches from inline to popover when links stop fitting', async () => {
  const { $ } = interactivePage('/blog/')
  // jsdom has no native popover state. Simulate a closed, supported popover.
  vi.stubGlobal('HTMLElement', class { get popover() { return null } })
  vi.spyOn($('#primary-links'), 'matches').mockReturnValue(false)
  let resize
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) { resize = callback }
    observe() {}
  })
  const row = $('.nav-row')
  let width = 900
  Object.defineProperties(row, {
    clientWidth: { get: () => width },
    scrollWidth: { get: () => Math.max(width, 600) },
  })
  await import('../../src/main.js')
  expect($('#navbar').classList.contains('is-wide')).toBe(true)
  expect($('#primary-links').hasAttribute('popover')).toBe(false)
  width = 360
  resize()
  expect($('#navbar').classList.contains('is-wide')).toBe(false)
  expect($('#primary-links').getAttribute('popover')).toBe('auto')
  expect($('#mobile-menu-button').getAttribute('popovertarget')).toBe('primary-links')
})

test('the menu fallback returns focus on Escape and dismisses on outside clicks', async () => {
  const { $, window } = interactivePage('/blog/')
  vi.stubGlobal('HTMLElement', class {})
  await import('../../src/main.js')
  const menu = $('#mobile-menu-button')
  menu.click()
  expect(menu.ariaExpanded).toBe('true')
  $('#primary-links a').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  expect(document.activeElement).toBe(menu)
  expect(menu.ariaExpanded).toBe('false')
  menu.click()
  $('main').click()
  expect($('#primary-links').hasAttribute('data-open')).toBe(false)
})

test('legacy hash redirects preserve the query and leave unrelated anchors alone', async () => {
  const { window: dom } = interactivePage('/')
  const location = { hash: '#about', search: '?ref=profile', replace: vi.fn() }
  const browser = Object.assign(new dom.EventTarget(), { location, matchMedia: dom.matchMedia })
  vi.stubGlobal('window', browser)
  await import('../../src/main.js')
  expect(location.replace).not.toHaveBeenCalled()
  for (const route of ['experience', 'blog', 'talks', 'projects']) {
    location.hash = '#' + route
    browser.dispatchEvent(new dom.Event('hashchange'))
    expect(location.replace).toHaveBeenLastCalledWith('/' + route + '/?ref=profile')
  }
})

test('social links animate only once visible and cancel on keyboard focus', async () => {
  const { motion, $, all, window } = interactivePage('/')
  motion.matches = false
  let intersect
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) { intersect = callback }
    observe() {}
    disconnect() {}
  })
  const animate = vi.fn(() => ({ cancel: vi.fn() }))
  for (const link of all('.social-links a')) link.animate = animate
  await import('../../src/social-links.js')
  intersect([{ isIntersecting: false }])
  expect(animate).not.toHaveBeenCalled()
  intersect([{ isIntersecting: true }])
  expect(animate).toHaveBeenCalledTimes(4)
  $('.social-links a').focus()
  const animations = animate.mock.results.map(result => result.value)
  expect(animations[0].cancel).toHaveBeenCalledOnce()
  expect(animations[1].cancel).not.toHaveBeenCalled()
  motion.matches = true
  motion.dispatchEvent(new window.Event('change'))
  for (const animation of animations) expect(animation.cancel).toHaveBeenCalled()
})

test('reduced motion skips the social entrance entirely', async () => {
  interactivePage('/')
  const observer = vi.fn()
  vi.stubGlobal('IntersectionObserver', observer)
  await import('../../src/social-links.js')
  expect(observer).not.toHaveBeenCalled()
})
