import {expect,it} from 'vitest'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setup} from './online-helpers.ts'

it('campanha nova: compras, duas mobilizações, cancelamento, reabertura e troca real de líder',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'pmc-formations-'))
 const filename=join(dir,'campaign.sqlite')
 let s=setup(undefined,new DatabaseSync(filename))
 try{
  const game=(await s.call('/games',{requestId:'new',name:'Phase 7 PMC',seed:'integration-formations'})).data
  const path='/games/'+game.id
  const action=async(url:string,requestId:string,body:any={})=>s.call(path+url,{requestId,expectedVersion:(await s.call(path)).data.stateVersion,...body})
  const advance=(id:string,turns=1)=>action('/advance',id,{turns,stopOnImportant:false})
  const people=async()=>(await s.call(path+'/personnel')).data
  const candidates=(await people()).candidates.slice(0,5)
  expect(candidates).toHaveLength(5)
  const ids=candidates.map((c:any)=>'operator-'+c.id)
  for(const [index,candidate] of candidates.slice(0,4).entries())expect((await action('/recruitment/hire','hire-'+index,{candidateId:candidate.id})).status).toBe(201)
  expect((await action('/equipment/purchases','purchase',{catalogId:'combat-1',quantity:2})).status).toBe(201)
  expect((await advance('delivery',4)).data.status).toBe('completed')
  expect((await people()).operators).toHaveLength(4)
  s.db.prepare("UPDATE online_hq_modules SET level=2 WHERE game_id=? AND type='administration'").run(game.id)
  expect((await action('/recruitment/hire','hire-4',{candidateId:candidates[4].id})).status).toBe(201)
  expect((await advance('extra-hire')).data.status).toBe('completed')
  expect((await people()).operators).toHaveLength(5)
  const kits=(await s.call(path+'/equipment/inventory')).data.filter((kit:any)=>kit.ready&&kit.category==='combat')
  expect(kits).toHaveLength(2)
  // Isolate the dynamic formation rules with two equal, low-risk offers and two operation slots.
  s.db.prepare("UPDATE online_hq_modules SET level=2 WHERE game_id=? AND type='operations'").run(game.id)
  const offer=(await s.call(path+'/contracts')).data.find((c:any)=>c.type==='security'&&c.minimumOperators===2)
  expect(offer).toBeDefined()
  s.db.prepare('UPDATE online_contracts SET difficulty=1,risk=1 WHERE id=?').run(offer.id)
  s.db.prepare(`INSERT INTO online_contracts (game_id,id,type,title,region_id,client_id,source,origin_event_id,offered_turn,expires_turn,difficulty,risk,intel_json,reward_cents,minimum_operators,status)
   SELECT game_id,'second',type,title,region_id,client_id,source,origin_event_id,offered_turn,expires_turn,difficulty,risk,intel_json,reward_cents,minimum_operators,'available' FROM online_contracts WHERE id=?`).run(offer.id)
  const a='/contracts/'+offer.id,b='/contracts/second'
  expect((await action(a+'/accept','accept-a')).status).toBe(200)
  expect((await action(b+'/accept','accept-b')).status).toBe(200)
  s.db.prepare("INSERT INTO online_vehicles (game_id,id,catalog_id,condition,status) VALUES (?,'small-car','car-1',100,'available')").run(game.id)
  const overcrowded=await s.call(path+a+'/plan',{memberIds:ids,leaderId:ids[0],equipmentIds:[kits[0].id],vehicleId:'small-car'})
  expect(overcrowded.data.code).toBe('TRANSPORT_CAPACITY')
  const first={memberIds:ids.slice(0,2),leaderId:ids[0],deputyId:ids[1],equipmentIds:[kits[0].id]}
  const second={memberIds:ids.slice(2,4),leaderId:ids[2],deputyId:ids[3],equipmentIds:[kits[1].id]}
  expect((await action(a+'/start','start-a',first)).status).toBe(201)
  expect((await action(b+'/start','overlap',{...second,memberIds:[ids[0],ids[3]],leaderId:ids[0]})).status).toBeGreaterThanOrEqual(400)
  expect((await action(b+'/start','start-b',second)).status).toBe(201)
  expect((await action('/orders/start-b/cancel','cancel-b')).status).toBe(200)
  expect((await people()).operators.find((op:any)=>op.id===ids[2]).pendingMission).toBeNull()
  expect((await action(b+'/start','start-b-again',second)).status).toBe(201)
  const before=(await people()).operators.map((op:any)=>op.pendingMission)
  s.db.close();s=setup(undefined,new DatabaseSync(filename))
  expect((await people()).operators.map((op:any)=>op.pendingMission)).toEqual(before)
  expect((await advance('deploy')).data.status).toBe('completed')
  const operations=(await s.call(path+'/operations')).data.missions
  expect(operations).toHaveLength(2)
  expect(new Set(operations.flatMap((m:any)=>m.crew.map((c:any)=>c.operatorId))).size).toBe(4)
  expect(s.db.prepare("SELECT count(*) n FROM online_reservations WHERE kind='mission'").get()).toMatchObject({n:4})
  s.db.prepare('UPDATE online_operators SET health=65 WHERE id=?').run(ids[0])
  s.db.prepare('UPDATE online_operators SET fatigue=20 WHERE id=?').run(ids[4])
  expect((await advance('promote')).data.status).toBe('completed')
  const resting=(await people()).operators.find((op:any)=>op.id===ids[4])
  expect(resting.reservation).toBeNull()
  expect(resting.fatigue).toBeLessThan(20)
  const mission=(await s.call(path+'/missions/mission-start-a')).data
  expect(mission.leaderId).toBe(ids[1])
  expect(mission.crew.find((c:any)=>c.operatorId===ids[0]).role).toBe('leader')
  expect((await s.call(path+'/missions/mission-start-a/reports')).data.some((r:any)=>r.outcome==='leadership_change')).toBe(true)
  s.db.close();s=setup(undefined,new DatabaseSync(filename))
  expect((await s.call(path+'/missions/mission-start-a')).data.leaderId).toBe(ids[1])
  expect(s.db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
 }finally{s.db.close();rmSync(dir,{recursive:true,force:true})}
})
