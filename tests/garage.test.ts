import {expect,it} from 'vitest'
import {setup} from './online-helpers.ts'

it('Garagem cobra no avanço e libera veículos após entrega e manutenção',async()=>{
 const session=setup()
 try{
  const game=(await session.call('/games',{requestId:'create',name:'Garage PMC',seed:'garage'})).data
  const path='/games/'+game.id
  const garage=async()=>(await session.call(path+'/garage')).data
  const action=async(route:string,requestId:string,body={})=>{
   const {stateVersion}=await garage()
   return session.call(path+route,{requestId,expectedVersion:stateVersion,...body})
  }
  const advance=(turns:number,requestId:string)=>action('/advance',requestId,{turns,stopOnImportant:false})

  const starting=await garage()
  expect(starting.catalog.map((model:{level:number})=>model.level)).toEqual([1,2,3])
  expect(starting.fleet).toEqual([])
  const cash=(await session.call(path)).data.cashCents
  const purchase=await action('/garage/purchases','buy',{catalogId:'car-1'})
  expect(purchase.data).toMatchObject({queued:true,costCents:250000,dueTurn:4})
  expect((await session.call(path)).data.cashCents).toBe(cash)
  expect((await garage()).fleet).toEqual([])

  await advance(1,'commit-buy')
  const id='vehicle-buy'
  const maintenanceRoute='/garage/'+id+'/maintenance'
  expect((await garage()).fleet[0]).toMatchObject({id,status:'in_delivery',dueTurn:4})
  expect((await action(maintenanceRoute,'too-early')).data.code).toBe('VEHICLE_UNAVAILABLE')
  await advance(3,'deliver')
  expect((await garage()).fleet[0]).toMatchObject({id,status:'available',condition:100,dueTurn:null})
  session.db.prepare('UPDATE online_vehicles SET condition=80 WHERE id=?').run(id)
  expect((await action(maintenanceRoute,'service')).data).toMatchObject({queued:true,costCents:25000,dueTurn:8})
  expect((await action(maintenanceRoute,'duplicate')).data.code).toBe('ORDER_ALREADY_PENDING')
  await advance(1,'commit-service')
  expect((await garage()).fleet[0]).toMatchObject({status:'maintenance',condition:80,dueTurn:8})
  expect((await action(maintenanceRoute,'busy')).data.code).toBe('VEHICLE_UNAVAILABLE')
  await advance(3,'complete-service')
  expect((await garage()).fleet[0]).toMatchObject({status:'available',condition:100,dueTurn:null})
  const ledger=(await session.call(path+'/finances/ledger')).data
  expect(ledger.filter((row:{entryType:string})=>row.entryType.startsWith('vehicle_'))).toEqual(expect.arrayContaining([
   expect.objectContaining({entryType:'vehicle_purchase',amountCents:-250000}),
   expect.objectContaining({entryType:'vehicle_maintenance',amountCents:-25000}),
  ]))
  expect(ledger.filter((row:{entryType:string})=>row.entryType.startsWith('vehicle_'))).toHaveLength(2)
 }finally{session.db.close()}
})
