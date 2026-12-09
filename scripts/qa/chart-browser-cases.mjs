import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

// Presentation fixtures only; MEM cases independently exercise the real memory API/model.
export async function runChartCases({ page, base, scenario, output, engineName }) {
  const at = day => `2026-${day}T12:00:00.000Z`
  const point = (day, score, reason = 'Recorded reading', kind) => ({ at: at(day), score, rated: score === null ? 0 : 1, reason, kind })
  const review = day => point(day, 80, 'Retention at revision · Completed test: Fixture', 'review')
  const sample = (from, days, initial, steps, kind = 'decay') => Array.from({ length: steps + 1 }, (_, i) => ({ at: new Date(Date.parse(at(from)) + days * 86400000 * i / steps).toISOString(), score: initial * 2 ** (-days * i / steps / 3), rated: 1, reason: kind === 'forecast' ? 'Forecast assuming no more revisions' : 'Estimated forgetting since last test', kind }))
  const fixture = {
    current: { overall: 80, rated: 1, total: 1 },
    retentionEstimate: { score: 40, asOf: at('12-09'), modelVersion: 'half-life-v1' },
    opening: point('11-08', 50, 'Earlier recorded reading'),
    points: [point('11-30', 35), point('12-01', 13), point('12-06', 80, 'Completed test')],
    revisionPoints: [review('12-02'), review('12-06')],
    estimatedPoints: [review('12-02'), ...sample('12-02', 4, 80, 300), review('12-06'), ...sample('12-06', 3, 80, 300)],
    forecastPoints: sample('12-09', 7, 40, 168, 'forecast'),
    start: at('11-10'), end: at('12-09'), change: -12, estimatedChange: -40,
    subjects: [], completedTests: 2,
  }
  let response = structuredClone(fixture)
  const routePattern = '**/analytics/retention?*'
  const chart = () => page.getByRole('heading', { name: 'Overall retention over time', exact: true }).locator('..')
  const panel = () => page.getByTestId('retention-chart')
  const load = async () => { await page.goto(`${base}/analytics`); await panel().waitFor() }
  const accessibility = async theme => {
    if (engineName !== 'chromium') return
    await page.addScriptTag({ content: await readFile('/tmp/mindecho-qa-browser/node_modules/axe-core/axe.min.js', 'utf8') })
    const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations)
    await writeFile(resolve(dirname(output), `chart-${theme}-accessibility.json`), JSON.stringify(violations, null, 2) + '\n')
    assert.deepEqual(violations.map(v => ({ id: v.id, nodes: v.nodes.length })), [])
  }
  await page.route(routePattern, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) }))
  try {
    await scenario('CHART-01: orange curve meets blue revision points with a separate honest future forecast', async () => {
      await page.setViewportSize({ width: 1440, height: 1000 }); await load()
      assert.equal(await panel().getAttribute('data-chart-theme'), 'dark')
      assert.equal(await page.getByTestId('recorded-retention-path').count(), 0, 'blue has no connecting path')
      const blue = chart().locator('[data-series="revision"]')
      assert.equal(await blue.count(), 2)
      for (const dot of await blue.all()) {
        const timestamp = await dot.getAttribute('data-at'), score = Number(await dot.getAttribute('data-score'))
        assert.ok(response.estimatedPoints.some(p => p.kind === 'review' && p.at === timestamp && p.score === score))
        assert.equal(await dot.locator('[data-point]').getAttribute('fill'), '#69b7ff')
      }
      const orange = page.getByTestId('estimated-retention-path')
      assert.ok((await orange.getAttribute('d')).includes('L ')); assert.equal(await orange.getAttribute('stroke'), '#ff9654')
      const forecast = page.getByTestId('forecast-retention-path')
      assert.ok((await forecast.getAttribute('d')).includes('L ')); assert.equal(await forecast.getAttribute('stroke'), '#ff9654')
      assert.equal(fixture.forecastPoints[0].score, fixture.estimatedPoints.at(-1).score)
      assert.ok((await chart().textContent()).includes('Dec 2, 2026 – Dec 16, 2026'))
      const current = chart().getByRole('button', { name: /Current estimated retention/ })
      await current.focus(); await page.keyboard.press('Enter')
      assert.ok((await chart().locator('[aria-live="polite"]').textContent()).includes('40% estimated'))
      assert.equal(await current.locator('[data-focus-ring]').evaluate(el => getComputedStyle(el).opacity), '1')
      await chart().getByText('View graph data', { exact: true }).click()
      assert.equal(await chart().getByRole('row').filter({ hasText: 'Prior reading' }).getByText(/Nov 8, 2026/).count(), 1)
      await chart().getByText('View graph data', { exact: true }).click()
      await chart().screenshot({ path: resolve(dirname(output), `${engineName}-revision-dark-desktop.png`) })
      await accessibility('dark')
    })
    await scenario('CHART-02: estimate gaps and zero stay truthful; a new estimate still has an orange forecast line', async () => {
      response = { ...structuredClone(fixture), retentionEstimate: { ...fixture.retentionEstimate, score: 0 }, revisionPoints: [], estimatedPoints: [point('12-02', 40, 'Baseline', 'baseline'), point('12-05', null, 'No tested topics', 'membership'), point('12-09', 0, 'Current estimate', 'decay')], forecastPoints: sample('12-09', 7, 0, 168, 'forecast') }
      await load()
      let path = await page.getByTestId('estimated-retention-path').getAttribute('d')
      assert.equal((path.match(/M /g) ?? []).length, 2); assert.ok(!/[CLHV]/.test(path), 'must not bridge missing history')
      const current = chart().getByRole('button', { name: /Current estimated retention/ })
      await current.focus(); await page.keyboard.press('Space')
      assert.ok((await chart().locator('[aria-live="polite"]').textContent()).includes('0% estimated'))
      response = { ...response, points: [], estimatedPoints: [point('12-09', 0, 'Current estimate', 'decay')] }
      await load()
      path = await page.getByTestId('estimated-retention-path').getAttribute('d')
      assert.ok(/^M [\d.]+ [\d.]+$/.test(path), 'no invented historical values')
      assert.ok((await page.getByTestId('forecast-retention-path').getAttribute('d')).includes('L '), 'single estimate has a real future model line')
      response = { ...response, estimatedPoints: [], forecastPoints: [] }
      await page.goto(`${base}/analytics`)
      await chart().getByText('No retention scores in this period. Complete a test to start your graph.', { exact: true }).waitFor()
      await chart().getByText('View graph data', { exact: true }).click()
      assert.equal(await chart().getByRole('row').filter({ hasText: 'Prior reading' }).getByText(/Nov 8, 2026/).count(), 1)
    })
    await scenario('CHART-03: mobile revision points, forecast and table fit without overflow', async () => {
      response = structuredClone(fixture)
      await page.setViewportSize({ width: 390, height: 844 }); await load()
      await page.waitForFunction(() => document.querySelector('svg[aria-label^="Estimated retention"]').viewBox.baseVal.width === 480)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      for (const marker of await chart().locator('svg [role="button"]').all()) {
        await marker.focus(); await page.keyboard.press('Enter')
        assert.equal(await marker.evaluate(el => el === document.activeElement), true)
      }
      await chart().screenshot({ path: resolve(dirname(output), `${engineName}-revision-dark-mobile.png`) })
      await chart().getByText('View graph data', { exact: true }).click()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    })
    await scenario('CHART-04: light theme remains available and the chosen chart theme persists', async () => {
      await page.setViewportSize({ width: 1440, height: 1000 })
      await panel().getByRole('button', { name: 'Light', exact: true }).click()
      assert.equal(await panel().getAttribute('data-chart-theme'), 'light')
      assert.equal(await page.getByTestId('estimated-retention-path').getAttribute('stroke'), '#e67532')
      assert.equal(await chart().locator('[data-series="revision"] [data-point]').first().getAttribute('fill'), '#2478b5')
      await load(); assert.equal(await panel().getAttribute('data-chart-theme'), 'light')
      await chart().screenshot({ path: resolve(dirname(output), `${engineName}-revision-light-desktop.png`) })
      await accessibility('light')
      await panel().getByRole('button', { name: 'Dark', exact: true }).click()
      await page.setViewportSize({ width: 390, height: 844 })
    })
  } finally { await page.unroute(routePattern); await page.setViewportSize({ width: 390, height: 844 }) }
}
