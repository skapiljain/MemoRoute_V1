import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'

export async function runSubjectDeletionCases({ page: sourcePage, apiBase, base, scenario, output }) {
  const context = await sourcePage.context().browser().newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
  await context.route('**/*', route => /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(route.request().url()) ? route.continue() : route.abort())
  const page = await context.newPage()
  const email = 'subject-deletion-browser@test.com', password = 'DeleteSubjectTest123!'
  const registration = await fetch(`${apiBase}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Deletion QA', email, password }) })
  assert.equal(registration.status, 201)
  const session = await registration.json()
  await page.goto(`${base}/login`)
  await page.evaluate(session => {
    localStorage.setItem('memoroute_token', session.token)
    localStorage.setItem('memoroute_refresh_token', session.refreshToken)
    localStorage.setItem('memoroute_auth', JSON.stringify(session.user))
  }, session)
  const headers = { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' }
  const api = async (suffix, method = 'GET', body) => {
    const response = await fetch(`${apiBase}${suffix}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) })
    assert.ok(response.ok, `${method} ${suffix}: ${response.status}`)
    return response.json()
  }
  const createTopic = subject => api('/notes', 'POST', { title: `${subject} topic`, subject, content: 'A binary search tree stores smaller values on the left and larger values on the right.', icon: 'book' })
  const target = 'Delete / optics & lab'
  let targetNote, release = () => {}
  try {
    await scenario('DELETE-01: cancel, retry and confirm subject deletion without duplicate requests', async () => {
      await createTopic('Aardvark')
      targetNote = await createTopic(target)
      await api(`/notes/${targetNote.id}/materials/text`, 'POST', { title: 'Attached notes', content: 'Pasted study material for this topic and subject.' })
      await page.goto(`${base}/subjects?subject=${encodeURIComponent(target)}`)
      const trigger = page.getByRole('button', { name: 'Delete subject', exact: true })
      await trigger.click()
      const dialog = page.getByRole('dialog', { name: 'Delete subject', exact: true })
      await dialog.getByText(/1 topic and 1 resource/).waitFor()
      assert.equal(await dialog.getByRole('button', { name: 'Cancel', exact: true }).evaluate(button => document.activeElement === button), true)
      await page.screenshot({ path: resolve(dirname(output), 'delete-subject-confirmation.png') })
      let requests = 0
      const gate = new Promise(resolve => { release = resolve })
      await page.route(`**/subjects/${encodeURIComponent(target)}`, async route => {
        if (route.request().method() !== 'DELETE') return route.continue()
        requests++
        if (requests === 1) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'SUBJECT_DELETE_INCOMPLETE', message: 'Cleanup failed. Please retry.' } }) })
        await gate
        await route.continue()
      })
      try {
        await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
        assert.equal(requests, 0)
        await trigger.click()
        await dialog.getByRole('button', { name: 'Delete permanently', exact: true }).click()
        await dialog.getByRole('alert').filter({ hasText: 'Cleanup failed' }).waitFor()
        assert.equal(requests, 1)
        const pendingRequest = page.waitForRequest(request => request.method() === 'DELETE' && request.url().includes(encodeURIComponent(target)))
        await dialog.getByRole('button', { name: 'Delete permanently', exact: true }).click()
        await pendingRequest
        assert.equal(await dialog.getByRole('button', { name: 'Deleting…', exact: true }).isDisabled(), true)
        await page.keyboard.press('Escape')
        assert.equal(await dialog.isVisible(), true)
        assert.equal(requests, 2)
        release()
        await page.getByRole('heading', { name: 'Aardvark', exact: true }).waitFor()
        assert.equal(new URL(page.url()).searchParams.get('subject'), 'Aardvark')
        assert.equal((await api('/subjects')).some(subject => subject.name === target), false)
        await page.reload()
        await page.getByRole('heading', { name: 'Aardvark', exact: true }).waitFor()
      } finally { release(); await page.unrouteAll({ behavior: 'wait' }) }
    })

    await scenario('DELETE-02: delete from Resources refreshes another open subject tab', async () => {
      await createTopic(target)
      const form = new FormData()
      form.append('file', new Blob(['Subject resource to be removed permanently.'], { type: 'text/plain' }), 'delete-resource.txt')
      const uploaded = await fetch(`${apiBase}/subjects/${encodeURIComponent(target)}/resources`, { method: 'POST', headers: { Authorization: headers.Authorization }, body: form })
      assert.equal(uploaded.status, 201)
      const otherTab = await context.newPage()
      try {
        await otherTab.goto(`${base}/subjects?subject=${encodeURIComponent(target)}`)
        await otherTab.getByRole('heading', { name: target, exact: true }).waitFor()
        await page.goto(`${base}/resources?subject=${encodeURIComponent(target)}`)
        await page.getByRole('heading', { name: 'delete-resource', exact: true }).waitFor()
        // Individual resource deletion remains available alongside deleting the subject.
        assert.equal(await page.getByRole('button', { name: 'Delete delete-resource.txt', exact: true }).count(), 1)
        await page.getByRole('button', { name: 'Delete subject', exact: true }).click()
        await page.getByRole('dialog', { name: 'Delete subject', exact: true }).getByRole('button', { name: 'Delete permanently', exact: true }).click()
        await page.getByRole('heading', { name: 'Aardvark', exact: true }).waitFor()
        await otherTab.getByRole('heading', { name: 'Aardvark', exact: true }).waitFor()
        assert.equal(new URL(otherTab.url()).searchParams.get('subject'), 'Aardvark')
        assert.equal(await page.getByRole('heading', { name: 'delete-resource', exact: true }).count(), 0)
        const list = await api('/subjects')
        assert.deepEqual(list.map(subject => subject.name), ['Aardvark'])
      } finally { await otherTab.close() }
    })

    await scenario('DELETE-03: deleting the final subject clears stale URLs and all subject choices', async () => {
      await page.goto(`${base}/subjects?subject=Aardvark`)
      await page.getByRole('button', { name: 'Delete subject', exact: true }).click()
      await page.getByRole('dialog', { name: 'Delete subject', exact: true }).getByRole('button', { name: 'Delete permanently', exact: true }).click()
      await page.getByText('You don’t have any subjects yet.', { exact: true }).waitFor()
      assert.equal(new URL(page.url()).searchParams.has('subject'), false)
      await page.reload()
      await page.getByText('You don’t have any subjects yet.', { exact: true }).waitFor()
      await page.goto(`${base}/resources?subject=Aardvark`)
      await page.getByText('Add a topic first so you have a subject for its resources.', { exact: true }).waitFor()
      assert.equal(new URL(page.url()).searchParams.has('subject'), false)
      await page.goto(`${base}/topics/new`)
      await page.getByRole('button', { name: 'Add a new subject', exact: true }).waitFor()
      assert.deepEqual(await api('/subjects'), [])
      const login = await api('/auth/login', 'POST', { email, password })
      const afterLogin = await fetch(`${apiBase}/subjects`, { headers: { Authorization: `Bearer ${login.token}` } })
      assert.deepEqual(await afterLogin.json(), [])
    })
  } finally { release(); await context.close() }
}
