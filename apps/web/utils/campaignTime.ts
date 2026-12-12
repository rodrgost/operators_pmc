import {campaignDateTime,campaignDayOffset,campaignDuration,campaignTimeAt} from '../../../packages/rules/campaign-time.ts'
import {rules} from '../../../packages/rules/index.ts'
import operationsConfig from '../../../packages/rules/operations.json' with {type:'json'}

type CampaignClock = {date:string;currentTurn:number;dailyFromTurn?:number}

export function campaignAgendaWeek<T extends {dueTurn:number}>(game:CampaignClock,items:T[],weeksAhead:number) {
 const today=new Date(game.date)
 const weekday=today.getUTCDay()
 const firstDay=weeksAhead*7-weekday
 const days=Array.from({length:7},(_,index)=>{
  const offset=firstDay+index
  const date=new Date(today)
  date.setUTCHours(0,0,0,0)
  date.setUTCDate(date.getUTCDate()+offset)
  return {date,isToday:offset===0,items:[] as T[]}
 })
 for(const item of [...items].sort((a,b)=>a.dueTurn-b.dueTurn)){
  const date=campaignTimeAt(game.date,game.currentTurn,item.dueTurn,game.dailyFromTurn)
  const index=campaignDayOffset(date,today)-firstDay
  days[index]?.items.push(item)
 }
 return days
}

export function formatCampaignTurn(game:CampaignClock,turn:number|null|undefined,includeYear=false) {
 if(turn==null)return 'Data indisponível'
 const time=campaignTimeAt(game.date,game.currentTurn,turn,game.dailyFromTurn)
 return campaignDateTime(time,includeYear||time.getUTCFullYear()!==new Date(game.date).getUTCFullYear())
}

export function formatCampaignDuration(turns:number) {
 return campaignDuration(turns)
}

export function formatCampaignInterval(game:CampaignClock,fromTurn:number,toTurn:number) {
 const start=campaignTimeAt(game.date,game.currentTurn,fromTurn,game.dailyFromTurn)
 const end=campaignTimeAt(game.date,game.currentTurn,toTurn,game.dailyFromTurn)
 const hours=(end.getTime()-start.getTime())/3_600_000
 const days=Math.floor(hours/24)
 const remainder=hours%24
 if(!remainder)return campaignDuration(days)
 return (days?campaignDuration(days)+' e ':'')+remainder+'h'
}

export function formatCampaignEvent(game:CampaignClock,event:{type:string;description:string}) {
 if(event.type==='critical_decision'){
  return event.description.replace(/até T(\d+)\.$/,(_,turn)=>'até '+formatCampaignTurn(game,Number(turn))+'.')
 }
 if(event.type==='orders_committed'){
  return event.description.replace(/ no início do turno\.$/,' no início do avanço.')
 }
 return event.description
}

export function formatCampaignReport(description:string|undefined) {
 return description
  ?.replace('O andamento desta fase exigiu um turno adicional.','O andamento desta fase exigiu mais tempo.')
  .replace('O objetivo desta fase não foi resolvido dentro do turno previsto.','O prazo previsto para esta fase terminou com o objetivo pendente.')
  .replace(/ Consulte as condições atuais da formação\.$/,'')
}

export function nextCampaignMonth(turn:number) {
 return (Math.floor(turn/rules.turnsPerMonth)+1)*rules.turnsPerMonth
}

export function nextCommercialContractRefresh(turn:number) {
 return (Math.floor(turn/operationsConfig.contractRefreshTurns)+1)*operationsConfig.contractRefreshTurns
}
