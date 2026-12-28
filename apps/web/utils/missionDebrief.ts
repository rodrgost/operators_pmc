import {missionClosingReason} from './missionReportPresentation.ts'

export type DebriefReport={
 id?:string;turn?:number;outcome:string;title?:string;description?:string;stageIndex?:number
 paymentCents?:number;totalPaidCents?:number;rewardCents?:number;reputationDelta?:number;reputationAfter?:number
 earlyPartial?:boolean;shockWithdrawal?:boolean;returnFailure?:string
 crewAtReturn?:{operatorId:string;name:string;health?:number;fatigue?:number;injurySeverity?:string}[]
 progression?:{operatorId:string;name:string;xpGained:number;level:number;xp:number}[]
 promotions?:{operatorId:string;level:number}[]
 injury?:{name:string;severity:string;damage:number}
 assessment?:{skillSpecialists?:Record<string,string[]>;specialtyContributions?:{operator:string;impact:number}[]}
}
export type DebriefMission={id:string;endedTurn:number|null;recentReports?:DebriefReport[]}

/** Missions that ended after `startTurn`, oldest first. */
export function endedSince(missions:DebriefMission[],startTurn:number){
 return missions.filter(mission=>mission.endedTurn!=null&&mission.endedTurn>startTurn)
  .sort((a,b)=>a.endedTurn!-b.endedTurn!).map(mission=>mission.id)
}

export function debriefClosing(reports:DebriefReport[]){
 return reports.find(report=>report.paymentCents!==undefined)
}

export function debriefTone(closing:DebriefReport){
 if(closing.outcome==='failed')return 'danger'
 if(closing.outcome!=='completed')return 'warning'
 return closing.earlyPartial||(closing.totalPaidCents??0)<(closing.rewardCents??0)?'warning':'success'
}

export function debriefReason(reports:DebriefReport[]){
 const closing=debriefClosing(reports)
 if(!closing)return ''
 if(closing.shockWithdrawal)return 'A equipe se retirou após o abalo.'
 if(closing.returnFailure)return closing.returnFailure
 const execution=reports.find(report=>report.stageIndex===2&&['success','partial','failure','complication'].includes(report.outcome))
 const withdrawal=reports.find(report=>report.outcome==='returning')
 return missionClosingReason({...closing,description:closing.description??''},execution,withdrawal?{description:withdrawal.description??''}:undefined)
}

/** The operator ranked first in the most skill checks. A tie without a specialty lead has no highlight. */
export function debriefHighlight(reports:DebriefReport[]){
 const scores=new Map<string,{name:string;best:number;specialty:number}>()
 const entry=(name:string)=>{
  if(!scores.has(name))scores.set(name,{name,best:0,specialty:0})
  return scores.get(name)!
 }
 let checks=0
 for(const report of reports){
  for(const names of Object.values(report.assessment?.skillSpecialists??{})){
   if(!names[0])continue
   checks++
   entry(names[0]).best++
  }
  for(const item of report.assessment?.specialtyContributions??[])entry(item.operator).specialty+=item.impact
 }
 const [first,second]=[...scores.values()].sort((a,b)=>b.best-a.best||b.specialty-a.specialty)
 if(!first?.best||(second&&second.best===first.best&&second.specialty===first.specialty))return null
 return {name:first.name,best:first.best,checks}
}

export function debriefCrew(reports:DebriefReport[]){
 const closing=debriefClosing(reports)
 return (closing?.crewAtReturn??[]).map(operator=>{
  const progress=closing?.progression?.find(item=>item.operatorId===operator.operatorId)
  const injuries=reports.flatMap(report=>report.injury?.name===operator.name?[report.injury]:[])
  return {
   ...operator,xpGained:progress?.xpGained,level:progress?.level,xp:progress?.xp,
   promoted:!!closing?.promotions?.some(item=>item.operatorId===operator.operatorId),
   injury:injuries.some(item=>item.severity==='serious')?'Ferimento grave':injuries.length?'Ferimento leve':'',
  }
 })
}
