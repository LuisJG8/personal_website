import { expect, test, vi } from 'vitest'
import { interactivePage } from './page.js'
import { GaltonBoard } from '../../src/galton/lib/board'

// Exercise the real particle and phase logic with a controllable frame clock.
function experiment(pixelLoop) {
  const { $, window } = interactivePage('/projects/galton-board/')
  vi.spyOn(window.HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (kind) {
    expect(kind).toBe('2d')
    return {
      canvas: this, fillRect() {}, clearRect() {}, drawImage() {},
      save() {}, restore() {}, translate() {}, scale() {},
    }
  })
  const host = $('[data-galton-canvas]')
  let next, state, now = 0
  vi.stubGlobal('requestAnimationFrame', callback => { next = callback; return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => { next = undefined })
  const board = new GaltonBoard(host, update => { state = update }, () => {}, { pixelLoop })
  function tick(frames) {
    for (let i = 0; i < frames; i++) {
      const frame = next
      next = undefined
      now += 50
      frame?.(now)
    }
    return state
  }
  return { board, tick }
}

test('the board waits for every pixel, holds the result, recharges and runs again', () => {
  const { board, tick } = experiment('playing')
  const falling = tick(190)
  expect(falling.phase).toBe('running')
  expect(falling.landed).toBeGreaterThan(0)
  expect(falling.landed).toBeLessThan(800)
  expect(tick(15)).toMatchObject({phase: 'complete', landed: 800})
  expect(tick(50).phase).toBe('complete')
  expect(tick(15)).toMatchObject({phase: 'flipping', inverted: true})
  board.setPaused(true)
  expect(tick(100).phase).toBe('flipping')
  board.setPaused(false)
  expect(tick(30).phase).toBe('gathering')
  expect(tick(40)).toMatchObject({phase: 'ready', landed: 0})
  expect(tick(20)).toMatchObject({phase: 'flipping', inverted: false})
  expect(tick(30).phase).toBe('running')
  expect(tick(200)).toMatchObject({phase: 'complete', landed: 800})
  board.dispose()
})

test('reduced motion starts on a still, complete sample until playback is requested', () => {
  const { board, tick } = experiment('paused')
  expect(tick(500)).toMatchObject({phase: 'complete', landed: 800})
  board.setPaused(false)
  expect(tick(2).phase).toBe('flipping')
  board.dispose()
})
