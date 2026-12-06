// Isolated runtime: ephemeral MongoDB, real app HTTP, local AI response fixture, real Chrome.
import { createServer, get } from 'node:http'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { MongoMemoryServer } from 'mongodb-memory-server'
import mongoose from 'mongoose'
const root = process.cwd()
const output = resolve(root, process.env.QA_BROWSER_OUTPUT || 'artifacts/qa/browser-final.json')
const temp = await mkdtemp(resolve(tmpdir(), 'mindecho-qa-'))
const results = []
let mongo, api, vite, browser
const fixture = createServer((_req, res) => {
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ correctness: 80, clarity: 90, completeness: 85, feedback: { strengths: ['Clear explanation'], missingConcepts: ['Traversal'], improvementTip: 'Explain traversal.' }, subConcepts: [{ name: 'Ordering', covered: true, score: 80 }], misconceptions: [], nextPrompt: 'Describe traversal.' }) } }] }))
})
async function scenario(name, action) {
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
  const { chromium } = await import(process.env.QA_PLAYWRIGHT_PATH || '/tmp/mindecho-qa-browser/node_modules/playwright/index.mjs')
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await context.route('**/*', route => /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(route.request().url()) ? route.continue() : route.abort())
  await page.goto(`${base}/login`)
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
  })
  let noteId
  await scenario('UI-03: topic creation persists chosen attachment', async () => {
    await page.goto(`${base}/topics/new`)
    await page.getByLabel('Topic name', { exact: true }).fill('Binary Search Trees')
    await page.getByLabel('Subject', { exact: true }).fill('Computer Science')
    await page.locator('input[type=file]').setInputFiles({ name: 'bst.txt', mimeType: 'text/plain', buffer: Buffer.from('Binary search trees put smaller values on the left and larger values on the right. Inorder traversal yields sorted keys.') })
    await page.getByRole('button', { name: 'Save and start learning' }).click()
    await page.waitForURL('**/practice/*')
    noteId = page.url().split('/').at(-1)
    const materials = await page.evaluate(async ({ apiBase, noteId }) => (await fetch(`${apiBase}/notes/${noteId}/materials`, { headers: { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` } })).json(), { apiBase, noteId })
    assert.equal(materials.length, 1)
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
    await page.getByLabel('Subject', { exact: true }).fill('Computer Science')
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
      assert.ok(!page.url().endsWith('/login'), path)
    }
  })
  await scenario('UI-06: mobile navigation and horizontal layout', async () => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${base}/student`)
    await page.getByRole('button', { name: 'Open menu', exact: true }).click()
    await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Subjects', exact: true }).click()
    await page.waitForURL('**/subjects')
    await page.getByText('Binary Search Trees', { exact: true }).waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    await page.screenshot({ path: resolve(root, 'artifacts/qa/mobile-subjects.png'), fullPage: true })
  })
  await scenario('UI-09: slow session restore keeps protected route', async () => {
    await page.route('**/auth/me', async route => { await new Promise(r => setTimeout(r, 500)); await route.continue() })
    await page.goto(`${base}/subjects`)
    await page.getByRole('heading', { name: 'View Subjects', exact: true }).waitFor()
    assert.ok(page.url().endsWith('/subjects'))
    await page.unroute('**/auth/me')
  })
  await scenario('SEC-01: development server rejects unknown hosts', async () => {
    const status = await new Promise((resolveStatus, reject) => {
      get(base, { headers: { Host: 'audit-untrusted.example' } }, response => { response.resume(); resolveStatus(response.statusCode) }).on('error', reject)
    })
    assert.equal(status, 403)
  })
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
  await writeFile(output, JSON.stringify(results,null,2)+'\n')
  console.log(JSON.stringify(results,null,2))
  if(results.some(r=>r.status==='FAIL')) process.exitCode=1
}
