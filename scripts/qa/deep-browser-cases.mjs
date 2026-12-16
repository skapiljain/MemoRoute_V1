import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
export async function runDeepCases({page,apiBase,base,scenario:recordScenario,noteId,output}){
 const scenario=(name,action)=>!process.env.QA_DEEP_CASES||process.env.QA_DEEP_CASES.split(',').some(id=>name.startsWith(id+':'))?recordScenario(name,action):Promise.resolve()
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 await page.evaluate(async({apiBase})=>{
  const headers={Authorization:`Bearer ${localStorage.getItem('memoroute_token')}`,'Content-Type':'application/json'}
  for(const subject of ['QA Slow','QA Fast']){
   const created=await fetch(`${apiBase}/notes`,{method:'POST',headers,body:JSON.stringify({title:subject+' topic',subject,content:'Synthetic study material about tree ordering and traversal for race testing.'})});if(created.status!==201)throw new Error('QA seed failed')
   const data=new FormData();data.append('file',new Blob(['Synthetic resource content for '+subject],{type:'text/plain'}),subject+' resource.txt')
   const resource=await fetch(`${apiBase}/subjects/${encodeURIComponent(subject)}/resources`,{method:'POST',headers:{Authorization:headers.Authorization},body:data});if(resource.status!==201)throw new Error('QA resource seed failed')
  }
 },{apiBase})
 for(const type of ['subjects','resources'])await scenario(`DEEP-${type==='subjects'?'01':'02'}: delayed ${type} response cannot overwrite the selected subject`,async()=>{
  await page.goto(`${base}/${type}?subject=Computer%20Science`);await page.getByRole('heading',{name:type==='subjects'?'View Subjects':'View Resources',exact:true}).waitFor();await page.waitForLoadState('networkidle')
  let release,started;const barrier=new Promise(r=>release=r),seen=new Promise(r=>started=r)
  const pattern=type==='subjects'?'**/subjects/QA%20Slow/topics':'**/subjects/QA%20Slow/resources'
  await page.route(pattern,async route=>{const response=await route.fetch();started();await barrier;await route.fulfill({response})})
  try{
   if(type==='subjects')await page.getByRole('button',{name:/QA Slow/}).click();else await page.getByRole('combobox').selectOption('QA Slow')
   await seen
   if(type==='subjects')await page.getByRole('button',{name:/QA Fast/}).click();else await page.getByRole('combobox').selectOption('QA Fast')
   await page.getByText(type==='subjects'?'QA Fast topic':'QA Fast resource',{exact:true}).first().waitFor()
   const delivered=page.waitForResponse(r=>r.url().includes('QA%20Slow')&&r.status()===200);release();await delivered;await settle()
   assert.equal(await page.getByText(type==='subjects'?'QA Slow topic':'QA Slow resource',{exact:true}).count(),0)
   assert.ok(await page.getByText(type==='subjects'?'QA Fast topic':'QA Fast resource',{exact:true}).count()>0)
  }finally{release();await page.unrouteAll({behavior:'wait'})}
 })
 await scenario('DEEP-03: transient and malformed refresh failures preserve the saved session',async()=>{
  for(const fixture of [{status:503,body:{error:{code:'TEMPORARY_OUTAGE',message:'Temporary auth outage'}},expected:503},{status:429,body:{error:{code:'RATE_LIMIT',message:'Retry later'}},expected:429},{status:200,body:null,expected:502},{abort:true,expected:null}]){
   await page.route('**/auth/refresh',route=>fixture.abort?route.abort('failed'):route.fulfill({status:fixture.status,contentType:'application/json',body:JSON.stringify(fixture.body)}))
   try{
    const result=await page.evaluate(async()=>{
     const keys=['memoroute_token','memoroute_refresh_token','memoroute_auth'],saved=keys.map(k=>localStorage.getItem(k))
     localStorage.setItem(keys[0],'expired-token')
     try{const{api}=await import('/src/lib/api/client.ts');await api('/auth/me');return {unexpectedSuccess:true}}
     catch(e){return {status:e.status??null,preserved:localStorage.getItem(keys[1])===saved[1]}}
     finally{keys.forEach((k,i)=>saved[i]===null?localStorage.removeItem(k):localStorage.setItem(k,saved[i]))}
    })
    assert.equal(result.status,fixture.expected);assert.equal(result.preserved,true)
   }finally{await page.unrouteAll({behavior:'wait'})}
  }
 })
 await scenario('DEEP-04: late refresh response cannot restore a logged-out session',async()=>{
  let release,started;const barrier=new Promise(r=>release=r),seen=new Promise(r=>started=r)
  await page.route('**/auth/refresh',async route=>{const response=await route.fetch();started();await barrier;await route.fulfill({response})})
  try{
   const pending=page.evaluate(async()=>{localStorage.setItem('memoroute_token','expired-token');const{api}=await import('/src/lib/api/client.ts');try{await api('/auth/me')}catch{}return {accessSaved:localStorage.getItem('memoroute_token')!==null,refreshSaved:localStorage.getItem('memoroute_refresh_token')!==null}})
   await seen;await page.evaluate(()=>['memoroute_token','memoroute_refresh_token','memoroute_auth'].forEach(k=>localStorage.removeItem(k)))
   release();const result=await pending;assert.deepEqual(result,{accessSaved:false,refreshSaved:false})
  }finally{
   release();await page.unrouteAll({behavior:'wait'})
   await page.evaluate(async apiBase=>{const r=await fetch(`${apiBase}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'browser-audit@test.com',password:'AuditPassword123!'})});const s=await r.json();if(!s.token)throw new Error('Could not restore QA session');localStorage.setItem('memoroute_token',s.token);localStorage.setItem('memoroute_refresh_token',s.refreshToken);localStorage.setItem('memoroute_auth',JSON.stringify(s.user))},apiBase)
  }
 })
 await scenario('DEEP-07: initial auth outage retains credentials and offers recovery',async()=>{
  const saved=await page.evaluate(()=>['memoroute_token','memoroute_refresh_token','memoroute_auth'].map(k=>localStorage.getItem(k)))
  await page.route('**/auth/refresh',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{code:'TEMPORARY_OUTAGE',message:'Temporary auth outage'}})}))
  try{
   await page.evaluate(()=>localStorage.setItem('memoroute_token','expired-token'));await page.goto(`${base}/student`)
   await page.getByRole('button',{name:'Retry connection',exact:true}).waitFor()
   assert.ok(await page.evaluate(expected=>localStorage.getItem('memoroute_refresh_token')===expected,saved[1]))
   await page.screenshot({path:resolve(dirname(output),'auth-recovery.png')})
   await page.addScriptTag({content:await readFile('/tmp/mindecho-qa-browser/node_modules/axe-core/axe.min.js','utf8')})
   const violations=await page.evaluate(async()=>(await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)})))
   await writeFile(resolve(dirname(output),'auth-recovery-accessibility.json'),JSON.stringify(violations,null,2)+'\n');assert.deepEqual(violations,[])
   await page.unrouteAll({behavior:'wait'})
   await page.getByRole('button',{name:'Retry connection',exact:true}).click();await page.waitForURL('**/student');await page.getByRole('heading',{name:/Welcome back, QA Learner/}).waitFor()
  }finally{
   await page.unrouteAll({behavior:'wait'})
   // The successful retry rotates the refresh token; only restore if recovery never happened.
   await page.evaluate(saved=>{if(!localStorage.getItem('memoroute_token')||localStorage.getItem('memoroute_token')==='expired-token')['memoroute_token','memoroute_refresh_token','memoroute_auth'].forEach((k,i)=>saved[i]===null?localStorage.removeItem(k):localStorage.setItem(k,saved[i]))},saved)
   await page.goto(`${base}/student`);await page.waitForLoadState('networkidle')
  }
 })
 await scenario('DEEP-08: definitively rejected refresh tokens clear the session',async()=>{
  await page.route('**/auth/refresh',route=>route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:{code:'INVALID_REFRESH_TOKEN',message:'Expired refresh'}})}))
  try{
   const result=await page.evaluate(async()=>{
    const keys=['memoroute_token','memoroute_refresh_token','memoroute_auth'],saved=keys.map(k=>localStorage.getItem(k));localStorage.setItem(keys[0],'expired-token')
    try{const{api}=await import('/src/lib/api/client.ts');await api('/auth/me');return {unexpectedSuccess:true}}
    catch(e){return {status:e.status,cleared:keys.every(k=>localStorage.getItem(k)===null)}}
    finally{keys.forEach((k,i)=>saved[i]===null?localStorage.removeItem(k):localStorage.setItem(k,saved[i]))}
   });assert.deepEqual(result,{status:401,cleared:true})
  }finally{await page.unrouteAll({behavior:'wait'})}
 })
 await scenario('DEEP-09: old refresh success or rejection cannot overwrite a newer login',async()=>{
  for(const status of [200,401]){
   let release,started;const barrier=new Promise(r=>release=r),seen=new Promise(r=>started=r)
   await page.route('**/auth/refresh',async route=>{started();await barrier;await route.fulfill({status,contentType:'application/json',body:JSON.stringify(status===200?{token:'old-session-access',refreshToken:'old-session-refresh',user:{name:'Old user'}}:{error:{code:'INVALID_REFRESH_TOKEN'}})})})
   try{
    const pending=page.evaluate(async()=>{
     const keys=['memoroute_token','memoroute_refresh_token','memoroute_auth'],saved=keys.map(k=>localStorage.getItem(k));localStorage.setItem(keys[0],'expired-token')
     try{const{api}=await import('/src/lib/api/client.ts');try{await api('/auth/me')}catch{}return keys.every((k,i)=>localStorage.getItem(k)===['new-session-access','new-session-refresh','new-session-user'][i])}
     finally{keys.forEach((k,i)=>saved[i]===null?localStorage.removeItem(k):localStorage.setItem(k,saved[i]))}
    })
    await seen;await page.evaluate(()=>['memoroute_token','memoroute_refresh_token','memoroute_auth'].forEach((k,i)=>localStorage.setItem(k,['new-session-access','new-session-refresh','new-session-user'][i])))
    release();assert.equal(await pending,true)
   }finally{release();await page.unrouteAll({behavior:'wait'})}
  }
 })
 await scenario('DEEP-10: parallel requests share one valid rotating refresh',async()=>{
  let requests=0;await page.route('**/auth/refresh',async route=>{requests++;await new Promise(r=>setTimeout(r,100));await route.continue()})
  try{
   const result=await page.evaluate(async()=>{localStorage.setItem('memoroute_token','expired-token');const{api}=await import('/src/lib/api/client.ts');const users=await Promise.all(Array.from({length:6},()=>api('/auth/me')));return users.every(u=>u.user.email==='browser-audit@test.com')})
   assert.equal(result,true);assert.equal(requests,1)
  }finally{await page.unrouteAll({behavior:'wait'})}
 })
 await scenario('DEEP-05: Starter voice answers score only edited transcripts through text evaluation', async () => {
  const readApi = suffix => page.evaluate(async url => {
   const response = await fetch(url, { headers: { Authorization: `Bearer ${localStorage.getItem('memoroute_token')}` } })
   if (!response.ok) throw new Error(`QA read failed: ${response.status}`)
   return response.json()
  }, `${apiBase}${suffix}`)
  assert.equal((await readApi('/subscriptions/current')).planId, 'starter')
  const previousPracticeCount = (await readApi(`/notes/${noteId}`)).practiceCount
  await page.goto(`${base}/practice/${noteId}`)
  await page.getByRole('button', { name: 'Start 3 questions', exact: true }).click()
  await page.getByRole('button', { name: 'Speak answer', exact: true }).click()
  await page.evaluate(() => {
   window.__qaStreams = []
   const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
   navigator.mediaDevices.getUserMedia = async opts => {
    const stream = await original(opts)
    window.__qaStreams.push(stream)
    return stream
   }
  })
  const evaluate = page.getByRole('button', { name: 'Evaluate answer', exact: true })
  const transcript = page.getByLabel('Edit Transcript', { exact: true })
  let attempts = 0, evaluationAttempts = 0, transcriptionGate, releaseTranscription = () => {}
  const audioHashes = [], submissions = []
  await page.route('**/transcription', async route => {
   attempts++
   const request = route.request()
   const form = await new Request(request.url(), { method: 'POST', headers: request.headers(), body: request.postDataBuffer() }).formData()
   const audio = form.get('audioFile') || form.get('file')
   const { createHash } = await import('node:crypto')
   audioHashes.push(createHash('sha256').update(Buffer.from(await audio.arrayBuffer())).digest('hex'))
   await transcriptionGate
   if (attempts === 1) await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'TRANSCRIPTION_UNAVAILABLE', message: 'Temporary speech outage' } }) })
   else await route.continue()
  })
  await page.route('**/evaluations/feynman', async route => {
   evaluationAttempts++
   assert.match(route.request().headers()['content-type'], /application\/json/)
   const body = route.request().postDataJSON()
   assert.deepEqual(Object.keys(body).sort(), ['explanationText', 'noteId', 'questionId', 'sessionId'])
   assert.equal(body.noteId, noteId)
   assert.ok(body.questionId && body.sessionId)
   submissions.push(body)
   if (evaluationAttempts === 1) await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'TEMPORARY_OUTAGE', message: 'Temporary scoring outage' } }) })
   else await route.continue()
  })
  const recordAnswer = async buttonName => {
   await page.getByRole('button', { name: buttonName, exact: true }).click()
   await page.getByRole('button', { name: 'Stop recording', exact: true }).waitFor()
   assert.equal(await evaluate.isDisabled(), true)
   await new Promise(resolve => setTimeout(resolve, 1300))
   transcriptionGate = new Promise(resolve => { releaseTranscription = resolve })
   await page.getByRole('button', { name: 'Stop recording', exact: true }).click()
   await page.getByText('Transcribing your explanation...', { exact: true }).waitFor()
   assert.equal(await evaluate.isDisabled(), true)
   releaseTranscription()
  }
  const submit = async (expectedText, status = 200) => {
   const responsePromise = page.waitForResponse(response => response.url().endsWith('/evaluations/feynman') && response.request().method() === 'POST')
   await evaluate.click()
   const response = await responsePromise
   assert.equal(response.status(), status)
   assert.equal(submissions.at(-1).explanationText, expectedText)
   return response.json()
  }
  try {
   assert.equal(await evaluate.isDisabled(), true)
   await recordAnswer('Start explaining')
   await page.getByRole('button', { name: 'Retry transcription', exact: true }).click()
   await transcript.waitFor()
   assert.equal(attempts, 2)
   assert.equal(audioHashes[0], audioHashes[1])
   await recordAnswer('Record again')
   await transcript.waitFor()
   await page.getByRole('button', { name: 'Discard transcript', exact: true }).click()
   assert.equal(await evaluate.isDisabled(), true)
   await recordAnswer('Start explaining')
   await transcript.waitFor()
   assert.ok(await page.evaluate(() => window.__qaStreams.every(stream => stream.getTracks().every(track => track.readyState === 'ended'))))
   assert.match(await page.getByLabel('Recording playback').getAttribute('src'), /^blob:/)
   await transcript.fill('   \n ')
   assert.equal(await evaluate.isDisabled(), true)
   const edited = 'Corrected by the learner: every node has smaller keys in its left subtree and larger keys in its right subtree. Inorder traversal visits the left subtree, the node, and then its right subtree to return sorted values.'
   await transcript.fill(`  ${edited}  `)
   const transcriptionCount = attempts
   await submit(edited, 503)
   await page.getByRole('alert').filter({ hasText: 'Temporary scoring outage' }).waitFor()
   const result = await submit(edited)
   assert.equal(result.transcript, edited)
   assert.equal(attempts, transcriptionCount)
   assert.deepEqual(submissions[0], submissions[1])
   const saved = await readApi(`/evaluations/${result.evaluationId}`)
   assert.equal(saved.mode, 'text')
   assert.equal(saved.transcript, edited)
   assert.equal(saved.audioUrl, undefined)
   await page.getByText('Answer saved', { exact: false }).waitFor()
   await page.reload()
   await page.getByLabel('Your answer', { exact: true }).fill(edited)
   await submit(edited)
   await page.getByRole('button', { name: 'Next question', exact: true }).click()
   await page.getByRole('button', { name: 'Speak answer', exact: true }).click()
   await recordAnswer('Start explaining')
   await transcript.waitFor()
   await transcript.fill(edited)
   const finalResult = await submit(edited)
   await page.getByRole('button', { name: 'See results', exact: true }).click()
   await page.getByRole('heading', { name: 'Practice complete', exact: true }).waitFor()
   assert.equal(finalResult.updatedNoteState.practiceCount, previousPracticeCount + 1)
   assert.ok(finalResult.updatedNoteState.nextReviewDate)
   const evaluations = (await readApi('/evaluations')).filter(item => item.noteId === noteId)
   assert.equal(evaluations.filter(item => item.transcript === edited).length, 3)
   assert.equal((await readApi('/subscriptions/current')).planId, 'starter')
  } finally {
   releaseTranscription()
   await page.unrouteAll({ behavior: 'wait' })
  }
 })
 await scenario('DEEP-06: leaving the recorder stops active microphone tracks',async()=>{
  await page.goto(`${base}/practice/${noteId}`)
  const start = page.getByRole('button', { name: 'Start 3 questions', exact: true })
  const speak = page.getByRole('button', { name: 'Speak answer', exact: true })
  await start.or(speak).first().waitFor()
  if (await start.isVisible()) await start.click()
  await speak.click()
  await page.evaluate(()=>{window.__qaStreams=[];const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async opts=>{const stream=await original(opts);window.__qaStreams.push(stream);return stream}})
  await page.getByRole('button',{name:'Start explaining',exact:true}).click();await page.getByRole('button',{name:'Stop recording',exact:true}).waitFor()
  // SPA navigation preserves this window so track state can be inspected after unmount.
  await page.getByRole('navigation',{name:'Mobile navigation'}).count().then(async count=>{if(!count)await page.getByRole('button',{name:'Open menu',exact:true}).click()})
  await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Subjects',exact:true}).click();await page.getByRole('heading',{name:'View Subjects',exact:true}).waitFor()
  assert.ok(await page.evaluate(()=>window.__qaStreams.length===1&&window.__qaStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))))
 })
}
