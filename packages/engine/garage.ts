import type {ReturnObjective} from './return-transport.ts';
import recoveryRules from '../rules/recovery.json' with {type:'json'};

const vehicleFamilies={
 car:{name:'Carro',deliveryTurns:4,repairConditionPerDay:recoveryRules.active.vehicleRepairConditionPerDay.car,missionTypes:null},
 helicopter:{name:'Helicóptero',deliveryTurns:6,repairConditionPerDay:recoveryRules.active.vehicleRepairConditionPerDay.helicopter,missionTypes:['reconnaissance','extraction','rescue']},
 airplane:{name:'Avião',deliveryTurns:8,repairConditionPerDay:recoveryRules.active.vehicleRepairConditionPerDay.airplane,missionTypes:['extraction','recovery']},
}

export type VehicleFamily=keyof typeof vehicleFamilies

const requiredGarageLevels:Record<VehicleFamily,number[]>={
 car:[1,2,3],
 helicopter:[2,3,4],
 airplane:[4,5,5],
}

interface VehicleModel {
 name:string
 bodyStyle:string
 description:string
 priceCents:number
 loadBonus:number
 operatorCapacity:number
 fatigueReduction:number
}

const vehicleLevels:Record<VehicleFamily,VehicleModel[]>={
 car:[
  {name:'Verdan Tatu',bodyStyle:'Picape compacta',description:'Picape curta com caçamba aberta para uma equipe pequena e seu equipamento.',priceCents:250000,loadBonus:4,operatorCapacity:4,fatigueReduction:1},
  {name:'Verdan Araguaia',bodyStyle:'Picape cabine dupla',description:'Cabine dupla e caçamba maior para levar mais operadores e equipamento na mesma viagem.',priceCents:450000,loadBonus:8,operatorCapacity:5,fatigueReduction:2},
  {name:'Bastion Serra',bodyStyle:'SUV 4×4',description:'SUV robusto de carroceria alta, com cabine fechada e a maior capacidade entre os terrestres.',priceCents:700000,loadBonus:12,operatorCapacity:6,fatigueReduction:3},
 ],
 helicopter:[
  {name:'Aurix Libélula',bodyStyle:'Helicóptero leve',description:'Cabine compacta para deslocar equipes pequenas em reconhecimento, extração ou resgate.',priceCents:950000,loadBonus:6,operatorCapacity:4,fatigueReduction:4},
  {name:'Aurix Condor',bodyStyle:'Helicóptero utilitário',description:'Cabine alongada para levar mais operadores e equipamento que o modelo leve.',priceCents:1350000,loadBonus:9,operatorCapacity:6,fatigueReduction:4},
  {name:'Valken Atlas',bodyStyle:'Helicóptero de transporte',description:'Dois rotores e fuselagem longa no modelo com mais vagas e carga da categoria.',priceCents:1800000,loadBonus:12,operatorCapacity:8,fatigueReduction:4},
 ],
 airplane:[
  {name:'Brava Sertão',bodyStyle:'Monomotor utilitário',description:'Avião de asa alta com uma hélice no nariz, para levar equipes e carga em extrações e recuperações.',priceCents:1400000,loadBonus:14,operatorCapacity:6,fatigueReduction:1},
  {name:'Brava Horizonte',bodyStyle:'Turboélice bimotor',description:'Avião com dois motores e mais espaço para operadores e equipamento que o monomotor.',priceCents:2000000,loadBonus:17,operatorCapacity:7,fatigueReduction:2},
  {name:'Valken C-8',bodyStyle:'Avião cargueiro',description:'Fuselagem larga e a maior capacidade de carga de toda a frota.',priceCents:2800000,loadBonus:20,operatorCapacity:8,fatigueReduction:2},
 ],
}

export const vehicleCatalog=(Object.keys(vehicleFamilies) as VehicleFamily[]).flatMap(type=>{
 const family=vehicleFamilies[type]
 return vehicleLevels[type].map((stats,index)=>({
  ...family,...stats,id:type+'-'+(index+1),type,level:index+1,
  requiredGarageLevel:requiredGarageLevels[type][index],
  typeName:family.name,
 }))
})

