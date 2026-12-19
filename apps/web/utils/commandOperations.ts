import {isRecentMissionEnd} from './missionVisibility.ts'

type Contract = {
 id:string; title:string; type:string; status:string; regionName?:string; regionId?:string;
 mobilizationDueTurn?:number|null
}
type Mission = {
 id:string; contractId:string; contractTitle?:string|null; contractType?:string|null;
 status:string; leaderId?:string|null; endedTurn?:number|null; stageDueTurn?:number|null; regionId?:string|null;
 crew?:{operatorId?:string;name:string;role:string}[]
}
type Decision = {id:string; missionId:string; status:string; expiresTurn:number; title:string}
type Order = {kind:string; target:string; command?:{memberIds?:string[];reinforcementIds?:string[];leaderId?:string}}

export type CommandOperation = {
 id:string; contractId?:string; title:string; type:string; region?:string; regionId?:string|null; formation?:string;
 status:string; tone:'decision'|'active'|'preparation'|'recent';
 timing?:{label:string; turn:number};
 decision?:Decision
}

export function commandOperations(
 operations:{contracts?:Contract[];missions?:Mission[];decisions?:Decision[]},
 operators:{id:string;name:string}[],
 orders:Order[],
 turn:number,
){
 const contracts=new Map((operations.contracts??[]).map(item=>[item.id,item]))
 const operatorNames=new Map(operators.map(item=>[item.id,item.name]))
 const formationLabel=(count:number,leader?:string)=>count?count+(count===1?' operador':' operadores')+(leader?' · Líder: '+leader:''):undefined
 const orderedDecisions=new Set(orders.filter(order=>order.kind==='decision').map(order=>order.target))
 const byMission=new Map<string,Decision>()
 const queuedMissions=new Set<string>()
 for(const decision of [...(operations.decisions??[])].sort((a,b)=>a.expiresTurn-b.expiresTurn)){
  if(decision.status==='pending'&&orderedDecisions.has(decision.id))queuedMissions.add(decision.missionId)
  if(decision.status==='pending'&&!orderedDecisions.has(decision.id)&&!byMission.has(decision.missionId)){
   byMission.set(decision.missionId,decision)
  }
 }
 const active:CommandOperation[]=[],recent:CommandOperation[]=[],preparations:CommandOperation[]=[]
 const endLabels:Record<string,string>={completed:'Concluída',failed:'Fracassada',withdrawn:'Retirada concluída'}
 for(const mission of operations.missions??[]){
  const contract=contracts.get(mission.contractId)
  const decision=byMission.get(mission.id)
  const summary={
   id:mission.id,contractId:mission.contractId,title:mission.contractTitle??contract?.title??'Operação',
   type:mission.contractType??contract?.type??'',region:contract?.regionName,regionId:mission.regionId??contract?.regionId,
   formation:formationLabel(mission.crew?.length??0,mission.crew?.find(member=>member.operatorId===mission.leaderId&&mission.leaderId!=null)?.name??mission.crew?.find(member=>member.role==='leader')?.name),
  }
  if(isRecentMissionEnd(mission.endedTurn,turn)){
   recent.push({...summary,status:endLabels[mission.status]??'Encerrada',tone:'recent'})
   continue
  }
  if(!['active','awaiting_decision','returning'].includes(mission.status))continue
  const timing=decision?{label:'Decidir em',turn:decision.expiresTurn}:mission.stageDueTurn!=null&&mission.status!=='awaiting_decision'
   ?{label:mission.status==='returning'?'Retorno em':'Próxima etapa em',turn:mission.stageDueTurn}:undefined
  const status=mission.status==='awaiting_decision'?(queuedMissions.has(mission.id)&&!decision?'Decisão registrada':'Aguardando decisão'):mission.status==='returning'?'Retornando':'Em andamento'
  active.push({...summary,decision,timing,status,tone:decision?'decision':'active'})
 }
 const rankedActive=active.sort((a,b)=>
  Number(!a.decision)-Number(!b.decision)||(a.timing?.turn??Infinity)-(b.timing?.turn??Infinity))
 const launchOrders=new Map(orders.filter(order=>order.kind==='start').map(order=>[order.target,order]))
 const cancellations=new Set(orders.filter(order=>order.kind==='cancel').map(order=>order.target))
 for(const contract of contracts.values()){
  const launch=launchOrders.get(contract.id)
  if(cancellations.has(contract.id)||(!launch&&contract.status!=='accepted'))continue
  preparations.push({
   id:contract.id,contractId:contract.id,title:contract.title,type:contract.type,region:contract.regionName,regionId:contract.regionId,
   formation:formationLabel(new Set([...(launch?.command?.memberIds??[]),...(launch?.command?.reinforcementIds??[])]).size,operatorNames.get(launch?.command?.leaderId??'')),
   status:launch?'Mobilização agendada':'Aguardando preparação',tone:'preparation',
   timing:contract.mobilizationDueTurn==null?undefined:{label:'Mobilizar em',turn:contract.mobilizationDueTurn},
  })
 }
 preparations.sort((a,b)=>(a.timing?.turn??Infinity)-(b.timing?.turn??Infinity))
 return {current:[...rankedActive,...preparations],recent,alerts:rankedActive.filter(item=>item.decision)}
}
