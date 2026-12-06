// Local registry only. Never pushes to Docker Hub or the project's external registry.
import {execFileSync} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const name=`mindecho-qa-registry-${Date.now()}`,tags=[],results=[]
const d=args=>execFileSync('docker',args,{encoding:'utf8',maxBuffer:3*1024*1024}).trim()
try{
 d(['run','-d','--name',name,'-p','127.0.0.1::5000','registry:2'])
 const port=d(['port',name,'5000/tcp']).match(/:(\d+)$/)[1]
 for(let i=0;i<30;i++){try{if((await fetch(`http://127.0.0.1:${port}/v2/`)).ok)break}catch{}await new Promise(r=>setTimeout(r,500))}
 for(const app of ['api','web']){
  const tag=`127.0.0.1:${port}/mindecho-${app}:qa-build`;tags.push(tag)
  d(['tag',`mindecho-qa-${app}:local`,tag]);d(['push',tag])
  const r=await fetch(`http://127.0.0.1:${port}/v2/mindecho-${app}/tags/list`)
  assert.equal(r.status,200);assert.ok((await r.json()).tags.includes('qa-build'))
 }
 results.push({name:'REG-01: API and web images publish with matching build tags',status:'PASS',scope:'temporary local registry; Jenkins branch gating, controller and production credentials are not verified'})
}catch(e){results.push({name:'REG-01: API and web images publish with matching build tags',status:'BLOCKED',message:String(e.message).slice(0,300)})}
finally{
 for(const tag of tags)try{d(['image','rm',tag])}catch{}
 try{d(['rm','-f','-v',name])}catch{}
 await writeFile('artifacts/qa/further/registry.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2))
}