export function supportsMission(vehicle:{missionTypes:readonly string[]|null;type?:VehicleFamily},missionType:string,objective?:ReturnObjective|null){
 if(objective)return !!vehicle.type&&objective.modes.includes(vehicle.type);
 return vehicle.missionTypes===null||vehicle.missionTypes.includes(missionType)
}

export interface Vehicle {
 id:string
 catalog_id:string
 condition:number
 status:'in_delivery'|'available'|'maintenance'
 due_turn:number|null
 service_json?:string|null
 mission_id:string|null
}

export function vehicleType(catalogId:string){
 return vehicleCatalog.find(model=>model.id===catalogId)
}

export function clientReturnVehicle(objective?:ReturnObjective|null){
 return objective?.kind==='passengers'&&objective.clientVehicleCatalogId?vehicleType(objective.clientVehicleCatalogId):undefined;
}

// Condition is tracked in tenths to keep fractional garage bonuses exact.
function deficitTenths(vehicle:Vehicle){return Math.max(0,Math.round((100-vehicle.condition)*10))}
function repairRateTenths(vehicle:Vehicle,speed:number){return Math.round(vehicleType(vehicle.catalog_id)!.repairConditionPerDay*speed*10)}
export function vehicleMaintenanceCost(vehicle:Vehicle){
 const price=vehicleType(vehicle.catalog_id)!.priceCents,deficit=deficitTenths(vehicle)
 // Legacy prepaid services without state still need their original credit.
 if(!deficit&&!(vehicle.status==='maintenance'&&!vehicle.service_json))return 0
 return Math.ceil(price*Math.max(40,deficit)/2000)
}
export function vehicleMaintenanceTurns(vehicle:Vehicle,speed=1){
 return Math.ceil(deficitTenths(vehicle)/repairRateTenths(vehicle,speed))
}
export function vehicleMaintenanceStep(vehicle:Vehicle,speed:number,budget=vehicleMaintenanceCost(vehicle)){
 const deficit=deficitTenths(vehicle),rate=repairRateTenths(vehicle,speed),restored=Math.min(deficit,rate)
 return {condition:(1000-deficit+restored)/10,days:Math.ceil((deficit-restored)/rate),charge:deficit?Math.min(budget,Math.ceil(budget*restored/deficit)):0}
}
export function startVehicleMaintenance(vehicle:Vehicle,turn:number,speed=1){
 const budget=vehicleMaintenanceCost(vehicle)
 vehicle.status='maintenance'
 vehicle.service_json=JSON.stringify({mode:'vehicle-points',remaining:vehicleMaintenanceTurns(vehicle),budget,prepaid:false})
 vehicle.due_turn=turn+vehicleMaintenanceTurns(vehicle,speed)
}

export function completeVehicleOrders(fleet:Vehicle[],turn:number){
 return fleet.flatMap(vehicle=>{
  if(vehicle.status==='maintenance'||vehicle.due_turn===null||vehicle.due_turn>turn)return []
  vehicle.condition=100
  vehicle.status='available'
  vehicle.due_turn=null
  return [{
   type:'vehicle_delivered',
   title:'Veículo entregue',
   description:vehicleType(vehicle.catalog_id)!.name+' disponível na Garagem.',
   important:false,
  }]
 })
}

export const vehicleStageWear=5
export const vehicleMinimumCondition=vehicleStageWear*2*2
export function vehicleAvailable(vehicle:Vehicle){
 return ['available','maintenance'].includes(vehicle.status)&&!vehicle.mission_id&&vehicle.condition>=vehicleMinimumCondition
}

export function useMissionVehicle(fleet:Vehicle[],missionId:string,stage:number,lastStage:number,stageFatigue:number){
 if(stage!==0&&stage!==lastStage)return null
 const vehicle=fleet.find(item=>item.mission_id===missionId)
 if(!vehicle||vehicle.condition<=0)return null
 const model=vehicleType(vehicle.catalog_id)!
 vehicle.condition=Math.max(0,Math.round((vehicle.condition-vehicleStageWear)*10)/10)
 return {name:model.name,condition:vehicle.condition,fatigueReduction:Math.min(stageFatigue,model.fatigueReduction)}
}
