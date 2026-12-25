import { afterEach, expect, test, vi } from 'vitest'
import { JSDOM } from 'jsdom'
import { mountDinosaurPlot } from '../../src/dinosaur-plot.js'

afterEach(() => vi.unstubAllGlobals())

test.each([true, false])('Plot reveals a fresh set of points with sibling-index support %s', supported => {
  vi.stubGlobal('CSS', { supports: () => supported })
  const { document } = new JSDOM('<figure><svg><g data-points></g></svg><button>Plot</button><span role="status"></span></figure>').window
  vi.stubGlobal('document', document)
  const figure = document.querySelector('figure')
  const button = figure.querySelector('button')
  mountDinosaurPlot(figure)
  const points = () => figure.querySelectorAll('[data-points] circle')
  expect(points()).toHaveLength(0)
  button.click()
  const dots = points()
  expect(dots).toHaveLength(142)
  expect(dots[0].getAttribute('cx')).toBe('55.3846')
  expect(dots[0].getAttribute('cy')).toBe('97.1795')
  expect(dots[0].style.getPropertyValue('--index')).toBe(supported ? '' : '1')
  for (const dot of dots) {
    expect(Number(dot.getAttribute('cx'))).to.be.within(0, 100)
    expect(Number(dot.getAttribute('cy'))).to.be.within(0, 100)
  }
  expect(figure.querySelector('[role="status"]').textContent).toContain('Datasaurus')
  button.click()
  expect(points()).toHaveLength(dots.length)
  expect(points()[0]).not.toBe(dots[0])
})
