import { existsSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import { interactivePage } from './page.js'

test('the role filters keep the visible list and pressed state in sync', async () => {
  const { $, all } = interactivePage('/talks/')
  await import('../../src/event-gallery.js')
  const [events, speaking] = all('#talk-filters button')
  expect($('#speaking-events').hidden).toBe(true)
  speaking.click()
  expect(speaking.ariaPressed).toBe('true')
  expect(events.ariaPressed).toBe('false')
  expect($('#hosted-events').hidden).toBe(true)
  expect($('#speaking-events').hidden).toBe(false)
  expect(all('#speaking-events a[href*="docs.google.com"]')).toHaveLength(2)
  events.click()
  expect(events.ariaPressed).toBe('true')
  expect($('#hosted-events').hidden).toBe(false)
  expect($('#speaking-events').hidden).toBe(true)
})

test('a failed photo retries once, falls back to its thumbnail and can be reopened at full size', async () => {
  const { $, all, window } = interactivePage('/talks/')
  $('#event-gallery').showModal = vi.fn()
  await import('../../src/event-gallery.js')
  $('[data-event-gallery="openai-build-week-miami"]').click()
  const image = $('#gallery-image')
  const selected = all('.gallery-thumbnail')[2]
  const requests = vi.spyOn(image, 'src', 'set')
  const fail = () => image.dispatchEvent(new window.Event('error'))
  const photo = '/images/events/openai-build-week-miami/photo-03.jpg'
  selected.click()
  const alt = image.alt
  fail()
  fail()
  fail()
  expect(requests.mock.calls.flat()).toEqual([photo, photo, selected.querySelector('img').getAttribute('src')])
  expect(image.alt).toBe(alt)
  expect($('#gallery-count').textContent).toBe('Picture 3 of 5')
  selected.click()
  expect(image.getAttribute('src')).toBe(photo)
})

test('thumbnail retries stop and switching photos resets the retry for the new selection', async () => {
  const { $, window } = interactivePage('/talks/')
  $('#event-gallery').showModal = vi.fn()
  await import('../../src/event-gallery.js')
  $('[data-event-gallery="codex-community-meetup-september"]').click()
  const preview = $('.gallery-thumbnail img')
  const requests = vi.spyOn(preview, 'src', 'set')
  preview.dispatchEvent(new window.Event('error'))
  preview.dispatchEvent(new window.Event('error'))
  expect(requests).toHaveBeenCalledExactlyOnceWith(preview.getAttribute('src'))

  const image = $('#gallery-image')
  image.dispatchEvent(new window.Event('error'))
  $('[data-gallery-next]').click()
  image.dispatchEvent(new window.Event('error'))
  expect(image.getAttribute('src')).toBe('/images/events/codex-community-meetup-september/photo-02.jpg')
})

test.each([
  ['devday-miami', 11],
  ['fiu-codex-workshop', 4],
  ['codex-community-meetup-september', 7],
  ['openai-build-week-miami', 5],
])('%s loads its photos, thumbnails and count with keyboard wraparound', async (id, count) => {
  const { $, all, window } = interactivePage('/talks/')
  const dialog = $('#event-gallery')
  dialog.showModal = vi.fn()
  await import('../../src/event-gallery.js')
  const trigger = $(`[data-event-gallery="${id}"]`)
  trigger.click()
  expect(dialog.showModal).toHaveBeenCalledOnce()
  expect($('#gallery-title').textContent).toBe(trigger.closest('article').querySelector('h2').textContent)
  expect($('#gallery-count').textContent).toBe(`Picture 1 of ${count}`)
  const thumbnails = all('.gallery-thumbnail')
  expect(thumbnails).toHaveLength(count)
  dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft' }))
  expect($('#gallery-count').textContent).toBe(`Picture ${count} of ${count}`)
  $('[data-gallery-next]').click()
  expect(thumbnails[0].ariaCurrent).toBe('true')
  for (const [i, button] of thumbnails.entries()) {
    button.click()
    const path = `/images/events/${id}/photo-${String(i + 1).padStart(2, '0')}`
    expect($('#gallery-image').getAttribute('src')).toBe(path + '.jpg')
    expect($('#gallery-image').alt).toBeTruthy()
    expect(button.querySelector('img').getAttribute('src')).toBe(path + '-thumb.jpg')
    expect(existsSync('dist' + path + '.jpg')).toBe(true)
    expect(existsSync('dist' + path + '-thumb.jpg')).toBe(true)
    expect(all('.gallery-thumbnail[aria-current]')).toEqual([button])
  }
})
