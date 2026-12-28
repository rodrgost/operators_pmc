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
  expect(starting).toMatchObject({level:1,serviceCapacity:1,occupiedServiceSlots:0})
  expect(starting.catalog.map((model:{requiredGarageLevel:number})=>model.requiredGarageLevel)).toEqual([1,2,3,2,3,4,4,5,5])
  expect(starting.catalog.map((model:{type:string;level:number})=>model.type+'-'+model.level)).toEqual([
   'car-1','car-2','car-3','helicopter-1','helicopter-2','helicopter-3','airplane-1','airplane-2','airplane-3',
  ])
  expect(starting.fleet).toEqual([])
  expect((await action('/garage/purchases','locked',{catalogId:'helicopter-1'})).data.code).toBe('GARAGE_LEVEL_REQUIRED')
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
  expect((await action(maintenanceRoute,'unnecessary')).data.code).toBe('SERVICE_UNNECESSARY')
  session.db.prepare('UPDATE online_vehicles SET condition=80 WHERE id=?').run(id)
  expect((await action(maintenanceRoute,'service')).data).toMatchObject({queued:true,costCents:0,dueTurn:6})
  expect((await action(maintenanceRoute,'duplicate')).data.code).toBe('ORDER_ALREADY_PENDING')
  await advance(1,'commit-service')
  expect(await garage()).toMatchObject({occupiedServiceSlots:1,fleet:[{status:'maintenance',condition:95,dueTurn:6}]})
  expect((await action(maintenanceRoute,'busy')).data.code).toBe('VEHICLE_UNAVAILABLE')
  await advance(1,'complete-service')
  expect(await garage()).toMatchObject({occupiedServiceSlots:0,fleet:[{status:'available',condition:100,dueTurn:null}]})
  const ledger=(await session.call(path+'/finances/ledger')).data
  expect(ledger.filter((row:{entryType:string})=>row.entryType.startsWith('vehicle_'))).toEqual(expect.arrayContaining([
   expect.objectContaining({entryType:'vehicle_purchase',amountCents:-250000,description:'Compra de veículo'}),
   expect.objectContaining({entryType:'vehicle_maintenance',amountCents:-6250}),
   expect.objectContaining({entryType:'vehicle_maintenance',amountCents:-18750}),
  ]))
  expect(ledger.filter((row:{entryType:string})=>row.entryType.startsWith('vehicle_'))).toHaveLength(3)
 }finally{session.db.close()}
})

it('aplica compatibilidade, carga e fadiga conforme a função de cada tipo de veículo',()=>{
 const logistics=seedLogistics(0)
 logistics.equipment.push(
  {id:'combat',catalog_id:'combat-1',status:'available',condition:100,supplies:100},
  {id:'technical',catalog_id:'explosives-1',status:'available',condition:100,supplies:100},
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
  // Campanhas com a sede ativada antes da expansão não têm a linha da Garagem.
  await garage()
  session.db.prepare("DELETE FROM online_hq_modules WHERE game_id=? AND type='garage'").run(game.id)
  const advance=(turns:number,requestId:string)=>action('/advance',requestId,{turns,stopOnImportant:false})
  const upgrade=(level:number)=>action('/headquarters/modules/garage/upgrade','upgrade-'+level)
  expect((await upgrade(2)).data).toMatchObject({queued:true,dueTurn:6})
  expect((await action('/garage/purchases','too-early',{catalogId:'helicopter-1'})).data.code).toBe('GARAGE_LEVEL_REQUIRED')
  await advance(6,'complete-2')
  expect(await garage()).toMatchObject({level:2,serviceCapacity:2})
  expect((await upgrade(3)).data).toMatchObject({queued:true,dueTurn:18})
  await advance(12,'complete-3')
  expect((await upgrade(4)).data).toMatchObject({queued:true,dueTurn:36})
  await advance(18,'complete-4')
  expect(await garage()).toMatchObject({level:4,serviceCapacity:4})
  const families=['helicopter','airplane']
  for(const type of families){
   const catalogId=type+'-1'
   const model=vehicleType(catalogId)!
   const order=await action('/garage/purchases','buy-'+type,{catalogId})
   expect(order.data).toMatchObject({queued:true,dueTurn:36+model.deliveryTurns,costCents:model.priceCents})
  }
  await advance(8,'deliver')
  session.db.prepare('UPDATE online_vehicles SET condition=40').run()
  for(const type of families){
   const model=vehicleType(type+'-1')!
   const selected=(await garage()).fleet.find((vehicle:{type:string})=>vehicle.type===type)
   expect(selected).toMatchObject({status:'available',repairConditionPerDay:model.repairConditionPerDay})
   const service=await action('/garage/'+selected.id+'/maintenance','service-'+type)
   expect(service.data).toMatchObject({queued:true,dueTurn:44+Math.ceil(60/(model.repairConditionPerDay*2.4)),costCents:0})
  }
  await advance(1,'start-services')
  expect(await garage()).toMatchObject({occupiedServiceSlots:2})
  const fleet=(await garage()).fleet
  expect(fleet.find((v:any)=>v.type==='helicopter').condition).toBe(64)
  expect(fleet.find((v:any)=>v.type==='airplane').condition).toBe(59.2)
  expect((await upgrade(5)).data).toMatchObject({queued:true,dueTurn:69})
  await advance(24,'complete-5')
  expect(await garage()).toMatchObject({level:5,serviceCapacity:5,occupiedServiceSlots:0})
  expect((await upgrade(6)).data.code).toBe('UPGRADE_UNAVAILABLE')
 }finally{session.db.close()}
})

it('uma compra planejada antes da expansão da Garagem ainda pode ser confirmada',async()=>{
 const session=setup()
 try{
  const {id}=(await session.call('/games',{requestId:'create',name:'Legacy Garage PMC',seed:'legacy-garage'})).data
  const path='/games/'+id
  const garage=async()=>(await session.call(path+'/garage')).data
  await garage()
  session.db.prepare("UPDATE online_hq_modules SET level=4 WHERE game_id=? AND type='garage'").run(id)
  const purchase=await session.call(path+'/garage/purchases',{
   requestId:'existing-order',expectedVersion:(await garage()).stateVersion,catalogId:'airplane-1',
  })
  expect(purchase.data).toMatchObject({queued:true})
  session.db.prepare("DELETE FROM online_hq_modules WHERE game_id=? AND type='garage'").run(id)
  expect(await garage()).toMatchObject({level:1,pendingOrders:[{id:'existing-order'}]})
  const advance=await session.call(path+'/advance',{
   requestId:'confirm',expectedVersion:(await garage()).stateVersion,turns:8,stopOnImportant:false,
  })
  expect(advance.data.status).toBe('completed')
  expect(await garage()).toMatchObject({level:1,fleet:[{catalogId:'airplane-1',status:'available'}]})
 }finally{session.db.close()}
})
