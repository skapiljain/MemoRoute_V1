// Explicit small live adapter checks using synthetic data. Never write to configured databases or buckets.
import dotenv from 'dotenv'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
dotenv.config({path:'apps/api/.env'})
process.env.NODE_ENV='test'
process.env.EMBEDDING_ENABLED='true'
const output=[]
const {env}=await import('../../apps/api/src/config/env.ts')
const {createLLMProvider,createSTTProvider}=await import('../../apps/api/src/shared/ports/index.ts')
const {embedText}=await import('../../apps/api/src/shared/ai/embedding.service.ts')
async function check(name, action){
 const start=performance.now()
 try{const evidence=await action();output.push({name,status:'PASS',durationMs:Math.round(performance.now()-start),...evidence})}
 catch(e){output.push({name,status:'BLOCKED',durationMs:Math.round(performance.now()-start),code:e.code||e.kind||e.name,message:String(e.message).replace(/sk-[A-Za-z0-9_-]+/g,'[REDACTED]').slice(0,250)})}
}
await check('LIVE-01: configured LLM validates a synthetic correct explanation',async()=>{
 const r=await createLLMProvider().evaluateFeynman({topic:'Binary search trees',sourceContent:'A binary search tree puts smaller keys in a node’s left subtree and larger keys in its right subtree. Inorder traversal visits keys in ascending order.',question:'Explain the ordering rule and inorder traversal.',userExplanation:'For every node, its left subtree holds smaller keys, and its right subtree holds larger keys. Visiting the left subtree, then the node, then the right subtree yields the keys in sorted order.'})
 assert.ok(r.correctness>=70);assert.ok(r.subConcepts.length>0)
 return {provider:env.LLM_PROVIDER,correctness:r.correctness,clarity:r.clarity,completeness:r.completeness}
})
await check('LIVE-02: configured embedding service returns a finite vector',async()=>{
 const vector=await embedText('Binary search trees order smaller keys to the left and larger keys to the right.')
 assert.ok(vector.length>0&&vector.every(Number.isFinite));assert.ok(vector.some(v=>v!==0))
 return {dimensions:vector.length}
})
const temp=await mkdtemp(join(tmpdir(),'mindecho-live-speech-'))
try{
 await check('LIVE-03: configured speech service recognizes synthesized audio',async()=>{
  execFileSync('/usr/bin/say',['-o',join(temp,'speech.aiff'),'A binary search tree puts smaller values on the left and larger values on the right.'])
  execFileSync('/usr/bin/afconvert',['-f','WAVE','-d','LEI16@16000',join(temp,'speech.aiff'),join(temp,'speech.wav')])
  const audio=await readFile(join(temp,'speech.wav'))
  const text=await createSTTProvider().transcribe(audio,'audio/wav')
  assert.match(text.toLowerCase(),/binary|search|tree/);assert.match(text.toLowerCase(),/left|right/)
  return {audioBytes:audio.length,transcript:text,source:'macOS synthesized voice; physical microphone not exercised'}
 })
}finally{await rm(temp,{recursive:true,force:true})}
await writeFile('artifacts/qa/further/live-services.json',JSON.stringify(output,null,2)+'\n')
console.log(JSON.stringify(output,null,2))
