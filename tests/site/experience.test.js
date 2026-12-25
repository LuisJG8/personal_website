import { expect, test } from 'vitest'
import { interactivePage } from './page.js'

test('Experience starts with only the chart and reveals one selected role at a time', async () => {
  const { $, all, window } = interactivePage('/experience/')
  Object.defineProperty(window.HTMLElement.prototype, 'onbeforematch', { value: null })
  await import('../../src/experience.ts')
  const visible = () => all('.experience-entry:not([hidden])').map(entry => entry.id)
  const navigate = hash => {
    window.history.pushState(null, '', hash)
    window.dispatchEvent(new window.Event('hashchange'))
  }
  expect(visible()).toEqual([])
  expect($('.career-chart [aria-current]')).toBeNull()
  for (const link of all('.career-chart a')) {
    navigate(link.hash)
    expect(visible()).toEqual([link.getAttribute('aria-controls')])
    expect(all('.career-chart [aria-current="location"]')).toEqual([link])
  }
  $('#boats-group').dispatchEvent(new window.Event('beforematch'))
  expect(visible()).toEqual(['boats-group'])
  expect(window.location.hash).toBe('#boats-group')
  expect($('.experience-entry a[href="#experience"]')).toBeNull()
  navigate('#experience')
  expect(visible()).toEqual([])
  expect($('.career-chart [aria-current]')).toBeNull()
})

test('A direct link marks the right milestone and leaves CSS fragment navigation available', async () => {
  const { $, window } = interactivePage('/experience/')
  window.history.replaceState(null, '', '#boats-group-internship')
  await import('../../src/experience.ts')
  expect($('.career-chart [aria-current]').hash).toBe('#boats-group-internship')
  expect($('.experience-entry:target').id).toBe('boats-group-internship')
  expect($('.experience-entry:target').hasAttribute('hidden')).toBe(false)
})
