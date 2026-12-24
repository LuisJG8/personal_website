import { expect, test, vi } from 'vitest'
import { interactivePage } from './page.js'
import { mountGaltonBoard } from '../../src/galton/embed'
import { GaltonBoard } from '../../src/galton/lib/board'

vi.mock('../../src/galton/lib/board', () => ({
  GaltonBoard: vi.fn(class {
    constructor(host, update) {
      host.append(document.createElement('canvas'))
      this.update = update
    }
    flip = vi.fn()
    setPaused = vi.fn()
    showCurve = vi.fn()
    dispose = vi.fn()
  }),
}))

function mountPoint(path = '/projects/galton-board/') {
  const { $ } = interactivePage(path)
  return $('[data-galton-embed]')
}

test.each(['/projects/', '/projects/galton-board/'])('%s loops, pauses, resumes and follows motion preferences', path => {
  const root = mountPoint(path)
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
  const dispose = mountGaltonBoard(root)
  const board = GaltonBoard.mock.instances.at(-1)
  expect(GaltonBoard.mock.calls.at(-1)[3]).toEqual({ pixelLoop: 'playing' })
  const button = root.querySelector('[data-galton-playback]')
  expect(button.hidden).toBe(false)
  expect(button.ariaLabel).toBe('Pause animation')
  button.click()
  expect(board.setPaused).toHaveBeenLastCalledWith(true)
  expect(button.ariaLabel).toBe('Play animation')
  button.click()
  expect(board.setPaused).toHaveBeenLastCalledWith(false)
  motion.matches = false
  motion.dispatchEvent(new window.Event('change'))
  expect(board.setPaused).toHaveBeenLastCalledWith(true)
  dispose()
  button.click()
  expect(board.setPaused).toHaveBeenCalledTimes(3)
})

test('the standalone board supports keyboard control and cleans up on disposal', () => {
  const root = mountPoint()
  const dispose = mountGaltonBoard(root)
  const board = GaltonBoard.mock.instances.at(-1)
  const canvas = root.querySelector('canvas')
  const press = key => canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key }))
  expect(canvas.tabIndex).toBe(0)
  expect(board.showCurve).toHaveBeenCalledWith(true)
  press('Enter')
  press(' ')
  expect(board.flip).toHaveBeenCalledTimes(2)
  expect(canvas.ariaLabel).not.toMatch(/drag|rotate|360/i)
  board.update({ phase: 'running' })
  expect(canvas.ariaDisabled).toBe('true')
  board.update({ phase: 'complete' })
  expect(canvas.ariaDisabled).toBe('false')
  dispose()
  press('Enter')
  expect(board.flip).toHaveBeenCalledTimes(2)
  expect(board.dispose).toHaveBeenCalledOnce()
})

test('a Canvas 2D initialization failure shows the fallback and can be disposed', () => {
  const root = mountPoint()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  GaltonBoard.mockImplementationOnce(class {
    constructor() { throw new Error('No Canvas 2D') }
  })
  const dispose = mountGaltonBoard(root)
  expect(root.textContent).toContain('Canvas 2D')
  expect(dispose).not.toThrow()
})
