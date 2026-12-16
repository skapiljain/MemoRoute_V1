// Isolated runtime: ephemeral MongoDB, real app HTTP, local AI response fixture, real Chrome.
import { createServer, get } from 'node:http'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, dirname } from 'node:path'
import assert from 'node:assert/strict'
import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
const root = process.cwd()
const output = resolve(root, process.env.QA_BROWSER_OUTPUT || 'artifacts/qa/browser-final.json')
const temp = await mkdtemp(resolve(tmpdir(), 'mindecho-qa-'))
const results = []
let activeScenario = 'startup'
const networkFailures = []
let mongo, api, vite, browser
const fixture = createServer((_req, res) => {
  res.setHeader('Content-Type', 'application/json')
  if (_req.url?.includes('/audio/transcriptions')) {res.end(JSON.stringify({text:'A binary search tree stores smaller values to the left and larger values to the right. Inorder traversal returns keys in sorted order.'}));return}
  res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ correctness: 80, clarity: 90, completeness: 85, feedback: { strengths: ['Clear explanation'], missingConcepts: ['Traversal'], improvementTip: 'Explain traversal.' }, subConcepts: [{ name: 'Ordering', covered: true, score: 80 }], misconceptions: [], nextPrompt: 'Describe traversal.' }) } }] }))
})
async function scenario(name, action) {
  activeScenario = name
  const start = performance.now()
  try { await action(); results.push({ name, status: 'PASS', durationMs: Math.round(performance.now() - start) }) }
  catch (error) { results.push({ name, status: 'FAIL', error: error.message, durationMs: Math.round(performance.now() - start) }) }
}
try {
  await new Promise(r => fixture.listen(0, '127.0.0.1', r))
  Object.assign(process.env, { NODE_ENV: 'test', JWT_SECRET: 'audit-isolated-test-only-signing-secret', EMBEDDING_ENABLED: 'false', OPENAI_API_KEY: 'audit-fixture-key', GROQ_API_KEY: '', LLM_PROVIDER: 'openai', OPENAI_BASE_URL: `http://127.0.0.1:${fixture.address().port}`, PAYMENT_PROVIDER: 'mock', AUDIO_STORAGE: 'local', AUDIO_DIR: temp, DEMO_ACCOUNT_ENABLED: 'false', ENABLE_WORKERS: 'false', VITE_USE_API: 'true' })
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  const { buildApp } = await import('../../apps/api/src/app.ts')
  api = await buildApp()
  await api.listen({ host: '127.0.0.1', port: 0 })
  const apiBase = `http://127.0.0.1:${api.server.address().port}/api/v1`
  process.env.VITE_API_URL = apiBase
  const { createServer: createViteServer } = await import('vite')
  vite = await createViteServer({ root: resolve(root, 'apps/web'), configFile: resolve(root, 'apps/web/vite.config.ts'), server: { host: '127.0.0.1', port: 0, strictPort: false } })
  await vite.listen()
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`
  const engines = await import(process.env.QA_PLAYWRIGHT_PATH || '/tmp/mindecho-qa-browser/node_modules/playwright/index.mjs')
  const engineName = process.env.QA_BROWSER || 'chromium'
  if (!['chromium', 'firefox', 'webkit'].includes(engineName)) throw new Error('Unknown QA_BROWSER')
  browser = await engines[engineName].launch(engineName === 'chromium' ? { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: process.env.QA_DEEP_CHECKS === 'true' ? ['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'] : [] } : { headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  if (process.env.QA_DEEP_CHECKS === 'true' && engineName === 'chromium') await context.grantPermissions(['microphone'])
  await scenario('CORS-01: native browser preflight allows authenticated subject deletion', async () => {
    // Playwright request interception can bypass normal browser CORS enforcement.
    // Keep this context free of routes and use real browser fetch for every request.
    const nativeContext = await browser.newContext()
    try {
      const nativePage = await nativeContext.newPage()
      await nativePage.goto(`${base}/login`)
      const result = await nativePage.evaluate(async apiBase => {
        const registered = await fetch(`${apiBase}/auth/register`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'CORS QA', email: 'cors-browser@test.com', password: 'CorsBrowserTest123!' }),
        })
        if (registered.status !== 201) throw new Error('CORS fixture registration failed')
        const session = await registered.json()
        localStorage.setItem('memoroute_token', session.token)
        localStorage.setItem('memoroute_refresh_token', session.refreshToken)
        // Exercise the same request headers and helpers as the app, with a
        // resource-only subject like the reported failure.
        const { createSubject, uploadSubjectResource, deleteSubject, fetchSubjects } = await import('/src/lib/api/subjects.api.ts')
        await createSubject('CORS test subject')
        await uploadSubjectResource('CORS test subject', new File(['Risk management identifies and mitigates project risks.'], 'risk.txt', { type: 'text/plain' }))
        const deleted = await deleteSubject('CORS test subject')
        return { deleted, remaining: await fetchSubjects() }
      }, apiBase)
      assert.equal(result.deleted.success, true)
      assert.equal(result.deleted.deletedResourceCount, 1)
      assert.equal(result.deleted.deletedTopicCount, 0)
      assert.equal(result.remaining.some(subject => subject.name === 'CORS test subject'), false)
    } finally { await nativeContext.close() }
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push({message:e.message,stack:e.stack,phase:activeScenario,url:page.url()}))
  page.on('requestfailed', request => networkFailures.push({url:request.url(),reason:request.failure()?.errorText,phase:activeScenario}))
  await context.route('**/*', route => /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(route.request().url()) ? route.continue() : route.abort())
  await page.goto(`${base}/login`)
  await page.getByLabel('Email', {exact:true}).waitFor()
  await scenario('UI-01: accessible login controls', async () => {
    assert.equal(await page.getByLabel('Email', { exact: true }).count(), 1)
    assert.equal(await page.getByLabel('Password', { exact: true }).count(), 1)
    await page.getByLabel('Email', { exact: true }).focus()
    await page.keyboard.press('Tab')
    assert.equal(await page.getByLabel('Password', { exact: true }).evaluate(element => element === document.activeElement), true)
  })
  await scenario('UI-02: register through browser', async () => {
    await page.getByRole('button', { name: 'Need an account? Register', exact: true }).click()
    await page.getByPlaceholder('Jane Doe').fill('QA Learner')
    await page.getByPlaceholder('you@example.com').fill('browser-audit@test.com')
    await page.locator('input[type=password]').fill('AuditPassword123!')
    await page.getByRole('button', { name: 'Create account', exact: true }).click()
    await page.waitForURL('**/student')
    await page.getByRole('heading', {name:/Welcome back, QA Learner/}).waitFor()
    await page.waitForLoadState('networkidle')
  })
  let noteId
  await scenario('UI-03: topic creation persists chosen attachment', async () => {
    await page.goto(`${base}/topics/new?subject=Computer%20Science`)
    await page.getByRole('button', { name: 'Add a new subject', exact: true }).click()
    assert.deepEqual(await page.getByLabel('Subject', { exact: true }).locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean)), [])
    await page.getByLabel('New subject name', { exact: true }).fill('Computer Science')
    await page.getByLabel('Topic name', { exact: true }).fill('Binary Search Trees')
    await page.locator('input[type=file]').setInputFiles({ name: 'bst.txt', mimeType: 'text/plain', buffer: Buffer.from('Binary search trees put smaller values on the left and larger values on the right. Inorder traversal yields sorted keys.') })
    await page.getByRole('button', { name: 'Save and start learning' }).click()
    await page.waitForURL('**/practice/*')
    noteId = page.url().split('/').at(-1)
    const materials = await page.evaluate(async ({ apiBase, noteId }) => (await fetch(`${apiBase}/notes/${noteId}/materials`, { headers: { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` } })).json(), { apiBase, noteId })
    assert.equal(materials.length, 1)
    const linked = await page.evaluate(async ({ apiBase, resourceId }) => {
      const headers = { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` }
      const listing = await (await fetch(`${apiBase}/subjects/Computer%20Science/resources`, { headers })).json()
      const file = await (await fetch(`${apiBase}/subjects/Computer%20Science/resources/${resourceId}/file`, { headers })).text()
      return { ids: listing.map(item => item.id), file }
    }, { apiBase, resourceId: materials[0].id })
    assert.deepEqual(linked.ids, [materials[0].id])
    assert.equal(linked.file, 'Binary search trees put smaller values on the left and larger values on the right. Inorder traversal yields sorted keys.')
  })
  await scenario('UI-04: three-question quiz, refresh resume, completion and calendar', async () => {
    assert.ok(noteId)
    await page.getByRole('button', { name: 'Start 3 questions', exact: true }).click()
    for (let i = 0; i < 3; i++) {
      await page.getByLabel('Your answer').fill('A binary search tree stores smaller keys to the left, larger keys to the right. Inorder traversal visits keys in sorted order.')
      await page.getByRole('button', { name: 'Evaluate answer', exact: true }).click()
      await page.getByText('Answer saved', { exact: false }).waitFor()
      if (i === 0) {
        await page.reload()
        await page.getByLabel('Your answer').waitFor()
      } else await page.getByRole('button', { name: i === 2 ? 'See results' : 'Next question', exact: true }).click()
    }
    await page.getByRole('heading', { name: 'Practice complete', exact: true }).waitFor()
    await page.getByRole('link', { name: 'View in calendar', exact: true }).click()
    await page.getByRole('heading', { name: 'Your revision plan', exact: true }).waitFor()
  })
  await scenario('UI-10: failed attachment upload retries without duplicating the topic', async () => {
    await page.goto(`${base}/topics/new`)
    await page.getByLabel('Topic name', { exact: true }).fill('Attachment retry')
    await page.getByLabel('Subject', { exact: true }).selectOption('Computer Science')
    await page.locator('input[type=file]').setInputFiles({ name: 'retry.txt', mimeType: 'text/plain', buffer: Buffer.from('Retry material with enough content to extract and save correctly.') })
    let attempts = 0
    await page.route('**/notes/*/materials', async route => {
      if (route.request().method() === 'POST' && ++attempts === 1) await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'TEMPORARY', message: 'Temporary upload failure' } }) })
      else await route.continue()
    })
    await page.getByRole('button', { name: 'Save and start learning', exact: true }).click()
    await page.getByRole('button', { name: 'Retry attachment and continue', exact: true }).click()
    await page.waitForURL('**/practice/*')
    const count = await page.evaluate(async apiBase => (await (await fetch(`${apiBase}/notes`, { headers: { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` } })).json()).filter(n => n.title === 'Attachment retry').length, apiBase)
    assert.equal(count, 1)
    assert.equal(attempts, 2)
    await page.unroute('**/notes/*/materials')
  })
  await scenario('UI-05: all student pages load', async () => {
    for (const path of ['/student', '/subjects', '/resources', '/analytics', '/revisions', '/dashboard']) {
      await page.goto(base + path)
      await page.locator('h1').first().waitFor()
      await page.waitForLoadState('networkidle')
      assert.ok(!page.url().endsWith('/login'), path)
    }
  })
  await scenario('UI-06: mobile navigation and horizontal layout', async () => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${base}/student`)
    await page.getByRole('button', { name: 'Open menu', exact: true }).click()
    await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Subjects', exact: true }).click()
    await page.waitForURL(url => url.pathname === '/subjects')
    await page.getByRole('heading', {name:'View Subjects',exact:true}).waitFor()
    await page.getByText('Binary Search Trees', { exact: true }).waitFor()
    await page.waitForLoadState('networkidle')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    await page.screenshot({ path: resolve(dirname(output), `${engineName}-mobile-subjects.png`), fullPage: true })
  })
  await scenario('UI-09: slow session restore keeps protected route', async () => {
    await page.route('**/auth/me', async route => { await new Promise(r => setTimeout(r, 500)); await route.continue() })
    await page.goto(`${base}/subjects`)
    await page.getByRole('heading', { name: 'View Subjects', exact: true }).waitFor()
    assert.equal(new URL(page.url()).pathname, '/subjects')
    await page.unroute('**/auth/me')
  })
  await scenario('SEC-01: development server rejects unknown hosts', async () => {
    const status = await new Promise((resolveStatus, reject) => {
      get(base, { headers: { Host: 'audit-untrusted.example' } }, response => { response.resume(); resolveStatus(response.statusCode) }).on('error', reject)
    })
    assert.equal(status, 403)
  })
  if (process.env.QA_EXTRA_CHECKS === 'true') {
    await scenario('LIFE-01: Spotlight removes every listener across repeated mounts', async () => {
      const measured = await page.evaluate(async () => {
        const React = (await import('/node_modules/.vite/deps/react.js')).default
        const { createRoot } = (await import('/node_modules/.vite/deps/react-dom_client.js')).default
        const { Spotlight } = await import('/src/components/ui/spotlight.tsx')
        const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener
        const active = new Map(), counts = { added: 0, removed: 0 }
        EventTarget.prototype.addEventListener = function(type, listener, options) {
          if (this instanceof Element && this.getAttribute('data-qa-spotlight') === 'true' && ['mousemove','mouseenter','mouseleave'].includes(type)) {
            if (!active.has(this)) active.set(this, new Map())
            if (!active.get(this).has(type)) active.get(this).set(type, new Set())
            active.get(this).get(type).add(listener); counts.added++
          }
          return add.call(this, type, listener, options)
        }
        EventTarget.prototype.removeEventListener = function(type, listener, options) {
          if (active.get(this)?.get(type)?.delete(listener)) counts.removed++
          return remove.call(this, type, listener, options)
        }
        try {
          for (let i=0;i<10;i++) {
            const container=document.createElement('div');document.body.append(container)
            const mounted=createRoot(container)
            mounted.render(React.createElement('div', {'data-qa-spotlight':'true'}, React.createElement(Spotlight)))
            await new Promise(r => setTimeout(r, 80))
            mounted.unmount();container.remove()
          }
          return {...counts, remaining: [...active.values()].flatMap(m=>[...m.values()]).reduce((n,s)=>n+s.size,0)}
        } finally { EventTarget.prototype.addEventListener=add; EventTarget.prototype.removeEventListener=remove }
      })
      assert.ok(measured.added >= 30, JSON.stringify(measured))
      assert.equal(measured.remaining, 0, JSON.stringify(measured))
      assert.equal(measured.added, measured.removed)
      results.push({name:'LIFE-01 measurements',status:'PASS',...measured})
    })
    await scenario('A11Y-01: active pages pass automated WCAG A/AA rules', async () => {
      const { readFile } = await import('node:fs/promises')
      const source = await readFile('/tmp/mindecho-qa-browser/node_modules/axe-core/axe.min.js','utf8')
      const violations=[]
      for (const path of ['/login','/student','/subjects','/resources','/analytics','/revisions','/calendar','/topics/new']) {
        await page.goto(base+path);await page.locator('h1').first().waitFor();await page.waitForLoadState('networkidle')
        await page.addScriptTag({content:source})
        const report=await page.evaluate(async()=>window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}))
        violations.push(...report.violations.map(v=>({path,id:v.id,impact:v.impact,help:v.help,helpUrl:v.helpUrl,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})))
      }
      await writeFile(resolve(dirname(output),'accessibility.json'),JSON.stringify(violations,null,2)+'\n')
      assert.deepEqual(violations,[])
    })
    await page.goto(`${base}/subjects`)
    await page.getByRole('heading',{name:'View Subjects',exact:true}).waitFor()
  }
  await scenario('UI-11: only owned subjects appear and uploads stay with the chosen subject', async () => {
    await page.evaluate(async apiBase => {
      const headers = { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}`, 'Content-Type': 'application/json' }
      for (const name of ['SPM', 'Astronomy']) {
        const response = await fetch(`${apiBase}/subjects`, { method: 'POST', headers, body: JSON.stringify({ name }) })
        if (response.status !== 201) throw new Error('Could not seed synthetic subjects')
      }
      const form = new FormData(); form.append('file', new Blob(['Project planning resource about schedules and software project milestones.'], { type: 'text/plain' }), 'spm-library.txt')
      const response = await fetch(`${apiBase}/subjects/SPM/resources`, { method: 'POST', headers: { Authorization: headers.Authorization }, body: form })
      if (response.status !== 201) throw new Error('Could not seed subject resource')
    }, apiBase)
    await page.goto(`${base}/topics/new?subject=SPM`)
    const subject = page.getByLabel('Subject', { exact: true })
    await subject.locator('option[value="SPM"]').waitFor({ state: 'attached' })
    assert.deepEqual(await subject.locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean)), ['Astronomy', 'Computer Science', 'SPM'])
    assert.equal(await subject.inputValue(), 'SPM')
    await subject.selectOption('Astronomy'); await subject.selectOption('SPM')
    await page.getByLabel('Topic name', { exact: true }).fill('Project planning')
    await page.locator('input[type=file]').setInputFiles({ name: 'spm-topic.txt', mimeType: 'text/plain', buffer: Buffer.from('Project milestones split a software delivery plan into measurable stages.') })
    await page.getByRole('button', { name: 'Save and start learning', exact: true }).click()
    await page.waitForURL('**/practice/*')
    await page.getByRole('button', { name: 'Start 3 questions', exact: true }).waitFor()
    const linked = await page.evaluate(async ({ apiBase, id }) => {
      const headers = { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` }
      const note = await (await fetch(`${apiBase}/notes/${id}`, { headers })).json()
      const list = async subject => (await fetch(`${apiBase}/subjects/${encodeURIComponent(subject)}/resources`, { headers })).json()
      return { subject: note.subject, spm: (await list('SPM')).map(r => r.originalName), other: (await list('Computer Science')).map(r => r.originalName) }
    }, { apiBase, id: page.url().split('/').at(-1) })
    assert.equal(linked.subject, 'SPM'); assert.deepEqual(linked.spm.sort(), ['spm-library.txt', 'spm-topic.txt']); assert.ok(!linked.other.includes('spm-topic.txt'))
    await page.goto(`${base}/resources?subject=SPM`)
    await page.getByRole('heading', { name: 'spm-topic', exact: true }).waitFor()
    await page.getByRole('heading', { name: 'spm-library', exact: true }).waitFor()
    await page.goto(`${base}/topics/new?subject=History`)
    await page.getByLabel('Subject', { exact: true }).locator('option[value="SPM"]').waitFor({ state: 'attached' })
    assert.equal(await page.getByLabel('Subject', { exact: true }).inputValue(), '')
    assert.equal(await page.getByLabel('Subject', { exact: true }).locator('option[value="History"]').count(), 0)
    await page.getByRole('button', { name: 'Add a new subject', exact: true }).click()
    await page.getByLabel('New subject name', { exact: true }).fill('Chemistry')
    await page.getByLabel('Topic name', { exact: true }).fill('Atomic structure')
    await page.locator('input[type=file]').setInputFiles({ name: 'chemistry.txt', mimeType: 'text/plain', buffer: Buffer.from('Atoms have a nucleus containing protons and neutrons, with electrons around it.') })
    await page.getByRole('button', { name: 'Save and start learning', exact: true }).click()
    await page.waitForURL('**/practice/*')
    await page.getByRole('button', { name: 'Start 3 questions', exact: true }).waitFor()
    await page.goto(`${base}/resources?subject=Chemistry`)
    await page.getByRole('heading', { name: 'chemistry', exact: true }).waitFor()
    await page.goto(`${base}/topics/new`)
    await page.getByLabel('Subject', { exact: true }).locator('option[value="Chemistry"]').waitFor({ state: 'attached' })
    assert.deepEqual(await page.getByLabel('Subject', { exact: true }).locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean)), ['Astronomy', 'Chemistry', 'Computer Science', 'SPM'])
    await page.screenshot({ path: resolve(dirname(output), `${engineName}-owned-subjects.png`), fullPage: true })
  })
  await scenario('UI-12: subject loading failure retries without invented fallback subjects', async () => {
    await page.route('**/api/v1/subjects', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'TEMPORARY_OUTAGE', message: 'Temporary outage' } }) }))
    try {
      await page.goto(`${base}/topics/new`)
      await page.getByRole('button', { name: 'Retry loading subjects', exact: true }).waitFor()
      assert.equal(await page.getByLabel('Subject', { exact: true }).isDisabled(), true)
      assert.deepEqual(await page.getByLabel('Subject', { exact: true }).locator('option').evaluateAll(options => options.map(option => option.value).filter(Boolean)), [])
      assert.equal(await page.getByRole('button', { name: 'Save and start learning', exact: true }).isDisabled(), true)
      await page.unroute('**/api/v1/subjects')
      await page.getByRole('button', { name: 'Retry loading subjects', exact: true }).click()
      await page.getByLabel('Subject', { exact: true }).selectOption('SPM')
      assert.equal(await page.getByLabel('Subject', { exact: true }).inputValue(), 'SPM')
    } finally { await page.unroute('**/api/v1/subjects') }
  })
  if (process.env.QA_RETENTION_CHECKS === 'true') { const { runRetentionCases } = await import('./retention-browser-cases.mjs'); await runRetentionCases({ page, apiBase, base, scenario, output, engineName }) }
  if (process.env.QA_CHART_CHECKS === 'true') { const { runChartCases } = await import('./chart-browser-cases.mjs'); await runChartCases({ page, base, scenario, output, engineName }) }
  if (process.env.QA_DEEP_CHECKS === 'true') { const {runDeepCases}=await import('./deep-browser-cases.mjs');await runDeepCases({page,apiBase,base,scenario,noteId,output}) }
  if (process.env.QA_SUBJECT_DELETION_CHECKS === 'true') { const { runSubjectDeletionCases } = await import('./subject-deletion-browser-cases.mjs'); await runSubjectDeletionCases({ page, apiBase, base, scenario, output }) }
  await scenario('UI-07: logout blocks protected page', async () => {
    await page.getByRole('button', { name: 'Open menu', exact: true }).click()
    await page.getByRole('button', { name: 'Sign out', exact: true }).click()
    await page.waitForURL('**/login')
    await page.goto(`${base}/analytics`)
    await page.waitForURL('**/login')
  })
  await scenario('UI-08: no uncaught browser errors', async () => assert.deepEqual(errors, []))
  const samples=[]
  for(let i=0;i<30;i++){const start=performance.now();const r=await fetch(`${apiBase}/health`);assert.equal(r.status,200);samples.push(performance.now()-start)}
  samples.sort((a,b)=>a-b)
  results.push({ name:'PERF-01: 30 sequential health HTTP requests', status:'PASS', medianMs:samples[15], p95Ms:samples[28], browser:browser.version(), environment:'localhost, ephemeral MongoDB, development server, not production load' })
} catch(error) { results.push({ name:'Runtime harness',status:'FAIL',error:error.message }); }
finally {
  if(browser) await browser.close()
  if(vite) await vite.close()
  if(api) await api.close()
  await mongoose.disconnect()
  if(mongo) await mongo.stop()
  fixture.closeAllConnections(); await new Promise(r=>fixture.close(r))
  await rm(temp,{recursive:true,force:true})
  if (process.env.QA_BROWSER === 'webkit') await writeFile(resolve(dirname(output),'webkit-network.json'), JSON.stringify(networkFailures,null,2)+'\n')
  await writeFile(output, JSON.stringify(results,null,2)+'\n')
  console.log(JSON.stringify(results,null,2))
  if(results.some(r=>r.status==='FAIL')) process.exitCode=1
}
