import {execFileSync} from 'node:child_process'
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const root=await mkdtemp(join(tmpdir(),'mindecho-context-')),results=[],resources=[]
const d=(args,opts={})=>execFileSync('docker',args,{encoding:'utf8',stdio:['pipe','pipe','pipe'],...opts}).trim()
try{
 for(const mode of ['before','after']){
  const dir=join(root,mode);await mkdir(join(dir,'apps/api'),{recursive:true});await mkdir(join(dir,'.aws'))
  await writeFile(join(dir,'apps/api/.env'),'SYNTHETIC_QA_CANARY=true\n');await writeFile(join(dir,'.aws/credentials'),'SYNTHETIC_QA_CANARY=true\n')
  await writeFile(join(dir,'Dockerfile'),'FROM scratch\nCOPY . /context\n')
  await writeFile(join(dir,'.dockerignore'),mode==='before'?execFileSync('git',['show','a60b717:.dockerignore'],{encoding:'utf8'}):await readFile('.dockerignore','utf8'))
  const tag=`mindecho-qa-context-${mode}:local`,container=`mindecho-qa-context-${mode}-${Date.now()}`;resources.push({tag,container})
  d(['build','-t',tag,dir]);d(['create','--name',container,tag,'/never-started'])
  const archive=execFileSync('docker',['export',container],{maxBuffer:2*1024*1024})
  const names=JSON.parse(execFileSync('python3',['-c','import tarfile,sys,io,json; print(json.dumps(tarfile.open(fileobj=io.BytesIO(sys.stdin.buffer.read())).getnames()))'],{input:archive,encoding:'utf8'}))
  results.push({mode,nestedEnvironmentIncluded:names.includes('context/apps/api/.env'),awsCredentialsIncluded:names.includes('context/.aws/credentials')})
 }
 assert.equal(results[1].nestedEnvironmentIncluded,false);assert.equal(results[1].awsCredentialsIncluded,false)
 assert.ok(results[0].nestedEnvironmentIncluded||results[0].awsCredentialsIncluded)
 results.push({name:'CTX-01: nested secrets excluded from actual Docker build context',status:'PASS',scope:'synthetic canaries only; no real secret files read'})
}finally{
 for(const {tag,container}of resources){try{d(['rm','-f',container])}catch{}try{d(['image','rm',tag])}catch{}}
 await rm(root,{recursive:true,force:true});await writeFile('artifacts/qa/further/docker-context.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2))
}
