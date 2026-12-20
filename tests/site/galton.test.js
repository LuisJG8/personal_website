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
    rotateView = vi.fn()
    showCurve = vi.fn()
    dispose = vi.fn()
  }),
}))

function mountPoint() {
  const { $ } = interactivePage('/projects/galton-board/')
  const root = $('#root')
  root.innerHTML = '<div data-galton-canvas></div>'
  return root
}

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
  press('ArrowLeft')
  press('ArrowRight')
  expect(board.flip).toHaveBeenCalledTimes(2)
  expect(board.rotateView.mock.calls).toEqual([[-0.15], [0.15]])
  board.update({ phase: 'running' })
  expect(canvas.ariaDisabled).toBe('true')
  board.update({ phase: 'complete' })
  expect(canvas.ariaDisabled).toBe('false')
  dispose()
  press('Enter')
  expect(board.flip).toHaveBeenCalledTimes(2)
  expect(board.dispose).toHaveBeenCalledOnce()
})

test('a WebGL initialization failure shows the fallback and can be disposed', () => {
  const root = mountPoint()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  GaltonBoard.mockImplementationOnce(class {
    constructor() { throw new Error('No WebGL') }
  })
  const dispose = mountGaltonBoard(root)
  expect(root.textContent).toContain('needs WebGL')
  expect(dispose).not.toThrow()
})
