import {clientReturnVehicle,supportsMission} from '../../../packages/engine/garage.ts'
import {transportLoadCapacity,transportOperatorCapacity} from '../../../packages/engine/logistics.ts'
import {returnCapacity,transportModeLabels} from '../../../packages/engine/return-transport.ts'
import {kitNames} from './gameLabels.ts'

// These are current mobilization constraints; accepting an offer remains allowed.
export function contractImpediments(contract:any,logistics:any,orders:any[]=[],availableOperators=Infinity):string[]{
 if(contract.status==='rival_active')return ['Em execução por rival'+(contract.rival?.name?' · '+contract.rival.name:'')]
 if(!['available','accepted'].includes(contract.status))return []
 const reasons:string[]=[]
 if(contract.diplomacy?.restricted)reasons.push('Aceite bloqueado por restrição diplomática')
 const missing=Math.max(2,contract.minimumOperators??2)-availableOperators
 if(missing>0)reasons.push(missing===1?'Falta 1 operador disponível':'Faltam '+missing+' operadores disponíveis')
 if(!logistics)return reasons
 const reservedKits=new Set(orders.flatMap(order=>order.kind==='start'?order.command?.equipmentIds??[]:[]))
 const inventory=logistics.inventory??[]
 const required=new Set<string>(contract.requiredEquipment??[])
 const goal=contract.returnObjective
 let load=0
 for(const category of required){
  const minimum=1
  const eligible=inventory.filter((kit:any)=>kit.category===category&&(kit.quality??1)>=minimum)
  const ready=eligible.filter((kit:any)=>kit.ready&&!reservedKits.has(kit.id))
  const label=(kitNames[category]??category)+(minimum>1?' '+['','I','II','III'][minimum]:'')
  if(!ready.length)reasons.push(eligible.length?'Kit '+label+' indisponível':'Falta kit de '+label)
  else load+=Math.min(...ready.map((kit:any)=>kit.missionWeight??1))
 }
 if(goal){
  const client=clientReturnVehicle(goal)
  const fleet=(logistics.garage?.fleet??[]).filter((vehicle:any)=>vehicle.ready&&supportsMission(vehicle,contract.type,goal)&&!orders.some(order=>
   order.kind==='start'&&order.command?.vehicleId===vehicle.id))
  const options=client?[{catalogId:client.id,type:client.type}]:[...fleet,...(goal.modes.includes('foot')?[{catalogId:undefined,type:'foot'}]:[])]
  const fits=options.some((vehicle:any)=>{
   const capacity=returnCapacity(goal,vehicle.type,contract.minimumOperators??0,load,transportOperatorCapacity(vehicle.catalogId),transportLoadCapacity(vehicle.catalogId))
   return capacity.compatible&&capacity.seats.free>=0&&capacity.load.free>=0
  })
  if(!fits){
   const modes=goal.modes.filter((mode:string)=>mode!=='foot').map((mode:keyof typeof transportModeLabels)=>transportModeLabels[mode]).join(' / ')
   reasons.push(!options.length?'Sem transporte disponível · '+modes:'Transporte sem capacidade')
  }
 }
 return reasons
}
