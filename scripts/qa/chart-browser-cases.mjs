import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

// Presentation fixtures only: real memory-model/API integration remains in MEM-01–03.
export async function runChartCases({ page, base, scenario, output, engineName }) {
  const at = day => `2026-${day}T12:00:00.000Z`
  const point = (day, score, reason = 'Recorded reading', kind) => ({ at: at(day), score, rated: score === null ? 0 : 1, reason, kind })
  const fixture = {
    current: { overall: 38, rated: 1, total: 1 },
    retentionEstimate: { score: 6, asOf: at('12-09'), modelVersion: 'half-life-v1' },
    opening: point('11-08', 50, 'Earlier recorded reading'),
    points: [point('11-30', 35), point('12-01', 13), { ...point('12-01', 0), at: '2026-12-01T20:00:00.000Z' }, point('12-06', 38)],
    estimatedPoints: [point('12-09', 6, 'Current estimate', 'decay')],
    start: at('11-10'), end: at('12-09'), change: -12, estimatedChange: null,
    subjects: [], completedTests: 4,
  }
  let response = structuredClone(fixture)
  const routePattern = '**/analytics/retention?*'
  const chart = () => page.getByRole('heading', { name: 'Overall retention over time', exact: true }).locator('..')
  const load = async () => {
    await page.goto(`${base}/analytics`)
    await page.getByTestId('recorded-retention-path').waitFor({ state: 'attached' })
  }
  await page.route(routePattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) }))
  try {
    await scenario('CHART-01: reference-style solid lines preserve sparse historical readings and real timestamps', async () => {
      await page.setViewportSize({ width: 1440, height: 1000 })
      await load()
      const blue = page.getByTestId('recorded-retention-path')
      const path = await blue.getAttribute('d')
      assert.equal((path.match(/C /g) ?? []).length, 3)
      assert.ok(!/[HV]/.test(path)); assert.equal(await blue.getAttribute('stroke-dasharray'), null)
      assert.equal(await blue.getAttribute('stroke'), '#2478b5')
      const orange = page.getByTestId('estimated-retention-path')
      assert.ok(/^M [\d.]+ [\d.]+$/.test(await orange.getAttribute('d')), 'no invented orange history')
      assert.equal(await orange.getAttribute('stroke'), '#e67532')
      assert.equal(await chart().getByText(/Estimated tracking began/).count(), 1)
      assert.ok((await chart().textContent()).includes('Nov 30, 2026 – Dec 9, 2026'))
      const current = chart().getByRole('button', { name: /Current estimated retention/ })
      await current.focus(); await page.keyboard.press('Enter')
      assert.ok((await chart().locator('[aria-live="polite"]').textContent()).includes('6% estimated'))
      assert.equal(await current.locator('[data-focus-ring]').evaluate(el => getComputedStyle(el).opacity), '1')
      await chart().getByText('View graph data', { exact: true }).click()
      assert.equal(await chart().getByRole('row').filter({ hasText: 'Prior reading' }).getByText(/Nov 8, 2026/).count(), 1)
      assert.equal(await chart().getByRole('button', { name: /0% recorded/ }).count(), 1)
      await chart().getByText('View graph data', { exact: true }).click()
      await chart().screenshot({ path: resolve(dirname(output), `${engineName}-reference-chart-desktop.png`) })
      if (engineName === 'chromium') {
        await page.addScriptTag({ content: await readFile('/tmp/mindecho-qa-browser/node_modules/axe-core/axe.min.js', 'utf8') })
        const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations)
        await writeFile(resolve(dirname(output), 'chart-accessibility.json'), JSON.stringify(violations, null, 2) + '\n')
        assert.deepEqual(violations.map(v => ({ id: v.id, nodes: v.nodes.length })), [])
      }
    })
    await scenario('CHART-02: missing data breaks lines and a zero current estimate stays visible', async () => {
      response = { ...structuredClone(fixture), retentionEstimate: { ...fixture.retentionEstimate, score: 0 }, points: [point('11-30', 80), point('12-01', null), point('12-02', 40)], estimatedPoints: [point('12-02', 40, 'Review', 'review'), point('12-05', null, 'No tested topics', 'membership'), point('12-09', 0, 'Current estimate', 'decay')] }
      await load()
      for (const series of ['recorded', 'estimated']) {
        const path = await page.getByTestId(`${series}-retention-path`).getAttribute('d')
        assert.equal((path.match(/M /g) ?? []).length, 2)
        assert.ok(!/[CLHV]/.test(path), `${series} must not bridge missing data`)
      }
      const current = chart().getByRole('button', { name: /Current estimated retention/ })
      await current.focus(); await page.keyboard.press('Space')
      assert.ok((await chart().locator('[aria-live="polite"]').textContent()).includes('0% estimated'))
      response = { ...response, points: [], estimatedPoints: [point('12-09', 0, 'Current estimate', 'decay')] }
      await load()
      assert.equal(await page.getByTestId('recorded-retention-path').getAttribute('d'), '')
      assert.ok(/^M [\d.]+ [\d.]+$/.test(await page.getByTestId('estimated-retention-path').getAttribute('d')))
      response = { ...response, points: [], estimatedPoints: [] }
      await page.goto(`${base}/analytics`)
      await chart().getByText('No retention scores in this period. Complete a test to start your graph.', { exact: true }).waitFor()
      await chart().getByText('View graph data', { exact: true }).click()
      assert.equal(await chart().getByRole('row').filter({ hasText: 'Prior reading' }).getByText(/Nov 8, 2026/).count(), 1)
    })
    await scenario('CHART-03: reference chart and data table fit mobile with usable point controls', async () => {
      response = structuredClone(fixture)
      await page.setViewportSize({ width: 390, height: 844 }); await load()
      await page.waitForFunction(() => document.querySelector('svg[aria-label^="Estimated retention"]').viewBox.baseVal.width === 480)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      for (const marker of await chart().getByRole('button').all()) {
        await marker.focus(); await page.keyboard.press('Enter')
        assert.equal(await marker.evaluate(el => el === document.activeElement), true)
      }
      await chart().screenshot({ path: resolve(dirname(output), `${engineName}-reference-chart-mobile.png`) })
      await chart().getByText('View graph data', { exact: true }).click()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    })
  } finally { await page.unroute(routePattern) }
}
