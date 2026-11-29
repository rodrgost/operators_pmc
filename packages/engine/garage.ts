export const vehicleMaintenanceTurns=4
export const vehicleCatalog=[
 {id:'car-1',type:'car',level:1,loadBonus:4,fatigueReduction:1,name:'Carro I',priceCents:250000,deliveryTurns:4},
 {id:'car-2',type:'car',level:2,loadBonus:8,fatigueReduction:2,name:'Carro II',priceCents:450000,deliveryTurns:4},
 {id:'car-3',type:'car',level:3,loadBonus:12,fatigueReduction:3,name:'Carro III',priceCents:700000,deliveryTurns:4},
]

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
