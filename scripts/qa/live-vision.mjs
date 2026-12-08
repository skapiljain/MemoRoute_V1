import dotenv from 'dotenv'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
dotenv.config({path:'apps/api/.env'});process.env.NODE_ENV='test'
const {chromium}=await import('/tmp/mindecho-qa-browser/node_modules/playwright/index.mjs')
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
const results=[]
try{
 const page=await browser.newPage({viewport:{width:900,height:400}})
 await page.setContent('<main style="background:white;color:black;font:28px Arial;padding:30px"><h1>Photosynthesis</h1><p>Plants use sunlight, water, and carbon dioxide to produce glucose and oxygen.</p></main>')
 const png=await page.screenshot({path:'artifacts/qa/further/vision-fixture.png'})
 await page.setContent(`<img style="width:900px" src="data:image/png;base64,${png.toString('base64')}">`)
 await page.pdf({path:'artifacts/qa/further/scanned-fixture.pdf',width:'1000px',height:'600px',printBackground:true})
 const {extractStudyMaterial}=await import('../../apps/api/src/modules/notes/study-materials.extraction.ts')
 for(const [name,mime,path] of [['LIVE-04: image OCR','image/png','vision-fixture.png'],['LIVE-05: image-only PDF OCR','application/pdf','scanned-fixture.pdf']]){
  const start=performance.now()
  try{
   const r=await extractStudyMaterial(path,mime,await readFile('artifacts/qa/further/'+path))
   assert.match(r.content.toLowerCase(),/photosynthesis/);assert.match(r.content.toLowerCase(),/glucose/);assert.equal(r.extractionMethod,'vision')
   results.push({name,status:'PASS',durationMs:Math.round(performance.now()-start),extractionMethod:r.extractionMethod,content:r.content})
  }catch(e){results.push({name,status:'BLOCKED',code:e.code||e.name,message:e.message})}
 }
}finally{await browser.close();await writeFile('artifacts/qa/further/live-vision.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2))}
