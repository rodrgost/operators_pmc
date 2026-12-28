import operations from '../../../packages/rules/operations.json' with {type:'json'}

type DecisionReason='exposure'|'results'|'shock'|'transport'
interface Report {
 outcome:string
 title?:string
 description?:string
 decisionReason?:'exposure'|'results'
 stageIndex?:number
 injury?:{operatorId:string;name:string;damage:number;severity:'minor'|'serious'}
}
interface Operator {
 id:string;name:string;specialization:string;gender?:string;portraitVariant?:number
 health:number;fatigue:number;injurySeverity?:string;shakenTurns?:number
}
export interface DecisionBrief {
 reason:string
 people:{operator:Operator;role:string;condition:string;alert:boolean}[]
 progress:string|null
 options:Record<string,string>
}

const toleranceNames:Record<string,string>={low:'baixa',medium:'média',high:'alta'}
const money=(cents:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(cents/100)
const points=(value:number)=>value+(value===1?' ponto':' pontos')

function reasonOf(decision:any,report:Report|undefined):DecisionReason|null{
 if(decision.id?.startsWith('shock-decision-'))return 'shock'
 if(decision.fallbackAction==='complete_partial')return 'transport'
 return report?.decisionReason??null
}

/**
 * Turns a pending decision into what the player needs to choose: why it stopped, who is affected and
 * what each answer puts at stake. It only uses figures the operations and personnel views already carry.
 */
export function decisionBrief(decision:any,mission:any,contract:any,operators:readonly Operator[]):DecisionBrief{
 const reports:Report[]=mission.recentReports??[]
 const report=reports.find(item=>item.outcome==='decision')
 const kind=reasonOf(decision,report)
 const total:number=mission.totalStages,done:number=mission.completedStages
 const earned:number|undefined=mission.successPoints
 const required=Math.ceil(operations.minimumSuccessPoints*total/operations.stages.length)
 const injury=reports.find(item=>item.injury)?.injury
 const crew=mission.crew.flatMap((member:any)=>{
  const operator=operators.find(item=>item.id===member.operatorId)
  if(!operator)return []
  const role=member.operatorId===mission.leaderId?'Líder':member.operatorId===mission.deputyId?'Substituto':''
  const hurt=operator.injurySeverity==='serious'?'Ferimento grave':injury?.operatorId===operator.id?'Ferido nesta missão':''
  const shaken=(operator.shakenTurns??0)>0?'Abalado':''
  return [{operator,role,alert:!!(hurt||shaken),condition:[hurt,shaken,'saúde '+Math.round(operator.health),'fadiga '+Math.round(operator.fatigue)].filter(Boolean).join(' · ')}]
 }) as DecisionBrief['people']
 const affected=crew.filter(person=>person.alert)
 const people=affected.length?affected:crew.filter(person=>person.role==='Líder')

 let reason=report?.description||decision.description
 if(kind==='shock'){
  const wounded=crew.find(person=>person.operator.injurySeverity==='serious')?.operator.name
  const shaken=crew.filter(person=>(person.operator.shakenTurns??0)>0).map(person=>person.operator.name)
  if(shaken.length)reason=(wounded?wounded+' sofreu um ferimento grave. ':'')+new Intl.ListFormat('pt-BR').format(shaken)+(shaken.length===1?' está abalado e rende menos sob pressão.':' estão abalados e rendem menos sob pressão.')
 }
 if(kind==='exposure'){
  const tolerance=mission.directives?.riskTolerance as keyof typeof operations.riskThresholds
  const limit=operations.riskThresholds[tolerance]
  const estimate=contract?.intelligence?contract.intelligence.topics?.risk?.estimate:contract?.estimatedRisk
  if(limit!==undefined)reason='O risco avaliado'+(estimate?.max>limit?', de até '+estimate.max+' em 100,':'')+' passou do limite de '+limit+' que você aceitou no plano (tolerância '+toleranceNames[tolerance]+').'
 }
 if(kind==='results'&&earned!==undefined)reason='As etapas anteriores renderam '+points(earned)+' de '+done*2+' possíveis. Com menos de 2, a equipe só segue com a sua ordem.'

 // A complete stage is worth 2 points; the final payment follows the share of points earned.
 const possible=earned===undefined?undefined:earned+(total-done)*2
 const reward=contract?.rewardCents as number|undefined
 const best=reward===undefined||possible===undefined?undefined:Math.round(reward*Math.min(1,possible/(total*2)))
 const progress=earned===undefined?null:'A equipe tem '+points(earned)+' e pode chegar a '+possible+'. Concluir a missão exige '+required+(best===undefined?'.':' e paga até '+money(best)+' no total.')
 const cautious=operations.autonomy.find(action=>action.id==='cautious')!
 const lessRisk=Math.round((1-cautious.risk)*100)
 const loss='perde '+Math.abs(operations.failureReputation)+' de reputação'
 const options:Record<string,string>={
  proceed:'Segue com as diretrizes do plano. Se a missão fracassar, a perda de dinheiro e reputação é a mesma da retirada.',
  safer:'Cerca de '+lessRisk+'% menos chance de complicação nesta etapa que no ritmo normal, com '+Math.abs(cautious.capacity)+' a menos de desempenho.',
  withdraw:'A equipe volta em 1 dia, sem novas etapas. Você '+(mission.advanceCents?'devolve o adiantamento de '+money(mission.advanceCents)+' e ':'')+loss+'.',
 }
 if(kind==='transport'){
  const plan=mission.returnPlan,arrived=plan?.passengersArrived
  const people=plan?.objective?.kind==='passengers'?plan.objective.people as number:undefined
  if(reward!==undefined&&earned!==undefined){
   const share=earned/(total*2)
   const factor=arrived!==undefined&&people?Math.min(share,arrived/people):Math.max(operations.minimumCompletionFactor,Math.min(operations.evacuationPartialMaximum,share))
   options.complete_partial='A missão termina no dia seguinte, com pagamento total de '+money(Math.round(reward*factor))+(arrived!==undefined&&people?' por '+arrived+' de '+people+' pessoas':'')+'.'
  }
  if(best!==undefined)options.wait_transport='A equipe fica reservada por mais 1 dia e ainda precisa concluir a missão. Pagamento total de até '+money(best)+'.'
 }
 return {reason,people,progress:kind==='transport'?null:progress,options}
}
