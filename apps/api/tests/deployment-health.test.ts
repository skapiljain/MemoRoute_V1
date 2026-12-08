import {afterAll,beforeAll,describe,expect,it,vi} from 'vitest'
import type {FastifyInstance} from 'fastify'
import {buildApp} from '../src/app.js'
import * as database from '../src/db/connection.js'

describe('Deployment health contracts',()=>{
 let app:FastifyInstance
 beforeAll(async()=>{app=await buildApp()})
 afterAll(async()=>{await app.close()})
 it('QA-028: readiness returns 503 when the database is unavailable',async()=>{
  vi.spyOn(database,'pingDatabase').mockResolvedValue(false)
  const response=await app.inject({method:'GET',url:'/api/v1/health'})
  expect(response.statusCode).toBe(503)
  expect(response.json().status).toBe('degraded')
 })
 it('QA-028: liveness remains available independently of the database',async()=>{
  vi.spyOn(database,'pingDatabase').mockResolvedValue(false)
  const response=await app.inject({method:'GET',url:'/api/v1/health/live'})
  expect(response.statusCode).toBe(200)
  expect(response.json().status).toBe('alive')
 })
})
