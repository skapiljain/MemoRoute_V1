import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
const temp=await mkdtemp(join(tmpdir(),'mindecho-compose-'))
try{
 await mkdir(join(temp,'apps/api'),{recursive:true})
 const jwt=randomBytes(32).toString('hex')
 await writeFile(join(temp,'docker-compose.yml'),await readFile('docker-compose.yml'))
 await writeFile(join(temp,'apps/api/.env'),`JWT_SECRET=${jwt}\nOPENAI_API_KEY=synthetic-fixture-only\n`,{mode:0o600})
 const processEnv={...process.env};delete processEnv.DEMO_ACCOUNT_ENABLED;delete processEnv.DEMO_ACCOUNT_PASSWORD
 const config=JSON.parse(execFileSync('docker',['compose','-f',join(temp,'docker-compose.yml'),'config','--format','json'],{encoding:'utf8',env:processEnv}))
 const env=config.services.api.environment
 assert.equal(env.JWT_SECRET,jwt);assert.equal(String(env.DEMO_ACCOUNT_ENABLED),'false');assert.ok(!env.DEMO_ACCOUNT_PASSWORD)
 const result={name:'COMPOSE-01: actual Compose config preserves file-provided JWT and disables demo defaults',status:'PASS',jwtSource:'temporary synthetic env_file',demoEnabled:false,defaultDemoPasswordPresent:false}
 await writeFile('artifacts/qa/further/compose-security.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result))
}finally{await rm(temp,{recursive:true,force:true})}
