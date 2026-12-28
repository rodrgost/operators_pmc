export type HeadlineKind='conflict_started'|'conflict_ended'|'control_changed'|'treatment_finished'|'rival_claimed'
export interface Headline {id:string;kind:HeadlineKind;turn:number;title:string;regionId?:string;operatorId?:string}
export interface HeadlineFacts {
 conflicts:{id:string;regionId:string;regionName:string;causeId:string;startedTurn:number;endedTurn:number|null}[]
 controlChanges:{id:string;regionId:string;regionName:string;turn:number}[]
 treatments:{operatorId:string;name:string;turn:number}[]
 claims:{contractId:string;summary:string;turn:number}[]
}
export const headlineLimit=3
/** "Federação de Karsen" reads as "Karsen", the name printed on the map. */
const shortName=(name:string)=>name.replace(/^.+ de /,'')

/** Facts between two dates, already public to the player, from the most to the least urgent. */
export function headlines(facts:HeadlineFacts,start:number,end:number,limit=headlineLimit):Headline[]{
 const within=(turn:number|null)=>turn!==null&&turn>start&&turn<=end
 const latest=<T extends {turn:number}>(rows:T[])=>rows.filter(row=>within(row.turn)).sort((a,b)=>b.turn-a.turn)
 const started:Headline[]=[],ended:Headline[]=[]
 for(const conflict of [...facts.conflicts].sort((a,b)=>b.startedTurn-a.startedTurn)){
  const border=conflict.causeId.startsWith('world-border_incident-')
  // A conflict that began and ended in the same advance is only news of its end.
  if(within(conflict.endedTurn))ended.push({id:'end-'+conflict.id,kind:'conflict_ended',turn:conflict.endedTurn!,regionId:conflict.regionId,
   title:(border?'Confronto na fronteira terminou em ':'Conflito armado terminou em ')+shortName(conflict.regionName)})
  else if(within(conflict.startedTurn)&&conflict.endedTurn===null)started.push({id:'start-'+conflict.id,kind:'conflict_started',turn:conflict.startedTurn,regionId:conflict.regionId,
   title:(border?'Confronto na fronteira começou em ':'Conflito armado começou em ')+shortName(conflict.regionName)})
 }
 const control=latest(facts.controlChanges)
  .filter((row,index,rows)=>rows.findIndex(other=>other.regionId===row.regionId)===index)
  .map((row):Headline=>({id:row.id,kind:'control_changed',turn:row.turn,regionId:row.regionId,title:'Controle político mudou em '+shortName(row.regionName)}))
 const treated=latest(facts.treatments).filter((row,index,rows)=>rows.findIndex(other=>other.operatorId===row.operatorId)===index)
 const claimed=latest(facts.claims).filter((row,index,rows)=>rows.findIndex(other=>other.contractId===row.contractId)===index)
 const people:Headline[]=treated[0]?[{id:'treatment-'+treated[0].operatorId,kind:'treatment_finished',turn:treated[0].turn,
  ...(treated.length===1?{operatorId:treated[0].operatorId}:{}),
  title:treated.length===1?treated[0].name+' terminou o tratamento':treated.length+' operadores terminaram o tratamento'}]:[]
 const rivals:Headline[]=claimed[0]?[{id:'claim-'+claimed[0].contractId,kind:'rival_claimed',turn:claimed[0].turn,
  title:claimed.length===1?claimed[0].summary.replace(/\.$/,''):'Rivais assumiram '+claimed.length+' contratos'}]:[]
 return [...started,...ended,...control,...people,...rivals].slice(0,limit)
}
