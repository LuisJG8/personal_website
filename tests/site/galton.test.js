import { expect, test, vi } from 'vitest'
import { interactivePage } from './page.js'
import { mountGaltonBoard } from '../../src/galton/embed'
import { GaltonBoard } from '../../src/galton/lib/board'

vi.mock('../../src/galton/lib/board', () => ({
  GaltonBoard: vi.fn(class {
    constructor(host, update, activate) {
      const canvas = document.createElement('canvas')
      canvas.addEventListener('click', activate)
      host.append(canvas)
      this.update = update
      this.dispose = vi.fn(() => canvas.removeEventListener('click', activate))
    }
    flip = vi.fn()
    setPaused = vi.fn()
    showCurve = vi.fn()
  }),
}))

function mountPoint() {
  const { $ } = interactivePage('/projects/galton-board/')
  return $('[data-galton-embed]')
}

test('the standalone board loops, pauses, resumes and follows motion preferences', () => {
  const root = mountPoint()
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
  const dispose = mountGaltonBoard(root)
  const board = GaltonBoard.mock.instances.at(-1)
  expect(GaltonBoard.mock.calls.at(-1)[3]).toEqual({ pixelLoop: 'playing' })
  expect(root.querySelector('button')).toBeNull()
  const canvas = root.querySelector('canvas')
  board.update({ phase: 'running' })
  expect(canvas.ariaLabel).toMatch(/^Pause/)
  canvas.click()
  expect(board.setPaused).toHaveBeenLastCalledWith(true)
  expect(canvas.ariaLabel).toMatch(/^Resume/)
  canvas.click()
  expect(board.setPaused).toHaveBeenLastCalledWith(false)
  motion.matches = false
  motion.dispatchEvent(new window.Event('change'))
  expect(board.setPaused).toHaveBeenLastCalledWith(true)
  dispose()
  canvas.click()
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
  board.update({ phase: 'running' })
  press('Enter')
  press(' ')
  expect(board.setPaused.mock.calls).toEqual([[true], [false]])
  expect(board.flip).not.toHaveBeenCalled()
  board.update({ phase: 'complete' })
  expect(canvas.ariaLabel).toMatch(/^Flip/)
  press('Enter')
  expect(board.flip).toHaveBeenCalledOnce()
  dispose()
  press('Enter')
  expect(board.flip).toHaveBeenCalledOnce()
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
