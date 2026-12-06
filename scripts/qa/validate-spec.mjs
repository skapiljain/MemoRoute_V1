import {readFile,writeFile} from 'node:fs/promises'
import YAML from '/tmp/mindecho-qa-infra/node_modules/yaml/dist/index.js'
const doc=YAML.parseDocument(await readFile('apps/api/openapi/spec.yaml','utf8'))
const errors=doc.errors.map(e=>e.message)
let operations=0
if(!errors.length){const spec=doc.toJSON();for(const[path,item]of Object.entries(spec.paths))for(const[method,operation]of Object.entries(item)){if(['get','post','put','patch','delete','options','head'].includes(method)){operations++;if(!operation.responses||!Object.keys(operation.responses).length)errors.push(`${method.toUpperCase()} ${path}: missing responses`)}}}
const result={name:'SPEC-01: OpenAPI YAML has unique keys and responses for every operation',status:errors.length?'FAIL':'PASS',operations,errors}
await writeFile(process.env.QA_SPEC_OUTPUT||'artifacts/qa/further/spec.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));if(errors.length)process.exitCode=1
