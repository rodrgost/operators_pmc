import {nextCommercialContractRefresh} from './campaignTime.ts'

type Operations={capacity?:number;contracts?:{source?:string;status:string;expiresTurn?:number|null}[];missions?:{status:string}[]}
export type OfferMilestone={id:string;kind:string;tab:string;dueTurn:number;requiresAction:boolean;title:string;expiring:number}
const occupied=['active','awaiting_decision','returning']

// With a free operation slot, the weekly offers count as a commitment: stop one day
// before they expire, and then when the next ones arrive.
export function offerMilestone(currentTurn:number,operations:Operations|null|undefined):OfferMilestone|null{
 if(!operations?.contracts)return null
 const committed=(operations.missions??[]).filter(mission=>occupied.includes(mission.status)).length
  +operations.contracts.filter(contract=>contract.status==='accepted').length
 if(committed>=(operations.capacity??1))return null
 const dueTurn=nextCommercialContractRefresh(currentTurn)
 const expiring=operations.contracts.filter(contract=>contract.source==='commercial'&&contract.status==='available'&&contract.expiresTurn===dueTurn).length
 const requiresAction=expiring>0&&dueTurn-currentTurn>1
 return {
  id:'contract-offers',kind:'offers',tab:'contracts',dueTurn,requiresAction,expiring,
  title:requiresAction?(expiring===1?'1 oferta vence':expiring+' ofertas vencem'):'Novos contratos',
 }
}

export function offerAdvanceNote(milestone:OfferMilestone){
 if(!milestone.requiresAction)return 'novos contratos'
 return milestone.expiring===1?'1 oferta a vencer':milestone.expiring+' ofertas a vencer'
}

export function nothingUnderway(operations:Operations|null|undefined){
 return !(operations?.missions??[]).some(mission=>occupied.includes(mission.status))
}
