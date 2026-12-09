import { describe, expect, it } from 'vitest'
import { activeChartDomain, chartLinePath, historicalLineSamples } from '../src/lib/retention-chart'

const at = (day: number) => new Date(Date.UTC(2030, 0, day)).toISOString()

describe('Historical line samples', () => {
  it('connects the original readings, including zero, to the first estimate without mutating data', () => {
    const history = [35, 13, 0, 38].map((score, i) => ({ at: at(i + 1), score }))
    const estimates = [{ at: at(9), score: 6 }, { at: at(10), score: 5 }]
    const before = JSON.stringify({ history, estimates })
    expect(historicalLineSamples(history, estimates)).toEqual([...history, estimates[0]])
    expect(JSON.stringify({ history, estimates })).toBe(before)
  })
  it('only adds readings before model coverage, sorts dates and preserves missing-value gaps', () => {
    const earlier = { at: at(1), score: 35 }
    const gap = { at: at(2), score: null }
    const estimate = { at: at(4), score: 6 }
    const history = [{ at: at(5), score: 90 }, gap, earlier, { at: at(4), score: 80 }, { at: 'invalid', score: 20 }]
    expect(historicalLineSamples(history, [estimate])).toEqual([earlier, gap, estimate])
    expect(history[0]!.score).toBe(90)
  })
  it('does not invent a current value when model samples are absent or invalid', () => {
    const history = [{ at: at(1), score: 35 }]
    expect(historicalLineSamples(history, [])).toEqual([])
    expect(historicalLineSamples(history, [{ at: at(9), score: null }, { at: 'invalid', score: 6 }])).toEqual([])
  })
  it('does not draw a connector without an earlier rated reading', () => {
    expect(historicalLineSamples([{ at: at(1), score: null }], [{ at: at(9), score: 6 }])).toEqual([])
    expect(historicalLineSamples([{ at: at(9), score: 80 }], [{ at: at(9), score: 6 }])).toEqual([])
  })
})

describe('Retention chart geometry', () => {
  it('preserves zero-valued coordinates and stops at the last observation', () => {
    expect(chartLinePath([{ x: 0, y: 0 }, { x: 10, y: 20 }])).toBe('M 0 0 L 10 20')
    expect(chartLinePath([])).toBe('')
    expect(chartLinePath([{ x: 3, y: 5 }], true)).toBe('M 3 5')
  })
  it('breaks at missing or non-finite samples rather than connecting a gap', () => {
    const points = [{ x: 0, y: 80 }, null, { x: 10, y: 60 }, { x: Number.NaN, y: 50 }, { x: 20, y: 40 }]
    expect(chartLinePath(points)).toBe('M 0 80 M 10 60 M 20 40')
    expect(chartLinePath(points, true)).toBe('M 0 80 M 10 60 M 20 40')
  })
  it('keeps same-time test resets and reversed time as straight discontinuities', () => {
    const path = chartLinePath([{ x: 0, y: 80 }, { x: 10, y: 40 }, { x: 10, y: 90 }, { x: 20, y: 70 }, { x: 5, y: 30 }, { x: 15, y: 20 }], true)
    expect(path).toContain('L 10 90')
    expect(path).toContain('L 5 30')
    expect((path.match(/C /g) ?? []).length).toBe(3)
    expect(path).not.toMatch(/NaN|Infinity/)
  })
  it.each([
    [80, 60, 40, 10], [10, 20, 90, 100], [30, 30, 30, 30],
    [20, 90, 10, 50], [100, 0, 100, 0], [0, 0.01, 99.99, 100],
  ])('passes through data without overshooting neighboring values: %j', (...values) => {
    const points = values.map((y, i) => ({ x: [0, 1, 7, 100][i]!, y }))
    const path = chartLinePath(points, true)
    const segments = [...path.matchAll(/C ([^CML]+)/g)]
    expect(segments).toHaveLength(3)
    for (let i = 0; i < segments.length; i++) {
      const coordinates = segments[i]![1]!.trim().split(/\s+/).map(Number)
      const [x1, y1, x2, y2, x, y] = coordinates
      const from = points[i]!, to = points[i + 1]!
      expect({ x, y }).toEqual(to)
      expect(x1).toBeGreaterThan(from.x); expect(x2).toBeLessThan(to.x)
      let previous = from.y
      for (let sample = 0; sample <= 100; sample++) {
        const t = sample / 100, u = 1 - t
        const value = u ** 3 * from.y + 3 * u ** 2 * t * y1! + 3 * u * t ** 2 * y2! + t ** 3 * to.y
        expect(value).toBeGreaterThanOrEqual(Math.min(from.y, to.y) - 1e-8)
        expect(value).toBeLessThanOrEqual(Math.max(from.y, to.y) + 1e-8)
        if (to.y >= from.y) expect(value).toBeGreaterThanOrEqual(previous - 1e-8)
        else expect(value).toBeLessThanOrEqual(previous + 1e-8)
        previous = value
      }
    }
  })
  it('falls back to finite straight coordinates for unrepresentable derived slopes', () => {
    expect(chartLinePath([{ x: 0, y: 0 }, { x: Number.MIN_VALUE, y: 100 }], true)).not.toMatch(/NaN|Infinity/)
  })
})

describe('Retention chart active domain', () => {
  it('crops unused days and treats zero as valid retention', () => {
    expect(activeChartDomain(at(1), at(30), [{ at: at(20), score: null }, { at: at(22), score: 0 }, { at: at(25), score: 80 }])).toEqual({ start: Date.parse(at(22)), end: Date.parse(at(30)) })
  })
  it('clips earlier observations to the requested range without changing end', () => {
    expect(activeChartDomain(at(15), at(30), [{ at: at(10), score: 50 }, { at: at(20), score: 20 }])).toEqual({ start: Date.parse(at(15)), end: Date.parse(at(30)) })
  })
  it('ignores invalid dates/scores and future observations', () => {
    expect(activeChartDomain(null, at(30), [{ at: 'invalid', score: 40 }, { at: at(3), score: Number.NaN }, { at: at(31), score: 80 }, { at: at(25), score: 30 }])).toEqual({ start: Date.parse(at(25)), end: Date.parse(at(30)) })
  })
  it('uses the last 24 hours only when valid data is exactly at now', () => {
    expect(activeChartDomain(at(1), at(30), [{ at: at(30), score: 0 }])).toEqual({ start: Date.parse(at(29)), end: Date.parse(at(30)) })
    const fiveMinutesAgo = new Date(Date.parse(at(30)) - 300000).toISOString()
    expect(activeChartDomain(at(1), at(30), [{ at: fiveMinutesAgo, score: 40 }, { at: at(30), score: 39 }]).start).toBe(Date.parse(fiveMinutesAgo))
  })
  it('provides a deterministic empty-data range and rejects an invalid end', () => {
    expect(activeChartDomain(at(1), at(30), [])).toEqual({ start: Date.parse(at(1)), end: Date.parse(at(30)) })
    expect(() => activeChartDomain(null, 'invalid', [])).toThrow(RangeError)
  })
})
