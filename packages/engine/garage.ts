const vehicleFamilies={
 car:{name:'Carro',deliveryTurns:4,maintenanceTurns:4,missionTypes:null},
 helicopter:{name:'Helicóptero',deliveryTurns:6,maintenanceTurns:6,missionTypes:['reconnaissance','extraction','rescue']},
 airplane:{name:'Avião',deliveryTurns:8,maintenanceTurns:8,missionTypes:['extraction','recovery']},
}

export type VehicleFamily=keyof typeof vehicleFamilies

const requiredGarageLevels:Record<VehicleFamily,number[]>={
 car:[1,2,3],
 helicopter:[2,3,4],
 airplane:[4,5,5],
}

const vehicleLevels:Record<VehicleFamily,{priceCents:number;loadBonus:number;operatorCapacity:number;fatigueReduction:number}[]>={
 car:[
  {priceCents:250000,loadBonus:4,operatorCapacity:4,fatigueReduction:1},
  {priceCents:450000,loadBonus:8,operatorCapacity:5,fatigueReduction:2},
  {priceCents:700000,loadBonus:12,operatorCapacity:6,fatigueReduction:3},
 ],
 helicopter:[
  {priceCents:950000,loadBonus:6,operatorCapacity:4,fatigueReduction:4},
  {priceCents:1350000,loadBonus:9,operatorCapacity:6,fatigueReduction:4},
  {priceCents:1800000,loadBonus:12,operatorCapacity:8,fatigueReduction:4},
 ],
 airplane:[
  {priceCents:1400000,loadBonus:14,operatorCapacity:6,fatigueReduction:1},
  {priceCents:2000000,loadBonus:17,operatorCapacity:7,fatigueReduction:2},
  {priceCents:2800000,loadBonus:20,operatorCapacity:8,fatigueReduction:2},
 ],
}

export const vehicleCatalog=(Object.keys(vehicleFamilies) as VehicleFamily[]).flatMap(type=>{
 const family=vehicleFamilies[type]
 return vehicleLevels[type].map((stats,index)=>({
  ...family,...stats,id:type+'-'+(index+1),type,level:index+1,
  requiredGarageLevel:requiredGarageLevels[type][index],
  typeName:family.name,name:family.name+' '+['I','II','III'][index],
 }))
})

export function supportsMission(vehicle:{missionTypes:readonly string[]|null},missionType:string){
 return vehicle.missionTypes===null||vehicle.missionTypes.includes(missionType)
}

export interface Vehicle {
 id:string
 catalog_id:string
 condition:number
 status:'in_delivery'|'available'|'maintenance'
 due_turn:number|null
 mission_id:string|null
}

export function vehicleType(catalogId:string){
 return vehicleCatalog.find(model=>model.id===catalogId)
}

export function vehicleMaintenanceCost(vehicle:Vehicle){
 const price=vehicleType(vehicle.catalog_id)!.priceCents
 return Math.ceil(price*Math.max(0.02,(100-vehicle.condition)/200))
}

export function startVehicleMaintenance(vehicle:Vehicle,turn:number){
 vehicle.status='maintenance'
 vehicle.due_turn=turn+vehicleType(vehicle.catalog_id)!.maintenanceTurns
}

export function completeVehicleOrders(fleet:Vehicle[],turn:number){
 return fleet.flatMap(vehicle=>{
  if(vehicle.due_turn===null||vehicle.due_turn>turn)return []
  const wasMaintenance=vehicle.status==='maintenance'
  vehicle.condition=100
  vehicle.status='available'
  vehicle.due_turn=null
  return [{
   type:wasMaintenance?'vehicle_maintenance_completed':'vehicle_delivered',
   title:wasMaintenance?'Manutenção concluída':'Veículo entregue',
   description:vehicleType(vehicle.catalog_id)!.name+' disponível na Garagem.',
   important:false,
  }]
 })
}

export function vehicleAvailable(vehicle:Vehicle){
 return vehicle.status==='available'&&!vehicle.mission_id&&vehicle.condition>0
}

export function useMissionVehicle(fleet:Vehicle[],missionId:string,stage:number,lastStage:number,stageFatigue:number){
 if(stage!==0&&stage!==lastStage)return null
 const vehicle=fleet.find(item=>item.mission_id===missionId)
 if(!vehicle||vehicle.condition<=0)return null
 const model=vehicleType(vehicle.catalog_id)!
 vehicle.condition=Math.max(0,vehicle.condition-5)
 return {name:model.name,condition:vehicle.condition,fatigueReduction:Math.min(stageFatigue,model.fatigueReduction)}
}
