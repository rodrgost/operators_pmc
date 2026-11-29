import {expect,it} from 'vitest'
import {setup} from './online-helpers.ts'
import {equipmentPlan} from '../worker/logistics.ts'
import {useMissionVehicle,vehicleType,type Vehicle} from '../packages/engine/garage.ts'
import {seedLogistics} from '../packages/engine/logistics.ts'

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
  expect(starting.catalog.map((model:{type:string;level:number})=>model.type+'-'+model.level)).toEqual([
   'car-1','car-2','car-3','helicopter-1','helicopter-2','helicopter-3','airplane-1','airplane-2','airplane-3',
  ])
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

it('aplica compatibilidade, carga e fadiga conforme a função de cada tipo de veículo',()=>{
 const logistics=seedLogistics(0)
 logistics.equipment.push(
  {id:'combat',catalog_id:'combat-1',status:'available',condition:100,supplies:100},
  {id:'technical',catalog_id:'technical-1',status:'available',condition:100,supplies:100},
  {id:'medic',catalog_id:'medical-1',status:'available',condition:100,supplies:100},
 )
 const addVehicle=(catalogId:string)=>{
  const vehicle:Vehicle={id:catalogId,catalog_id:catalogId,condition:100,status:'available' as const,due_turn:null,mission_id:null}
  logistics.vehicles.push(vehicle)
  return vehicle
 }
 const helicopter=addVehicle('helicopter-1'),airplane=addVehicle('airplane-3')
 expect(equipmentPlan(logistics,'rescue',['medic'],helicopter.id).loadCapacity).toBe(12)
 expect(equipmentPlan(logistics,'recovery',['technical'],airplane.id).loadCapacity).toBe(26)
 expect(equipmentPlan(logistics,'extraction',['combat'],helicopter.id).loadCapacity).toBe(12)
 expect(equipmentPlan(logistics,'extraction',['combat'],airplane.id).loadCapacity).toBe(26)
 expect(()=>equipmentPlan(logistics,'security',['combat'],helicopter.id)).toThrow(expect.objectContaining({code:'VEHICLE_INCOMPATIBLE'}))
 expect(()=>equipmentPlan(logistics,'rescue',['medic'],airplane.id)).toThrow(expect.objectContaining({code:'VEHICLE_INCOMPATIBLE'}))
 helicopter.mission_id='rescue'
 expect(useMissionVehicle(logistics.vehicles,'rescue',0,3,4)).toMatchObject({fatigueReduction:4})
 expect(useMissionVehicle(logistics.vehicles,'rescue',1,3,4)).toBeNull()
 expect(useMissionVehicle(logistics.vehicles,'rescue',3,3,4)).toMatchObject({fatigueReduction:4,condition:90})
})

it('aeronaves têm prazos de entrega e manutenção próprios no fluxo de ordens',async()=>{
 const session=setup()
 try{
  const game=(await session.call('/games',{requestId:'create',name:'Air Transport PMC',seed:'garage-air'})).data
  const path='/games/'+game.id
  const garage=async()=>(await session.call(path+'/garage')).data
  const action=async(route:string,requestId:string,body={})=>session.call(path+route,{
   requestId,expectedVersion:(await garage()).stateVersion,...body,
  })
  const families=['helicopter','airplane']
  for(const type of families){
   const catalogId=type+'-1'
   const model=vehicleType(catalogId)!
   const order=await action('/garage/purchases','buy-'+type,{catalogId})
   expect(order.data).toMatchObject({queued:true,dueTurn:model.deliveryTurns,costCents:model.priceCents})
  }
  await action('/advance','deliver',{turns:8,stopOnImportant:false})
  for(const type of families){
   const model=vehicleType(type+'-1')!
   const selected=(await garage()).fleet.find((vehicle:{type:string})=>vehicle.type===type)
   expect(selected).toMatchObject({status:'available',maintenanceTurns:model.maintenanceTurns})
   const service=await action('/garage/'+selected.id+'/maintenance','service-'+type)
   expect(service.data).toMatchObject({queued:true,dueTurn:8+model.maintenanceTurns,costCents:Math.ceil(model.priceCents*0.02)})
  }
 }finally{session.db.close()}
})
