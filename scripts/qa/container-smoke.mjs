// Uses only newly created, uniquely named local Docker resources. No compose up, remote registry or existing buckets.
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
const id=`mindecho-qa-${Date.now()}`
const temp=await mkdtemp(join(tmpdir(),'mindecho-container-'))
const results=[],containers=[];let networkCreated=false
const docker=(args,options={})=>execFileSync('docker',args,{encoding:'utf8',maxBuffer:4*1024*1024,...options}).trim()
const delay=ms=>new Promise(r=>setTimeout(r,ms))
const start=(name,args)=>{containers.push(name);return docker(['run','-d','--name',name,'--network',id,...args])}
const port=(name,p)=>docker(['port',name,`${p}/tcp`]).match(/:(\d+)$/)[1]
async function wait(url){for(let i=0;i<90;i++){try{const r=await fetch(url,{signal:AbortSignal.timeout(1500)});if(r.ok)return}catch{}await delay(500)}throw new Error('Timed out waiting for isolated service')}
async function test(name,fn){try{const data=await fn();results.push({name,status:'PASS',...data});console.log('PASS',name)}catch(e){results.push({name,status:'FAIL',message:String(e.message).slice(0,500)});console.log('FAIL',name);throw e}}
let apiBase, secondBase, token, noteId
try{
 docker(['network','create',id]);networkCreated=true
 start(`${id}-mongo`,['--network-alias','mongodb','mongo:7'])
 const fixture=`require('http').createServer((req,res)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({correctness:80,clarity:90,completeness:85,feedback:{strengths:['Ordering'],missingConcepts:['Traversal'],improvementTip:'Explain traversal.'},subConcepts:[{name:'Ordering',covered:true,score:80}],misconceptions:[],nextPrompt:'Explain traversal.'})}}]}))}).listen(8080,'0.0.0.0')`
 start(`${id}-llm`,['--network-alias','llm-fixture','--entrypoint','node','mindecho-qa-api:local','-e',fixture])
 const jwt=randomBytes(32).toString('hex')
 await writeFile(join(temp,'api.env'),`NODE_ENV=production\nJWT_SECRET=${jwt}\nMONGODB_URI=mongodb://mongodb:27017/qa_isolated\nOPENAI_API_KEY=qa-fixture-only\nOPENAI_BASE_URL=http://llm-fixture:8080\nEMBEDDING_ENABLED=false\nENABLE_WORKERS=false\nDEMO_ACCOUNT_ENABLED=false\nPAYMENT_PROVIDER=mock\nHOST=0.0.0.0\nPORT=3000\n`,{mode:0o600})
 start(`${id}-api`,['--network-alias','mindecho-api','--env-file',join(temp,'api.env'),'-p','127.0.0.1::3000','mindecho-qa-api:local'])
 start(`${id}-api2`,['--env-file',join(temp,'api.env'),'-p','127.0.0.1::3000','mindecho-qa-api:local'])
 apiBase=`http://127.0.0.1:${port(`${id}-api`,3000)}/api/v1`;secondBase=`http://127.0.0.1:${port(`${id}-api2`,3000)}/api/v1`
 await test('CTR-01: production API starts with isolated MongoDB and runs as non-root',async()=>{await wait(`${apiBase}/health`);await wait(`${secondBase}/health`);assert.notEqual(docker(['exec',`${id}-api`,'id','-u']),'0');assert.equal((await (await fetch(`${apiBase}/health`)).json()).database,'connected');return {replicas:2}})
 await test('CTR-02: production image excludes local environment and agent credentials',async()=>{docker(['exec',`${id}-api`,'sh','-c','test ! -e /app/apps/api/.env && test ! -d /app/.aws && test ! -d /app/.codex']);return {}})
 await test('CTR-03: production authentication, access isolation and mock-billing protection',async()=>{
  const register=async email=>{const r=await fetch(`${apiBase}/auth/register`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Container QA',email,password:'SyntheticPassword123!'})});assert.equal(r.status,201);return r.json()}
  const owner=await register('container-owner@test.com'),other=await register('container-other@test.com');token=owner.token
  const create=await request('/notes','POST',{title:'BST',subject:'Computer Science',content:'Binary search trees put smaller keys on the left and larger keys on the right.'});assert.equal(create.status,201);noteId=(await create.json()).id
  assert.equal((await fetch(`${apiBase}/notes/${noteId}`,{headers:{Authorization:`Bearer ${other.token}`}})).status,404)
  assert.equal((await fetch(`${apiBase}/notes/${noteId}`)).status,401)
  assert.equal((await request('/subscriptions/checkout','POST',{planId:'pro',billingCycle:'monthly',paymentToken:'not-a-payment'})).status,503)
  assert.equal((await fetch(`${apiBase}/auth/demo-login`,{method:'POST'})).status,404)
  return {}
 })
 await test('CTR-04: distributed quiz finalization and retry schedule exactly once',async()=>{
  const session=await (await request(`/notes/${noteId}/practice-session`,'POST',{count:3})).json()
  const answer=q=>({noteId,sessionId:session.sessionId,questionId:q.id,explanationText:'Smaller keys go left and larger keys go right. Inorder traversal returns sorted keys.'})
  for(let i=0;i<2;i++)assert.equal((await request('/evaluations/feynman','POST',answer(session.questions[i]),i?secondBase:apiBase)).status,200)
  const final=answer(session.questions[2]);const responses=await Promise.all([request('/evaluations/feynman','POST',final),request('/evaluations/feynman','POST',final,secondBase)])
  assert.ok(responses.every(r=>[200,409].includes(r.status)));assert.ok(responses.some(r=>r.status===200))
  assert.equal((await request('/evaluations/feynman','POST',final,secondBase)).status,200)
  const note=await (await request(`/notes/${noteId}`)).json();assert.equal(note.practiceCount,1);assert.ok(note.nextReviewDate)
  return {concurrentStatuses:responses.map(r=>r.status),practiceCount:note.practiceCount}
 })
 await test('CTR-05: actual production web image serves SPA and proxies API',async()=>{
  start(`${id}-web`,['-p','127.0.0.1::80','mindecho-qa-web:local'])
  const web=`http://127.0.0.1:${port(`${id}-web`,80)}`;await wait(web)
  assert.equal((await fetch(web+'/calendar')).status,200)
  const html=await(await fetch(web)).text();const asset=html.match(/src="([^"]+\.js)"/)[1]
  assert.equal((await fetch(web+asset)).status,200);assert.equal((await fetch(web+'/api/v1/health')).status,200)
  docker(['exec',`${id}-web`,'nginx','-t']);return {}
 })
 await test('LOAD-01: authenticated read traffic across two production API replicas',async()=>{
  for(let i=0;i<19;i++)assert.equal((await request('/notes','POST',{title:`Topic ${i}`,subject:i%2?'Biology':'Computer Science',content:'Synthetic isolated study material for bounded read-load testing.'})).status,201)
  const paths=['/notes','/subjects','/dashboard/summary','/calendar/revisions','/analytics/retention?range=30'];const times=[],statuses={};let completed=0
  const started=performance.now();const duration=Number(process.env.QA_SOAK_MS||30000);assert.ok(duration>=1000&&duration<=120000);const until=started+duration
  await Promise.all(Array.from({length:10},async(_,worker)=>{while(performance.now()<until&&completed<5000){const start=performance.now();const r=await request(paths[completed++%paths.length],'GET',undefined,worker%2?secondBase:apiBase);await r.arrayBuffer();times.push(performance.now()-start);statuses[r.status]=(statuses[r.status]||0)+1;await delay(process.env.QA_SOAK_MS?150:20)}}))
  times.sort((a,b)=>a-b);assert.equal(Object.keys(statuses).join(','),'200');assert.ok(times[Math.floor(times.length*.95)]<1000)
  assert.equal((await(await request('/notes')).json()).length,20)
  return {requests:times.length,concurrency:10,durationMs:Math.round(performance.now()-started),p50Ms:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)],statuses,acceptance:'zero request errors; p95 below 1000 ms on this local machine; not production capacity'}
 })
 await test('CTR-06: weak JWT configuration prevents production startup',async()=>{
  const name=`${id}-weak`;containers.push(name)
  const r=spawnSync('docker',['run','--name',name,'--network',id,'--env-file',join(temp,'api.env'),'--env','JWT_SECRET=short','mindecho-qa-api:local'],{encoding:'utf8',timeout:15000})
  assert.notEqual(r.status,0);assert.match(r.stderr+r.stdout,/JWT_SECRET/);return {}
 })
 await test('S3-01: real S3 adapter round-trips audio and resources against isolated S3Mock',async()=>{
  const secret=randomBytes(24).toString('hex');await writeFile(join(temp,'s3.env'),`MINIO_ROOT_USER=qa-audit\nMINIO_ROOT_PASSWORD=${secret}\n`,{mode:0o600})
  start(`${id}-minio`,['--env-file',join(temp,'s3.env'),'-p','127.0.0.1::9090','adobe/s3mock:latest'])
  const endpoint=`http://127.0.0.1:${port(`${id}-minio`,9090)}`;await wait(endpoint+'/')
  Object.assign(process.env,{NODE_ENV:'test',AUDIO_STORAGE:'s3',S3_ENDPOINT:endpoint,S3_ACCESS_KEY:'qa-audit',S3_SECRET_KEY:secret,S3_BUCKET:'qa-only',S3_REGION:'us-east-1'})
  const {S3Client,CreateBucketCommand}=await import('@aws-sdk/client-s3');const client=new S3Client({endpoint,region:'us-east-1',forcePathStyle:true,credentials:{accessKeyId:'qa-audit',secretAccessKey:secret}})
  await client.send(new CreateBucketCommand({Bucket:'qa-only'}));client.destroy()
  const {getAudioStorage}=await import('../../apps/api/src/shared/storage/audio-storage.ts');const storage=getAudioStorage();const bytes=Buffer.from('synthetic-qa-audio')
  const audio=await storage.save('qa-user','qa-evaluation',bytes,'wav');assert.deepEqual((await storage.read(audio)).buffer,bytes)
  const resource=await storage.saveResource('qa-user','qa-resource',Buffer.from('Synthetic study resource'),'txt','text/plain');assert.equal((await storage.read(resource)).buffer.toString(),'Synthetic study resource')
  await storage.delete(audio);await storage.delete(resource);await assert.rejects(storage.read(audio))
  return {backend:'local Adobe S3Mock HTTP API; actual adapter network calls verified, no cloud S3 or configured external bucket touched'}
 })
 await test('CTR-07: database outage marks readiness unhealthy while process remains live',async()=>{
  docker(['stop','--time','2',`${id}-mongo`])
  try{
   await delay(1000)
   const response=await fetch(`${apiBase}/health`,{signal:AbortSignal.timeout(15000)})
   const body=await response.json()
   assert.equal(body.status,'degraded')
   assert.equal(response.status,503)
   assert.equal((await fetch(`${apiBase}/health/live`)).status,200)
   return {readinessStatus:response.status}
  }finally{docker(['start',`${id}-mongo`]);await wait(`${apiBase}/health`)}
 })

}catch(error){console.error('Isolated container testing stopped:',String(error.message).slice(0,300));process.exitCode=1}
finally{
 for(const name of containers.reverse())try{docker(['rm','-f','-v',name])}catch{}
 if(networkCreated)try{docker(['network','rm',id])}catch{}
 await rm(temp,{recursive:true,force:true})
 await writeFile('artifacts/qa/further/container-results.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2))
}
function request(path,method='GET',body,base=apiBase){return fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)})}
