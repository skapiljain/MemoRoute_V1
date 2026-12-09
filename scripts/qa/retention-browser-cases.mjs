import assert from 'node:assert/strict'
import { resolve, dirname } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { Note } from '../../apps/api/src/models/Note.ts'
import { RetentionMemoryEvent } from '../../apps/api/src/models/RetentionMemoryEvent.ts'
import { recordMemoryReview } from '../../apps/api/src/modules/analytics/retention-memory.service.ts'

export async function runRetentionCases({ page, apiBase, base, scenario, output, engineName }) {
  let noteId, originalDue
  const metric = () => page.getByRole('heading', { name: 'Memory QA estimated retention', exact: true }).locator('..')
  const selectSubject = async () => {
    await page.getByRole('combobox').nth(1).selectOption('Memory QA')
    await metric().getByText(/%/, { exact: false }).waitFor()
  }
  await scenario('MEM-01: seven days of inactivity produce a smooth owned-subject curve and consistent estimates', async () => {
    const created = await page.evaluate(async apiBase => {
      const r = await fetch(`${apiBase}/notes`, { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Memory curve fixture', subject: 'Memory QA', content: 'A binary search tree orders smaller keys in the left subtree and larger keys in the right subtree. Inorder traversal returns sorted values.' }) })
      if (r.status !== 201) throw new Error('Could not create isolated memory topic')
      return r.json()
    }, apiBase)
    noteId = created.id
    const at = new Date(Date.now() - 7 * 86400000)
    originalDue = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 7))
    const note = await Note.findByIdAndUpdate(noteId.replace('note_', ''), { $set: { practiceCount: 1, retentionHealth: 80, reviewCompletedAt: at, baseIntervalDays: 7, interval: 7, nextReviewDate: originalDue, lastCompletedSessionId: 'qa-memory-fixture' } }, { new: true }).orFail()
    await recordMemoryReview(note, 'qa-memory-fixture', at, { sessionId: 'qa-memory-fixture' })
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`${base}/analytics`); await selectSubject()
    assert.equal(await metric().getByText('40%', { exact: true }).count(), 1)
    const subjectCard = page.getByRole('button').filter({ has: page.getByRole('heading', { name: 'Memory QA', exact: true }) })
    assert.ok((await subjectCard.textContent()).includes('-40 percentage points'))
    assert.equal(await page.getByRole('heading', { name: 'Tested topics', exact: true }).locator('..').getByText('1 / 1', { exact: true }).count(), 1)
    assert.equal(await page.getByRole('button', { name: /Completed test: Binary Search Trees/ }).count(), 0)
    const path = await page.getByTestId('estimated-retention-path').getAttribute('d')
    assert.ok((path.match(/L/g) ?? []).length >= 500)
    assert.ok(!/[HV]/.test(path))
    const marker = page.getByRole('button', { name: /Current estimated retention/ })
    await marker.focus(); await page.keyboard.press('Enter')
    assert.ok((await page.locator('[aria-live="polite"]').textContent()).includes('40% estimated'))
    const values = await page.evaluate(async ({ apiBase, noteId }) => {
      const headers = { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` }
      const get = async path => (await fetch(apiBase + path, { headers })).json()
      const note = await get(`/notes/${noteId}`)
      const subjects = await get('/subjects')
      const history = await get('/analytics/retention?range=30&subject=Memory%20QA')
      const summary = await get('/dashboard/summary')
      return { note: note.retentionEstimate.score, recorded: note.retentionHealth, subject: subjects.find(s => s.name === 'Memory QA').retentionEstimate.score, history: history.retentionEstimate.score, overall: summary.retentionEstimate.score, first: history.estimatedPoints.find(p => p.score !== null).score, last: history.estimatedPoints.at(-1).score }
    }, { apiBase, noteId })
    for (const name of ['note', 'subject', 'history', 'last']) assert.ok(Math.abs(values[name] - 40) < .05, name)
    assert.equal(values.recorded, 80); assert.equal(values.first, 80)
    assert.ok(values.overall > 40 && values.overall < 66)
    const unchanged = await Note.findById(note._id).orFail()
    assert.equal(unchanged.retentionHealth, 80); assert.equal(unchanged.nextReviewDate.toISOString(), originalDue.toISOString())
    await page.getByText('View graph data', { exact: true }).click()
    assert.ok(await page.getByRole('cell', { name: 'Estimated', exact: true }).count() > 0)
    await page.screenshot({ path: resolve(dirname(output), `${engineName}-decay-desktop.png`), fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForFunction(() => document.querySelector('svg[aria-label^="Estimated retention"]').viewBox.baseVal.width === 480)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    await page.screenshot({ path: resolve(dirname(output), `${engineName}-decay-mobile.png`), fullPage: true })
    await writeFile(resolve(dirname(output), `${engineName}-estimates.json`), JSON.stringify(values, null, 2) + '\n')
  })
  await scenario('MEM-02: completed revision aligns blue/orange and immediately refreshes another visible tab', async () => {
    assert.ok(noteId)
    const analyticsTab = await page.context().newPage()
    let refreshes = 0
    const trackRefresh = request => { if (request.url().includes('/analytics/retention?')) refreshes++ }
    try {
    await analyticsTab.goto(`${base}/analytics`)
    await analyticsTab.getByRole('combobox').nth(1).selectOption('Memory QA')
    await analyticsTab.getByRole('heading', { name: 'Memory QA estimated retention', exact: true }).locator('..').getByText('40%', { exact: true }).waitFor()
    await analyticsTab.waitForLoadState('networkidle')
    // Model a second visible window; headless tab activation is not a physical multi-window setup.
    await analyticsTab.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: false }))
    analyticsTab.on('request', trackRefresh)
    const automaticallyRefreshed = analyticsTab.waitForResponse(r => r.url().includes('/analytics/retention?') && r.status() === 200)
    void automaticallyRefreshed.catch(() => {}) // The original awaited promise still reports failures; cleanup may close the page first.
    await page.goto(`${base}/practice/${noteId}`)
    await page.getByRole('button', { name: 'Start 3 questions', exact: true }).click()
    for (let i=0;i<3;i++) {
      await page.getByLabel('Your answer').fill('Smaller keys go into the left subtree and larger keys into the right. Inorder traversal yields sorted keys.')
      await page.getByRole('button', { name: 'Evaluate answer', exact: true }).click()
      await page.getByText('Answer saved', { exact: false }).waitFor()
      if (i < 2) assert.equal(refreshes, 0, 'partial answers must not invalidate retention')
      await page.getByRole('button', { name: i === 2 ? 'See results' : 'Next question', exact: true }).click()
    }
    await page.getByRole('heading', { name: 'Practice complete', exact: true }).waitFor()
    const note = await Note.findById(noteId.replace('note_', '')).orFail()
    await automaticallyRefreshed
    const revisionSelector = `[data-series="revision"][data-at="${note.reviewCompletedAt.toISOString()}"]`
    const liveDot = analyticsTab.locator(revisionSelector)
    await liveDot.waitFor()
    assert.equal(Number(await liveDot.getAttribute('data-score')), note.retentionHealth)
    assert.ok(note.retentionHealth > 40 && note.retentionHealth < 100); assert.equal(note.memoryState.score, note.retentionHealth)
    assert.equal(await RetentionMemoryEvent.countDocuments({ noteId: note._id, kind: 'review' }), 2)
    await page.goto(`${base}/analytics`); await selectSubject()
    assert.equal(await metric().getByText(`${Math.round(note.retentionHealth)}%`, { exact: true }).count(), 1)
    const history = await page.evaluate(async apiBase => (await fetch(`${apiBase}/analytics/retention?range=30&subject=Memory%20QA`, { headers: { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` } })).json(), apiBase)
    assert.ok(history.estimatedPoints.some((p,i,a) => i > 0 && p.kind === 'review' && p.at === a[i-1].at && p.score > a[i-1].score))
    const checkpoint = history.revisionPoints.find(p => p.at === note.reviewCompletedAt.toISOString())
    assert.equal(checkpoint.score, note.retentionHealth)
    assert.ok(history.estimatedPoints.some(p => p.kind === 'review' && p.at === checkpoint.at && p.score === checkpoint.score))
    assert.equal(history.forecastPoints[0].score, history.retentionEstimate.score)
    assert.equal(await page.getByTestId('recorded-retention-path').count(), 0)
    assert.equal(Number(await page.locator(revisionSelector).getAttribute('data-score')), note.retentionHealth)
    assert.ok(history.retentionEstimate.score < 100)
    await page.screenshot({ path: resolve(dirname(output), `${engineName}-after-review.png`), fullPage: true })
    // Real storage signal, while the recipient is hidden: defer reads until visibility returns.
    await analyticsTab.waitForLoadState('networkidle')
    await analyticsTab.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: true }))
    const beforeHidden = refreshes
    await page.evaluate(async () => {
      const { notifyRevisionCompleted } = await import('/src/lib/retention-updates.ts')
      notifyRevisionCompleted(JSON.parse(localStorage.getItem('memoroute_auth')).id)
    })
    await new Promise(resolve => setTimeout(resolve, 200))
    assert.equal(refreshes, beforeHidden)
    const visibleRefresh = analyticsTab.waitForResponse(r => r.url().includes('/analytics/retention?') && r.status() === 200)
    await analyticsTab.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange')) })
    await visibleRefresh
    } finally { analyticsTab.off('request', trackRefresh); await analyticsTab.close() }
  })
  await scenario('MEM-03: visible five-minute polling refreshes estimates and hidden tabs pause it', async () => {
    await page.clock.install()
    await page.reload(); await selectSubject(); await page.waitForLoadState('networkidle')
    let requests = 0
    const track = request => { if (request.url().startsWith(apiBase)) requests++ }
    page.on('request', track)
    try {
      let refreshed = page.waitForResponse(r => r.url().includes('/analytics/retention?') && r.status() === 200)
      await page.clock.fastForward(300001); await refreshed; await page.waitForLoadState('networkidle')
      assert.ok(requests > 0)
      await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: true }))
      const before = requests
      await page.clock.fastForward(86400000 + 300001); await new Promise(r => setTimeout(r, 200))
      assert.equal(requests, before)
      refreshed = page.waitForResponse(r => r.url().includes('/analytics/retention?') && r.status() === 200)
      await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) })
      await refreshed
    } finally { page.off('request', track); await page.clock.resume() }
  })

}
