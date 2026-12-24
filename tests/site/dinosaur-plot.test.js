import { expect, test, vi } from 'vitest'
import { interactivePage } from './page.js'
import { mountDinosaurPlot } from '../../src/dinosaur-plot.js'

test.each([true, false])('Plot reveals a fresh set of points with sibling-index support %s', supported => {
  vi.stubGlobal('CSS', { supports: () => supported })
  const { $, all } = interactivePage('/projects/')
  const figure = $('main figure.dinosaur-plot')
  expect(figure.closest('#projects, .project-feature')).toBeNull()
  expect(all('.dinosaur-plot text').map(label => label.textContent)).toEqual(expect.arrayContaining(['X', 'Y']))
  const button = figure.querySelector('button')
  expect(button.textContent).toBe('Plot')
  mountDinosaurPlot(figure)
  const points = () => all('[data-points] circle')
  expect(points()).toHaveLength(0)
  button.click()
  const dots = points()
  expect(dots).toHaveLength(142)
  expect(dots[0].getAttribute('cx')).toBe('55.3846')
  expect(dots[0].getAttribute('cy')).toBe('97.1795')
  expect(all('.dinosaur-plot text').filter(label => label.textContent === '100')).toHaveLength(2)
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
