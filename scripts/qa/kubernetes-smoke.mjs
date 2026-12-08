// Requires the disposable mindecho-qa-further kind cluster and its explicit private kubeconfig.
import {randomBytes} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const kubeconfig='/tmp/mindecho-qa-kubeconfig',context='kind-mindecho-qa-further'
const k=(args,options={})=>execFileSync('kubectl',['--kubeconfig',kubeconfig,'--context',context,...args],{encoding:'utf8',maxBuffer:4*1024*1024,...options}).trim()
const results=[]
async function test(name,fn){try{const data=await fn();results.push({name,status:'PASS',...data});console.log('PASS',name)}catch(e){results.push({name,status:'FAIL',message:String(e.message).slice(0,400)});console.log('FAIL',name);throw e}}
try{
 const cfg=JSON.parse(k(['config','view','--minify','-o','json']));assert.match(cfg.clusters[0].cluster.server,/^https:\/\/127\.0\.0\.1:/)
 k(['apply','-f','k8s/namespace.yaml']);k(['apply','-f','k8s/mongodb.yaml'])
 await test('K8S-01: actual MongoDB manifest provisions a persistent claim and becomes ready',async()=>{
  k(['-n','mindecho','rollout','status','deployment/mindecho-mongodb','--timeout=60s'])
  const pvc=JSON.parse(k(['-n','mindecho','get','pvc','mindecho-mongodb-data','-o','json']));assert.equal(pvc.status.phase,'Bound')
  return {storage:pvc.spec.resources.requests.storage,storageClass:pvc.spec.storageClassName}
 })
 const shell=js=>k(['-n','mindecho','exec','deployment/mindecho-mongodb','--','mongosh','--quiet','--eval',js])
 await test('K8S-02: pod replacement preserves synthetic database records',async()=>{
  shell("db.getSiblingDB('qa_audit').samples.replaceOne({_id:'audit-sample'}, {_id:'audit-sample',value:42}, {upsert:true})")
  const before=JSON.parse(k(['-n','mindecho','get','pods','-l','app=mindecho-mongodb','-o','json'])).items[0].metadata.uid
  k(['-n','mindecho','delete','pods','-l','app=mindecho-mongodb','--wait=true','--timeout=60s'])
  k(['-n','mindecho','rollout','status','deployment/mindecho-mongodb','--timeout=60s'])
  const after=JSON.parse(k(['-n','mindecho','get','pods','-l','app=mindecho-mongodb','-o','json'])).items[0].metadata.uid
  assert.notEqual(before,after);assert.equal(shell("db.getSiblingDB('qa_audit').samples.findOne({_id:'audit-sample'}).value"),'42')
  return {podReplaced:true,valueAfterReplacement:42}
 })
 await test('K8S-03: mongodump archive restores into a separate synthetic database',async()=>{
  const backup=execFileSync('kubectl',['--kubeconfig',kubeconfig,'--context',context,'-n','mindecho','exec','deployment/mindecho-mongodb','--','mongodump','--db','qa_audit','--archive'],{maxBuffer:4*1024*1024,stdio:['pipe','pipe','pipe']})
  execFileSync('kubectl',['--kubeconfig',kubeconfig,'--context',context,'-n','mindecho','exec','-i','deployment/mindecho-mongodb','--','mongorestore','--archive','--nsFrom=qa_audit.*','--nsTo=qa_restored.*'],{input:backup,stdio:['pipe','pipe','pipe']})
  assert.equal(shell("db.getSiblingDB('qa_restored').samples.findOne({_id:'audit-sample'}).value"),'42')
  return {archiveBytes:backup.length,restoredValue:42,scope:'synthetic data in disposable local cluster; not migration of production data'}
 })
 await test('K8S-04: production API/web manifests roll out and proxy health',async()=>{
  const {default:YAML}=await import('/tmp/mindecho-qa-infra/node_modules/yaml/dist/index.js')
  execFileSync('/tmp/mindecho-kind',['load','docker-image','--name','mindecho-qa-further','mindecho-qa-api:local','mindecho-qa-web:local'],{stdio:'pipe'})
  k(['apply','-f','k8s/configmap.yaml'])
  const secret={apiVersion:'v1',kind:'Secret',metadata:{name:'mindecho-secrets',namespace:'mindecho'},type:'Opaque',stringData:{JWT_SECRET:randomBytes(32).toString('hex'),OPENAI_API_KEY:'qa-unused-synthetic-key',EMBEDDING_ENABLED:'false',DEMO_ACCOUNT_ENABLED:'false'}}
  k(['apply','-f','-'],{input:JSON.stringify(secret)})
  for(const [file,image] of [['k8s/api-deployment.yaml','mindecho-qa-api:local'],['k8s/web-deployment.yaml','mindecho-qa-web:local']]){
   const docs=YAML.parseAllDocuments(await readFile(file,'utf8')).map(d=>d.toJSON())
   for(const doc of docs){if(doc.kind==='Deployment'){doc.spec.template.spec.containers[0].image=image;doc.spec.template.spec.containers[0].imagePullPolicy='Never'}k(['apply','-f','-'],{input:JSON.stringify(doc)})}
  }
  for(const name of ['mindecho-api','mindecho-web'])k(['-n','mindecho','rollout','status',`deployment/${name}`,'--timeout=60s'])
  const r=k(['-n','mindecho','exec','deployment/mindecho-api','--','node','-e',"fetch('http://mindecho-web:8088/api/v1/health').then(async r=>{console.log(r.status);process.exit(r.status===200?0:1)})"])
  assert.equal(r,'200');return {scope:'unchanged app manifests with QA image override and generated local secret; local cluster only'}
 })
 await test('K8S-05: database outage removes API readiness without restarting its live process',async()=>{
  const apiPod=()=>JSON.parse(k(['-n','mindecho','get','pods','-l','app=mindecho-api','-o','json'])).items[0]
  const before=apiPod().status.containerStatuses[0].restartCount
  k(['-n','mindecho','scale','deployment/mindecho-mongodb','--replicas=0'])
  try{
   let ready=true
   for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,2000));ready=apiPod().status.containerStatuses[0].ready;if(!ready)break}
   assert.equal(ready,false)
   assert.equal(apiPod().status.containerStatuses[0].restartCount,before)
   const status=k(['-n','mindecho','exec','deployment/mindecho-api','--','node','-e',"fetch('http://localhost:3000/api/v1/health/live').then(r=>console.log(r.status))"])
   assert.equal(status,'200');return {notReadyDuringOutage:true,unchangedRestartCount:before,livenessStatus:200}
  }finally{k(['-n','mindecho','scale','deployment/mindecho-mongodb','--replicas=1']);for(const name of ['mindecho-mongodb','mindecho-api'])k(['-n','mindecho','rollout','status',`deployment/${name}`,'--timeout=60s'])}
 })

}catch(e){console.error('Isolated Kubernetes checks:',String(e.message).slice(0,200));process.exitCode=1}
finally{await writeFile('artifacts/qa/further/kubernetes-results.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2))}
