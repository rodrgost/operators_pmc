import operations from '../../../packages/rules/operations.json' with {type:'json'}
import specialties from '../../../packages/rules/specialties.json' with {type:'json'}
import {transportOperatorCapacity} from '../../../packages/engine/logistics.ts'
import type {ReturnObjective} from '../../../packages/engine/return-transport.ts'

interface SeatVehicle {catalogId:string;name:string;type:string}

export interface FormationSeats {
 limit:number
 reserved:number
 transport:string|null
 seats:number
 short:boolean
}

/** Seats for operators in the roomiest transport that is ready for this contract. */
export function formationSeats(
 objective:ReturnObjective|null,
 minimum:number,
 vehicles:readonly SeatVehicle[],
 clientVehicle?:{id:string;name:string},
):FormationSeats{
 const reserved=objective?.kind==='passengers'?objective.people:0
 const options=clientVehicle
  ?[{name:clientVehicle.name,seats:transportOperatorCapacity(clientVehicle.id)}]
  :vehicles.map(vehicle=>({name:vehicle.name,seats:transportOperatorCapacity(vehicle.catalogId)}))
 if(!clientVehicle&&(!objective||objective.modes.includes('foot')))options.unshift({name:'A pé',seats:transportOperatorCapacity()})
 const best=options.reduce<typeof options[number]|undefined>((roomiest,option)=>!roomiest||option.seats>roomiest.seats?option:roomiest,undefined)
 const seats=best?Math.min(operations.maxMembers,Math.max(0,best.seats-reserved)):0
 const required=Math.max(2,minimum)
 // Below the minimum the slots stay open so the player can still see what the contract asks for.
 return {limit:Math.max(required,seats),reserved,transport:best?.name??null,seats,short:seats<required}
}

export interface TeamStrength {key:string;value:number}

/** Same two-specialist blend as the engine, from raw attributes: condition, leader and kits are not included. */
export function teamStrengths(weights:readonly [string,number][],crew:readonly {attributes?:Record<string,number>}[]):TeamStrength[]{
 return weights.map(([key])=>{
  const [best=0,second=best]=crew.map(operator=>operator.attributes?.[key]??0).sort((a,b)=>b-a)
  return {key,value:Math.round(best*operations.bestSpecialistWeight+second*operations.secondSpecialistWeight)}
 })
}

/** Specialties that help in this mission type and have nobody in the current formation. */
export function missingSpecialties(type:string,crew:readonly {specialization?:string}[]){
 return specialties.rules.filter(rule=>rule.types.includes(type)&&!crew.some(operator=>operator.specialization===rule.specialization))
}
