<script setup lang="ts">
import {campaignDayOffset,campaignTimeAt} from '../../../packages/rules/campaign-time.ts'
import {formationFamiliarity} from '../../../packages/engine/personnel.ts'
import {maxFormationSize,missionOperatorEligible} from '../composables/missionReadiness'
import {specialtyEffects} from '../../../packages/engine/specialties.ts'
import {operationStage} from '../../../packages/engine/operation-stages.ts'
import {evaluateSurveyPreparation} from '../../../packages/engine/survey-recommendations.ts'
import {assignedMissionResources} from '../utils/operationPresentation'
import {decisionBrief} from '../utils/decisionBrief'
import {contractFit,contractRisk,contractTurns,fitLabels,riskBandLabels} from '../utils/contractFit'
import {formationSeats,missingSpecialties,teamStrengths} from '../utils/formationTeam'
import OperationOverviewCard from './OperationOverviewCard.vue'
type ReturnObjective = import('../../../packages/engine/return-transport.ts').ReturnObjective
type VehicleFamily = import('../../../packages/engine/garage.ts').VehicleFamily
const {feedbackTarget,captureAction}=useActionFeedback()
const props=defineProps<{game:any;mode:string;active?:boolean;regionId?:string;regionName?:string;cardTarget?:{id:string;report?:boolean}|null;agendaContractId?:string;ledger?:{sourceId:string;entryType:string;amountCents:number}[]}>(),emit=defineEmits(['changed','processing','clear-region','open-world','navigate','card-opened','clear-agenda-contract','follow-operation'])
const dateAt=(turn:number|null|undefined,includeYear=false)=>formatCampaignTurn(props.game,turn,includeYear)
function contractCardTitle(contract:any){
 const countrySuffix=contract.countryName?' · '+contract.countryName:''
 return countrySuffix&&contract.title.endsWith(countrySuffix)?contract.title.slice(0,-countrySuffix.length):contract.title
}
const navigationNews=useNavigationNews()
const data=ref<any>({contracts:[],missions:[],decisions:[]}),people=ref<any>({operators:[],familiarity:[]}),busy=ref(false),error=ref(''),notice=ref(''),filter=ref(''),selectedContract=ref<any>(null),selectedMission=ref<any>(null),reports=ref<any[]>([]),preview=ref<any>(null),withdrawal=ref<any>(null)
const panelElement=ref<HTMLElement|null>(null)
const dossierId=ref<string|null>(null),dossierIntelProcessing=ref(false)
let contractScrollport:HTMLElement|null=null
onMounted(()=>{contractScrollport=panelElement.value?.closest('.campaign-scroll')??null})

const campaignSections=useState<Record<string,string>>('campaign-sections',()=>({}))
const operationSection=computed({
 get:()=>props.mode==='operations'&&campaignSections.value.operations==='history'?'history':'missions',
 set:(section:string)=>{if(section!==campaignSections.value.operations)campaignSections.value={...campaignSections.value,operations:section}},
})
const viewingHistory=computed(()=>props.mode==='operations'&&operationSection.value==='history')
const planError=ref('')
const preparationStep=ref('team'),launchContract=ref(''),plannerElement=ref<HTMLElement|null>(null)
let preparationScrollTop:number|undefined
const missionContext=useState<any>('mission-preparation',()=>null)
const readiness=computed(()=>missionReadiness(selectedContract.value,people.value,planBody(),data.value.logistics?.inventory??[]))
const furthestStep=ref(0)
const preparationSteps=[['team','Formação'],['kits','Kits'],['plan','Plano'],['launch','Mobilização']]
type PlanningKit={id:string;category:string;catalogId:string;name:string;quality:number;missionWeight:number;condition:number;supplies:number;ready:boolean}
const readyKits=computed(()=>((data.value.logistics?.inventory as PlanningKit[]|undefined)??[])
 .filter(kit=>kit.ready&&kit.category!=='logistics'&&!(data.value.pendingOrders??[]).some((order:any)=>order.kind==='start'&&order.command?.equipmentIds?.includes(kit.id))))
const missingReadyKits=computed(()=>readiness.value.missingEquipment.filter(category=>!readyKits.value.some((kit:any)=>kit.category===category)))
const kitOptions=computed(()=>kitSupplyOptions(missingReadyKits.value,data.value.logistics?.inventory??[],data.value.pendingOrders??[]))
const blockedStep=computed(()=>!stepReady('team')?'team':!stepReady('kits')?'kits':null)
function leavePreparation(destination:string,section:string,kit?:{category:string;catalogId?:string}){
 if(selectedContract.value)missionContext.value={gameId:props.game.id,contractId:selectedContract.value.id,title:selectedContract.value.title,type:selectedContract.value.type,requiredEquipment:selectedContract.value.requiredEquipment}
 emit('navigate',destination,section,kit)
}
watch(()=>[selectedContract.value?.id,preparationStep.value],async([id],[previousId])=>{
 await nextTick()
 if(id!==previousId)scrollCampaignElement(plannerElement.value)
 else scrollCampaignElement(plannerElement.value?.querySelector<HTMLElement>('.preparation-nav'))
})
function closePreparation(){selectedContract.value=null;preview.value=null;missionContext.value=null;preparationScrollTop=undefined}
async function backToContracts(){
 const id=selectedContract.value?.id
 const scrollTop=preparationScrollTop
 closePreparation()
 await nextTick()
 const card=document.getElementById('operations-c-'+id)
 if(scrollTop!==undefined)contractScrollport?.scrollTo({top:scrollTop,behavior:'instant'})
 else scrollCampaignElement(card)
 card?.querySelector<HTMLElement>('.contract-card-open')?.focus({preventScroll:true})
}
function stepReady(step:string){return step==='team'?readiness.value.teamIssues.length===0:step==='kits'?readiness.value.missingEquipment.length===0&&!overloaded.value&&!transportFull.value&&returnReady.value:step==='plan'?!!preview.value:false}
function stepDone(step:string,index:number){return stepReady(step)&&(index===0||furthestStep.value>index)}
watch(preparationStep,step=>{furthestStep.value=Math.max(furthestStep.value,preparationSteps.findIndex(([id])=>id===step))})
const acceptReview=ref<any>(null)
function acceptOffer(contract:any){
 if(!contract||contract.status!=='available'||contract.diplomacy?.restricted||locked.value)return
 if(!contract.offerUpdate&&!contract.operationalReport?.stale)return run('/contracts/'+contract.id+'/accept')
 acceptReview.value={contract,version:data.value.stateVersion}
}
function confirmOffer(){
 const review=acceptReview.value
 if(!review||locked.value)return
 const current=data.value.contracts.find((contract:any)=>contract.id===review.contract.id)
 if(!current||current.status!=='available'||current.diplomacy?.restricted){acceptReview.value=null;return}
 if(review.version!==data.value.stateVersion){
  acceptReview.value={contract:current,version:data.value.stateVersion}
  return
 }
 acceptReview.value=null
 return run('/contracts/'+current.id+'/accept',{expectedVersion:review.version})
}
function acceptBeforePreparation(){
 if(!selectedContract.value||!blockedStep.value)return
 preparationStep.value=blockedStep.value
 return acceptOffer(selectedContract.value)
}

const ongoingMissionStatuses=['active','awaiting_decision','returning']
const focusedArchive=ref<{gameId:string;mission:any}|null>(null)
const missionDirectory=computed(()=>{
 const missions=data.value.missions
 const focused=focusedArchive.value
 return focused&&focused.gameId===props.game.id&&!missions.some((mission:any)=>mission.id===focused.mission.id)?[focused.mission,...missions]:missions
})
const visibleMissions=computed(()=>missionDirectory.value.filter((mission:any)=>{
 const ongoing=ongoingMissionStatuses.includes(mission.status)
 if(operationSection.value==='history')return !ongoing
 return ongoing||isRecentMissionEnd(mission.endedTurn,data.value.currentTurn)
}))
const impedimentsByContract=computed(()=>new Map<string,string[]>(data.value.contracts.map((contract:any)=>[contract.id,contractImpediments(contract,data.value.logistics,data.value.pendingOrders??[],availableRoster.value.length)])))
const impediments=(contract:any)=>impedimentsByContract.value.get(contract.id)??[]
const boardStatuses=['available','accepted','rival_active']
const statusFilter=ref('board'),search=ref('')
const activeFilters=computed(()=>Number(!!filter.value)+Number(statusFilter.value!=='board'))
const departure=ref<any>(null)
const equipmentIds=ref<string[]>([])
const preselectedKitCategories=new Set<string>()
watch([preparationStep,readyKits,selectedContract,()=>props.active],([step,kits,contract,active])=>{
 if(step!=='kits'||!contract||active===false)return
 const committed=new Set<string>()
 for(const order of data.value.pendingOrders??[]){
  if(order.kind==='start'){
   for(const id of order.command?.equipmentIds??[])committed.add(id)
  }
 }
 const selection=[...equipmentIds.value]
 for(const category of contract.requiredEquipment??[]){
  if(preselectedKitCategories.has(category))continue
  const minimum=1
  const kit=kits.find(kit=>kit.category===category&&(kit.quality??1)>=minimum&&!committed.has(kit.id))
  if(!kit)continue
  preselectedKitCategories.add(category)
  if(!kits.some(kit=>kit.category===category&&(kit.quality??1)>=minimum&&selection.includes(kit.id)))selection.push(kit.id)
 }
 if(selection.length===equipmentIds.value.length)return
 equipmentIds.value=selection
 preview.value=null
 planError.value=''
})
interface MissionVehicle {id:string;catalogId:string;name:string;ready:boolean;condition:number;fatigueReduction:number;type:VehicleFamily;missionTypes:string[]|null}
const vehicleId=ref('')
const readyVehicles=computed(()=>(data.value.logistics?.garage?.fleet as MissionVehicle[]|undefined)?.filter(vehicle=>
 vehicle.ready&&!(data.value.pendingOrders??[]).some((order:any)=>
  order.kind==='start'&&order.command.vehicleId===vehicle.id
 )
)??[])
const objective=computed<ReturnObjective|null>(()=>selectedContract.value?.returnObjective??null)
const escortCarrier=computed(()=>objective.value?.kind==='cargo'?objective.value.escortCarrier:undefined)
const surveyObjective=computed(()=>objective.value?.kind==='survey'?objective.value:null)
const clientVehicle=computed(()=>objective.value?clientReturnVehicle(objective.value):undefined)
const availableVehicles=computed(()=>readyVehicles.value.filter(vehicle=>!clientVehicle.value&&vehicleSupportsMission(vehicle,selectedContract.value?.type??'',objective.value)))
const incompatibleVehicles=computed(()=>readyVehicles.value.filter(vehicle=>!vehicleSupportsMission(vehicle,selectedContract.value?.type??'',objective.value)))
const selectedVehicle=computed(()=>availableVehicles.value.find(vehicle=>vehicle.id===vehicleId.value))
watch(availableVehicles,vehicles=>{
 if(vehicleId.value&&!vehicles.some(vehicle=>vehicle.id===vehicleId.value)){
  vehicleId.value=''
  preview.value=null
 }
})

const members=ref<string[]>([]),leader=ref(''),deputy=ref(''),posture=ref('balanced'),priority=ref('team_safety'),risk=ref('medium'),policy=ref('normal')
const operatorCount=computed(()=>members.value.length)
const formationNotice=ref('')
const familiarity=computed(()=>Math.round(formationFamiliarity({familiarity:people.value.familiarity??[]},members.value)))
const fitWeights=computed(()=>missionFitWeights(selectedContract.value?.type))
const specialtyNames:Record<string,string>={assault:'Combatente',sniper:'Atirador de precisão',explosives:'Especialista em explosivos',drone:'Operador de drone',medic:'Médico'}
const formationAttributeNames:Record<string,string>={combat:'Combate',stealth:'Furtividade',technical:'Técnica',perception:'Percepção',endurance:'Resistência',leadership:'Liderança'}
const pendingOperatorIds=computed(()=>new Set<string>((data.value.pendingOrders??[]).filter((order:any)=>order.kind==='start').flatMap((order:any)=>[...(order.command?.memberIds??[])])))
function canSelectOperator(operator:any){return missionOperatorEligible(operator)&&!pendingOperatorIds.value.has(operator.id)}
const formationOptions=computed(()=>people.value.operators.filter((o:any)=>o.employment).map((o:any)=>({...o,fit:missionFitScore(fitWeights.value,o.attributes)})).sort((a:any,b:any)=>Number(canSelectOperator(b))-Number(canSelectOperator(a))||b.fit-a.fit||a.name.localeCompare(b.name,'pt-BR')))
// The last mobilized formation is a suggestion, never a persistent assignment.
const lastFormation=computed(()=>data.value.missions.find((mission:any)=>mission.crew?.length))
function repeatFormation(){
 if(locked.value||!lastFormation.value||!selectedContract.value)return
 const previous=lastFormation.value,eligible=formationOptions.value.filter(canSelectOperator),limit=seatPlan.value.limit
 const originalIds=previous.crew.map((member:any)=>member.operatorId) as string[]
 const roles=[previous.leaderId,previous.deputyId]
 // With fewer seats than last time, the leadership keeps its place first.
 const returning=originalIds.filter(id=>eligible.some((operator:any)=>operator.id===id)).sort((a,b)=>Number(roles.includes(b))-Number(roles.includes(a)))
 const chosen=new Set<string>(originalIds.length>limit?returning.slice(0,limit):originalIds.filter(id=>returning.includes(id)))
 const replacements=new Map<string,string>()
 for(const id of originalIds){
  if(chosen.has(id))continue
  const original=people.value.operators.find((operator:any)=>operator.id===id)
  const available=eligible.filter((operator:any)=>!chosen.has(operator.id))
  const replacement=available.find((operator:any)=>original?.specialization&&operator.specialization===original.specialization)??available[0]
  if(replacement&&chosen.size<limit){chosen.add(replacement.id);replacements.set(id,replacement.id)}
 }
 for(const operator of eligible){
  if(chosen.size>=Math.min(limit,selectedContract.value.minimumOperators))break
  chosen.add(operator.id)
 }
 members.value=[...chosen].slice(0,limit)
 const role=(id:string)=>members.value.includes(id)?id:replacements.get(id)??''
 leader.value=role(previous.leaderId)||members.value[0]||''
 deputy.value=role(previous.deputyId)||''
 if(deputy.value===leader.value||!deputy.value)deputy.value=members.value.find(id=>id!==leader.value)??''
 syncLeadership();preview.value=null;planError.value=''
 const unavailable=originalIds.filter(id=>!eligible.some((operator:any)=>operator.id===id)).length
 const left=originalIds.length-unavailable-originalIds.filter(id=>members.value.includes(id)).length
 formationNotice.value=(unavailable?unavailable+' integrante(s) anterior(es) indisponível(is); '+replacements.size+' substituído(s). ':'Formação anterior recuperada. ')+(left?left+' sem lugar no transporte. ':'')+(members.value.length<selectedContract.value.minimumOperators?'Ainda faltam operadores aptos.':'Revise integrantes, liderança e transporte antes de mobilizar.')
}
const availableRoster=computed(()=>people.value.operators.filter(canSelectOperator))
const contractOutlook=computed(()=>new Map<string,any>(data.value.contracts.filter((contract:any)=>['available','accepted'].includes(contract.status)).map((contract:any)=>{
 const goal:ReturnObjective|null=contract.returnObjective??null
 const client=goal?clientReturnVehicle(goal):undefined
 const vehicles=client?[]:readyVehicles.value.filter(vehicle=>vehicleSupportsMission(vehicle,contract.type,goal))
 const seats=formationSeats(goal,contract.minimumOperators??2,vehicles,client)
 return [contract.id,{risk:contractRisk(contract),fit:contractFit(contract,availableRoster.value,seats.limit),turns:contractTurns(contract)}]
})))
const seatPlan=computed(()=>formationSeats(objective.value,selectedContract.value?.minimumOperators??2,availableVehicles.value,clientVehicle.value))
const formationCrew=computed(()=>members.value.map(id=>people.value.operators.find((operator:any)=>operator.id===id)).filter(Boolean))
const formationStrengths=computed(()=>teamStrengths(fitWeights.value,formationCrew.value))
const specialtyGaps=computed(()=>missingSpecialties(selectedContract.value?.type??'',formationCrew.value))
function appointLeader(id:string){
 if(locked.value||!members.value.includes(id)||leader.value===id)return
 const previous=leader.value
 leader.value=id
 if(!deputy.value||deputy.value===id)deputy.value=previous
 preview.value=null;planError.value=''
}
function syncLeadership(){
 if(!members.value.includes(leader.value))leader.value=''
 if(!members.value.includes(deputy.value)||deputy.value===leader.value)deputy.value=''
}
function toggleMember(operator:any){
 if(locked.value)return
 if(members.value.includes(operator.id))members.value=members.value.filter(id=>id!==operator.id)
 else if(canSelectOperator(operator)&&members.value.length<seatPlan.value.limit)members.value=[...members.value,operator.id]
 else return
 syncLeadership();preview.value=null;planError.value='';formationNotice.value=''
}
function reconcileFormation(){
 const eligible=new Set(people.value.operators.filter(canSelectOperator).map((o:any)=>o.id))
 const kept=members.value.filter(id=>eligible.has(id))
 if(kept.length!==members.value.length){
  const removed=members.value.length-kept.length
  members.value=kept;syncLeadership();preview.value=null;preparationStep.value='team'
  formationNotice.value=removed===1?'Um operador ficou indisponível e foi removido da formação.':removed+' operadores ficaram indisponíveis e foram removidos da formação.'
 }
}
const transportCatalogId=computed(()=>selectedVehicle.value?.catalogId??clientVehicle.value?.id)
const operatorCapacity=computed(()=>transportOperatorCapacity(transportCatalogId.value))
const transportFull=computed(()=>!!selectedVehicle.value&&operatorCount.value>operatorCapacity.value)
const kitForecast=computed(()=>{
 const formation=new Set(members.value)
 const specializations=new Set<string>(people.value.operators
  .filter((operator:any)=>formation.has(operator.id))
  .map((operator:any)=>operator.specialization))
 return missionKitEffects(readyKits.value,equipmentIds.value,selectedContract.value?.type??'',specializations,transportCatalogId.value)
})
const specialtyForecast=computed(()=>{
 const ids=new Set(members.value)
 const crew=people.value.operators.filter((o:any)=>ids.has(o.id)).map((o:any)=>({name:o.name,specialization:o.specialization,health:o.health,fatigue:o.fatigue,morale:o.morale,eligible:o.injurySeverity!=='serious'}))
 return [0,1,2,3].flatMap(stage=>specialtyEffects(crew,selectedContract.value?.type??'',stage).contributions.map(item=>({...item,stage:operationStage(selectedContract.value?.type??'',stage)?.name??'Etapa'})))
})
const surveyPreparation=computed(()=>{
 const goal=surveyObjective.value
 if(!goal)return null
 const formation=new Set(members.value)
 const selected=new Set(equipmentIds.value)
 return evaluateSurveyPreparation(goal,people.value.operators.filter((o:any)=>formation.has(o.id)),readyKits.value.filter(k=>selected.has(k.id)))
})
const surveyKitLevel=(quality:number)=>['I','II','III'][quality-1]??String(quality)
const seatsMissing=computed(()=>transportFull.value||!!plannedReturn.value?.compatible&&plannedReturn.value.seats.free<0)
const overloaded=computed(()=>kitForecast.value.load>kitForecast.value.limit)
const plannedReturn=computed(()=>objective.value?returnCapacity(
 objective.value,selectedVehicle.value?.type??clientVehicle.value?.type??'foot',operatorCount.value,
 kitForecast.value.load,operatorCapacity.value,kitForecast.value.limit,
):null)
const returnReady=computed(()=>{
 const capacity=plannedReturn.value
 return !capacity||!!data.value.logistics&&capacity.compatible&&capacity.load.free>=0&&capacity.seats.free>=0
})
function returnRequirement(objective:ReturnObjective,type?:string){
 if(objective.kind==='survey'){
  const sites=objective.sites===1?'1 local':objective.sites+' locais'
  const access=objective.modes.length===1?' · '+transportModeLabels[objective.modes[0]!]:''
  return sites+' · Relatório '+objective.detail+access
 }
 if(objective.kind==='cargo'&&objective.escortCarrier){
  const carrier=objective.escortCarrier==='client'?'Comboio do cliente':'Carga na frota própria'
  return objective.name+' · '+objective.units+' de carga · '+carrier
 }
 const required=objective.kind==='cargo'
  ? objective.name+' · reserve '+objective.units+' de carga'+(objective.explosiveHazard?' · ameaça explosiva':'')
  : 'Reserve '+objective.people+' '+(objective.people===1?'lugar':'lugares')+(type==='extraction'?' para evacuação':' para resgatados')
 const vehicle=clientReturnVehicle(objective)
 if(vehicle)return required+' · '+vehicle.name+' fornecido pelo cliente ('+vehicle.operatorCapacity+' lugares)'
 return required+' · '+(type==='extraction'?'Frota própria: ':'')+objective.modes.map(mode=>transportModeLabels[mode]).join(' / ')
}
const pendingStore=useState<Record<string,any>>('operation-commands',()=>({}))
const pending=computed({get:()=>pendingStore.value[props.game.id]??null,set:(value:any)=>{pendingStore.value={...pendingStore.value,[props.game.id]:value}}})
const locked=computed(()=>busy.value||!!pending.value),base=()=>'/api/v1/games/'+props.game.id
const money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100)
const statusNames:any={rival_active:'Em execução por rival',rival_completed:'Concluído por rival',rival_failed:'Rival fracassou',available:'Disponível',accepted:'Aceito',active:'Em execução',awaiting_decision:'Aguardando decisão',returning:'Retornando',completed:'Concluído',failed:'Fracassado',expired:'Expirado',cancelled:'Cancelado',withdrawn:'Retirada concluída'}
const orderedReports=computed(()=>[...reports.value].sort((a,b)=>b.turn-a.turn||Number(b.id.split(':').at(-1))-Number(a.id.split(':').at(-1))))
const closingReport=computed(()=>orderedReports.value.find(report=>report.paymentCents!==undefined))
const closingCash=computed(()=>selectedMission.value?missionCashImpact(selectedMission.value.id,props.ledger??[]):null)
const returnCrew=computed<{operatorId:string;name:string;availability?:string;shakenTurns?:number;injurySeverity?:string;health?:number;fatigue?:number;morale?:number}[]>(()=>closingReport.value?.crewAtReturn??[])
const readyAtReturn=computed(()=>returnCrew.value.filter(operator=>operator.availability==='available').length)
const progressReports=computed(()=>orderedReports.value.filter(report=>report!==closingReport.value).map(report=>({
 ...report,heading:missionReportTitle(report.title),result:missionReportOutcome(report.outcome),reason:missionStageReason(report),
})))
const executionReport=computed(()=>progressReports.value.find(report=>report.stageIndex===2&&['success','partial','failure','complication'].includes(report.outcome)))
const closingReason=computed(()=>{
 const closing=closingReport.value
 if(!closing)return ''
 if(closing.shockWithdrawal)return 'A equipe se retirou após o abalo.'
 return closing.returnFailure??missionClosingReason(
  closing,executionReport.value,progressReports.value.find(report=>report.outcome==='returning'),
 )
})
function diplomaticSummary(contract:any){
 const effect=contract?.diplomacy;
 if(!effect)return '';
 if(effect.restricted)return 'O governo local restringiu esta oferta para PMCs do país de origem da sua companhia.';
 if(effect.level==='cooperative')return 'A boa relação com o país da operação reduz um pouco o risco de contratempos.';
 return (effect.level==='conflict'?'Os dois países estão em conflito. ':'A relação com o país da operação está '+(effect.level==='hostile'?'hostil. ':'tensa. '))+
  'O risco de complicações é maior'+(effect.premiumCents?' e a oferta inclui '+money(effect.premiumCents)+' a mais.':'.');
}
const missionDecisions=computed(()=>new Map<string,any>(data.value.decisions.map((decision:any)=>[decision.missionId,decision])))
function missionCrew(mission:any){
 const finished=mission.endedTurn!==null
 const snapshot=(selectedMission.value?.id===mission.id?closingReport.value?.crewAtReturn:undefined)??mission.recentReports?.find((entry:any)=>entry.paymentCents!==undefined)?.crewAtReturn??[]
 const conditions=finished?snapshot:people.value.operators
 return mission.crew.map((member:any)=>{
  const condition=conditions.find((entry:any)=>(finished?entry.operatorId:entry.id)===member.operatorId)
  const role=member.operatorId===mission.leaderId?'Líder':member.operatorId===mission.deputyId?'Substituto':''
  const availability=condition?(availabilityLabels[condition.availability]??'Vínculo encerrado'):'Condição sem registro'
  return {...member,condition,caption:[role,availability].filter(Boolean).join(' · ')}
 })
}

function contractMatchesStatus(contract:any){
 if(statusFilter.value==='all')return true
 if(statusFilter.value!=='board')return contract.status===statusFilter.value
 return boardStatuses.includes(contract.status)||navigationNews.status(props.game.id,'contracts.'+contract.id+'.intelligence')==='new'||dossierId.value===contract.id
}
const contracts=computed(()=>data.value.contracts.filter((c:any)=>(!filter.value||c.type===filter.value)&&(!props.regionId||c.regionId===props.regionId)&&contractMatchesStatus(c)&&(!search.value||[c.title,c.regionName,c.countryName,c.clientName,c.rival?.name].join(' ').toLocaleLowerCase('pt-BR').includes(search.value.toLocaleLowerCase('pt-BR')))).sort((a:any,b:any)=>contractRank(a)-contractRank(b)||(a.mobilizationDueTurn??a.expiresTurn??Infinity)-(b.mobilizationDueTurn??b.expiresTurn??Infinity)))
function contractRank(c:any){return c.status==='accepted'?0:(data.value.pendingOrders??[]).some((o:any)=>o.target===c.id&&o.kind==='accept')?1:c.status==='available'?(impediments(c).length?3:2):c.status==='rival_active'?5:4}
const agendaContract=computed(()=>props.agendaContractId?data.value.contracts.find((contract:any)=>contract.id===props.agendaContractId):null)
const visibleContracts=computed(()=>agendaContract.value?[agendaContract.value]:contracts.value)
const operationSlotFree=computed(()=>data.value.missions.filter((mission:any)=>ongoingMissionStatuses.includes(mission.status)).length
 +(data.value.pendingOrders??[]).filter((order:any)=>order.kind==='start').length<(data.value.capacity??1))
const contractGroups=computed(()=>{
 const ready:any[]=[],missing:any[]=[],others:any[]=[]
 for(const contract of visibleContracts.value){
  const open=['available','accepted'].includes(contract.status)&&!scheduled(contract.id,'start').length
  ;(!open?others:impediments(contract).length?missing:ready).push(contract)
 }
 return [
  {id:'ready',title:operationSlotFree.value?'Posso fazer agora':'Prontos, à espera de vaga de operação',contracts:ready},
  {id:'missing',title:'O que falta para fazer',contracts:missing},
  {id:'others',title:'Agendados, com rivais ou encerrados',contracts:others},
 ].filter(group=>group.contracts.length)
})
const contractsById=computed(()=>new Map<string,any>(data.value.contracts.map((contract:any)=>[contract.id,contract])))
const dossier=computed(()=>dossierId.value?contractsById.value.get(dossierId.value):null)
const operationalReport=computed(()=>dossier.value?.operationalReport)
const operationalPreparation=computed(()=>operationalReport.value?.stale?null:operationalReport.value?.preparation)
const skillNames:Record<string,string>={
 combat:'Combate',endurance:'Resistência',leadership:'Liderança',medical:'Medicina',
 perception:'Percepção',stealth:'Furtividade',technical:'Técnica',
}
function showDossier(id:string){
 dossierId.value=id
 navigationNews.markRead(props.game.id,'contracts.'+id+'.offer:new')
}
function showContractBriefing(id:string){
 showDossier(id)
 nextTick(()=>panelElement.value?.querySelector<HTMLElement>('dialog[open] .contract-dossier-briefing')?.scrollIntoView({block:'start'}))
}
function closeDossier(){
 dossierId.value=null
 dossierIntelProcessing.value=false
}
function contractAction(contract:any){
 const orders=scheduled(contract.id)
 if((contract.status==='accepted'||(contract.status==='available'&&orders.some((order:any)=>order.kind==='accept')))
  &&!orders.some((order:any)=>['start','cancel'].includes(order.kind)))return 'Planejar missão'
 if(contract.status==='available'&&!contract.diplomacy?.restricted&&!orders.length)return 'Preparar missão'
 if(activeMissionsByContract.value.has(contract.id))return 'Acompanhar operação'
}
function actOnContract(contract:any){
 closeDossier()
 const mission=activeMissionsByContract.value.get(contract.id)
 if(contractAction(contract)==='Acompanhar operação'&&mission)emit('follow-operation',mission.id)
 else openContract(contract)
}
function contractDeadline(contract:any){
 if(contract.status==='accepted')return 'Mobilizar até '+dateAt(contract.mobilizationDueTurn??contract.expiresTurn)
 if(contract.status==='available'){
  if(contract.expiresTurn==null)return 'Prazo indisponível'
  const days=campaignDayOffset(campaignTimeAt(props.game.date,props.game.currentTurn,contract.expiresTurn,props.game.dailyFromTurn),new Date(props.game.date))
  if(days<=0)return days===0?'Vence hoje':'Prazo encerrado'
  return `Vence em ${days} ${days===1?'dia':'dias'}`
 }
}
function openContract(contract:any){
 navigationNews.markRead(props.game.id,'contracts.'+contract.id+'.offer:new')
 emit('clear-agenda-contract')
 if(selectedContract.value?.id!==contract.id)plan(contract)
 else nextTick(()=>scrollCampaignElement(plannerElement.value))
}
const availabilityLabels:Record<string,string>={
 available:'Disponível',training:'Em treinamento',rest:'Em descanso',recovery:'Em recuperação',
 mission:'Em missão',contract_pending:'Renovação pendente',recovery_needed:'Precisa de recuperação',exhausted:'Precisa descansar',
}
function planningAvailability(operator:any){
 if(pendingOperatorIds.value.has(operator.id))return 'Mobilização agendada'
 const label=(availabilityLabels[operator.availability]??'Indisponível')+(operator.missionAvailable&&operator.reservation&&operator.reservation.kind!=='mission'?' · interrompe na mobilização':'')
 const reservation=operator.reservation
 const contract=selectedContract.value
 const deadline=contract?.mobilizationDueTurn??contract?.expiresTurn
 if(!reservation){
  if(operator.baseActivity==='rest')return label+' · Descanso automático'
  return label
 }
 if(reservation.kind==='mission'){
  const mission=data.value.missions.find((m:any)=>m.id===reservation.source_id)
  if(!mission)return label
  if(mission.status==='awaiting_decision')return label+' · aguardando decisão'
  return label+' · '+(mission.status==='returning'?'retorno previsto':'próxima etapa')+
   ' em '+dateAt(mission.stageDueTurn)+(deadline!=null&&mission.stageDueTurn>=deadline?' · coincide com o prazo ou ocorre depois':'')
 }
 const end=reservation.end_turn
 return end==null?label:label+' · atividade prevista até '+dateAt(end)+
  (deadline!=null&&end>=deadline?' · coincide com o prazo ou termina depois':'')
}
const scheduled=(target:string,kind?:string)=>(data.value.pendingOrders??[]).filter((o:any)=>o.target===target&&(!kind||o.kind===kind))
const launchScheduled=computed(()=>!!launchContract.value&&scheduled(launchContract.value,'start').length>0)
const activeMissionsByContract=computed(()=>new Map<string,any>(data.value.missions.filter((m:any)=>ongoingMissionStatuses.includes(m.status)).map((m:any)=>[m.contractId,m])))
const launchedMission=computed(()=>activeMissionsByContract.value.get(launchContract.value)
 ??data.value.missions.find((m:any)=>activeMissionsByContract.value.get(m.contractId)?.id===m.id&&m.startedTurn>=props.game.currentTurn-1))
const name=(id:string)=>people.value.operators.find((o:any)=>o.id===id)?.name||id
const leadershipLabel=(id:string)=>{const op=people.value.operators.find((o:any)=>o.id===id);return `${name(id)} · Liderança ${op?.attributes?.leadership??'—'}`}
async function refresh(){try{const [ops,staff]=await Promise.all([$fetch<any>(base()+'/operations'),$fetch<any>(base()+'/personnel')]);data.value=ops;people.value=(staff as any).plannedPersonnel??staff;
 if(selectedContract.value){const updated=ops.contracts.find((c:any)=>c.id===selectedContract.value.id);if(updated&&['available','accepted'].includes(updated.status)){selectedContract.value=updated;reconcileFormation()}else closePreparation()}
 return true}catch(e:any){error.value=e.data?.message||'Não foi possível carregar as operações.';return false}}
function resolveDecision(decisionId:string,choice:string){return run('/decisions/'+decisionId+'/resolve',{choice})}
async function run(path:string,body:any={}){
 if(busy.value)return
 const command=pending.value||{path,body:{...body,requestId:crypto.randomUUID(),expectedVersion:body.expectedVersion??data.value.stateVersion}}
 pending.value=command;busy.value=true;emit('processing',true);error.value='';notice.value='';let done=false
 try{const response=await $fetch<any>(base()+command.path,{method:'POST',body:command.body});if(!await refresh())return;pending.value=null;preview.value=null;
 if(command.path.endsWith('/accept')){const accepted=data.value.contracts.find((c:any)=>command.path==='/contracts/'+c.id+'/accept');if(accepted&&!selectedContract.value)plan(accepted)}
 else if(command.path.endsWith('/start')){launchContract.value=command.path.split('/')[2];closePreparation()}
 else if(command.path.endsWith('/cancel'))closePreparation()
 withdrawal.value=null;notice.value=response.cancelledOrderId?'Ordem removida. A ação não será confirmada.':response.queued?'':({accept:'Contrato aceito agora. Confira o prazo de mobilização.',cancel:'Contrato cancelado, sem passagem de tempo.',decision:'Resposta registrada. A equipe executará a ordem no próximo período.',withdraw:'Retirada ordenada. A equipe retorna no próximo período.'} as Record<string,string>)[response.action]||'';done=true}
 catch(e:any){if(e.status>=400&&e.status<500){pending.value=null;preview.value=null;await refresh()}error.value=e.data?.message||'Falha de conexão. Repetir usará o mesmo comando.'}
 finally{busy.value=false;emit('processing',!!pending.value)}
 if(done){if(command.path.endsWith('/accept')&&selectedContract.value?.status==='accepted'&&preparationStep.value==='plan')await review();emit('changed')}
}
function plan(c:any){
 preparationScrollTop=contractScrollport?.scrollTop;preparationStep.value='team';furthestStep.value=0
 missionContext.value={gameId:props.game.id,contractId:c.id,title:c.title,type:c.type,requiredEquipment:c.requiredEquipment}
 planError.value='';formationNotice.value='';preselectedKitCategories.clear();equipmentIds.value=[];vehicleId.value=''
 selectedContract.value=c;preview.value=null;members.value=[];leader.value='';deputy.value=''
 posture.value='balanced';priority.value='team_safety';risk.value='medium';policy.value='normal'
}
function planBody(){return {equipmentIds:[...equipmentIds.value],vehicleId:selectedVehicle.value?.id??null,memberIds:[...members.value],leaderId:leader.value||undefined,deputyId:deputy.value||null,directives:{posture:posture.value,priority:priority.value,riskTolerance:risk.value,withdrawalPolicy:policy.value}}}
async function review(){if(locked.value)return;busy.value=true;emit('processing',true);error.value='';notice.value='';planError.value='';preview.value=null;try{const body=planBody();preview.value={...await $fetch<any>(base()+'/contracts/'+selectedContract.value.id+'/plan',{method:'POST',body}),body};preparationStep.value='launch'}catch(e:any){planError.value=e.data?.message||'Formação inválida.'}finally{busy.value=false;emit('processing',false)}}
const reportsLoading=ref(false)
const missionDetailTab=ref<'overview'|'reports'>('overview')
function closeMissionDetails(){selectedMission.value=null;withdrawal.value=null}
let reportRequest=0
function confirmWithdrawal(m:any){
 if(selectedMission.value?.id!==m.id||withdrawal.value?.id!==m.id||locked.value||scheduled(m.id).length||!['active','awaiting_decision'].includes(m.status))return
 return run('/missions/'+m.id+'/withdraw')
}
async function details(m:any,tab:'overview'|'reports'='overview'){
 const request=++reportRequest,gameId=props.game.id
 selectedMission.value=m;missionDetailTab.value=tab;withdrawal.value=null;reports.value=[];departure.value=null;reportsLoading.value=true
 const [detail,history]=await Promise.allSettled([$fetch<any>(base()+'/missions/'+m.id),$fetch<any[]>(base()+'/missions/'+m.id+'/reports?limit=100')])
 if(request!==reportRequest||props.game.id!==gameId||selectedMission.value?.id!==m.id)return
 if(detail.status==='fulfilled')departure.value=detail.value.intelligenceAtDeparture
 if(history.status==='fulfilled'){
  reports.value=history.value
  if(m.endedTurn!=null&&data.value.stateVersion===props.game.stateVersion)navigationNews.markRead(gameId,'operations.history:'+m.id)
 }
 if(detail.status==='rejected'||history.status==='rejected')error.value='Não foi possível carregar todos os relatórios. Tente abrir novamente.'
 reportsLoading.value=false
}

let loadingArchiveTarget:any=null
async function loadArchiveTarget(target:{id:string;report?:boolean}){
 const prefix='operations-m-'
 if(!target.id.startsWith(prefix)||loadingArchiveTarget===target)return
 const id=target.id.slice(prefix.length),gameId=props.game.id
 if(missionDirectory.value.some((mission:any)=>mission.id===id))return
 loadingArchiveTarget=target
 try{
  const mission=await $fetch<any>(base()+'/missions/'+encodeURIComponent(id))
  if(props.game.id===gameId&&props.cardTarget===target&&props.active)focusedArchive.value={gameId,mission}
 }catch{
  if(props.game.id===gameId&&props.cardTarget===target){error.value='Não foi possível localizar a missão. Tente abrir novamente pelo histórico do operador.';emit('card-opened',target)}
 }finally{if(loadingArchiveTarget===target)loadingArchiveTarget=null}
}
watch(()=>[props.cardTarget,data.value,focusedArchive.value,operationSection.value,props.active],()=>{
 const target=props.cardTarget
 if(!target||!props.active)return
 void loadArchiveTarget(target)
 requestAnimationFrame(()=>{
  if(props.cardTarget!==target||!props.active)return
  const card=document.getElementById(target.id)
  if(!card?.getClientRects().length||!panelElement.value?.contains(card))return
  card.focus({preventScroll:true})
  scrollCampaignElement(card)
  if(target.report){
   const mission=missionDirectory.value.find((item:any)=>'operations-m-'+item.id===target.id)
   if(mission)details(mission,'reports')
  }
  emit('card-opened',target)
 })
},{flush:'post'})

watch(operationSection,closeMissionDetails)
watch(()=>props.game.id,()=>{focusedArchive.value=null;if(props.mode==='contracts'){launchContract.value='';closePreparation();closeDossier()}})
watch(()=>[props.game.id,props.game.stateVersion],async()=>{if(preview.value?.stateVersion!==props.game.stateVersion)preview.value=null;closeMissionDetails();await refresh()})
watch(()=>[props.active,props.agendaContractId],()=>closeDossier())
onMounted(async()=>{emit('processing',!!pending.value);await refresh()})

</script>
<template>
<div ref="panelElement" class="operations-panel" :aria-busy="busy" @click.capture="captureAction($event)">
 <ActionFeedback :target="feedbackTarget" :section="operationSection" :turn="game.currentTurn" v-model:error="error" v-model:notice="notice" />
 <FocusDialog v-if="acceptReview" title="Revisar oferta atualizada" :busy="busy" :error="error" @close="acceptReview=null">
  <p>{{acceptReview.contract.offerUpdate?.summary}}</p>
  <p v-if="acceptReview.contract.offerUpdate?.analysisOutdated||acceptReview.contract.operationalReport?.stale">As estimativas de inteligência são anteriores à mudança.</p>
  <p>Pagamento máximo · {{money(acceptReview.contract.rewardCents)}}</p>
  <p v-if="acceptReview.contract.securityCoverage">Cobertura · {{formatCampaignDuration(acceptReview.contract.securityCoverage.turns)}} · mínimo {{acceptReview.contract.minimumOperators}} operadores</p>
  <p v-if="acceptReview.contract.returnObjective">{{returnRequirement(acceptReview.contract.returnObjective,acceptReview.contract.type)}}</p>
  <p v-if="acceptReview.version!==data.stateVersion">A partida avançou. Atualize esta revisão antes de confirmar.</p>
  <template #footer>
   <div class="action-row">
    <button type="button" class="secondary" @click="showContractBriefing(acceptReview.contract.id);acceptReview=null">Ver briefing e estimativas</button>
    <button type="button" class="primary" :disabled="locked" @click="confirmOffer">{{acceptReview.version!==data.stateVersion?'Rever condições atuais':'Aceitar condições atuais'}}</button>
   </div>
  </template>
 </FocusDialog>
 <section v-if="pending&&!busy" class="panel"><p>Comando aguardando confirmação. A repetição não duplica efeitos.</p><button class="primary action-block" @click="run(pending.path,pending.body)">Repetir comando</button></section>
 <section v-if="mode==='contracts'&&(launchScheduled||launchedMission)" class="panel mission-handoff">
  <h2>{{launchScheduled?'Mobilização agendada':launchedMission.contractTitle||'Mobilização confirmada'}}</h2>
  <p v-if="launchScheduled">Confira a ordem e os custos antes de confirmar o próximo avanço.</p>
  <button v-else type="button" class="primary action-block" :disabled="locked" @click="emit('follow-operation',launchedMission.id)">Acompanhar operação →</button>
 </section>
 <section v-if="mode==='operations'&&!viewingHistory&&(data.pendingOrders??[]).some((o:any)=>o.kind==='start')" class="panel mission-handoff"><h2>Mobilização aguardando confirmação</h2><p>Avance o tempo para confirmar o início. Os operadores e recursos estão comprometidos no planejamento; as reservas são confirmadas no avanço.</p><button class="secondary action-block" :disabled="locked" @click="emit('navigate','contracts')">Revisar contratos →</button></section>
 <h1 v-if="viewingHistory" class="operations-history-title section-page-title">Histórico de operações</h1>
 <div v-else-if="mode==='operations'" class="operations-capacity visual-panel">
  <CapacityBar label="Operações simultâneas" :value="data.missions.filter((m:any)=>ongoingMissionStatuses.includes(m.status)).length" :maximum="data.capacity??0" />
  <span v-if="data.decisions.length" class="operations-pending" role="status">{{data.decisions.length}} {{data.decisions.length===1?'decisão pendente':'decisões pendentes'}}</span>
 </div>
 <SectionNav :game-id="game.id" scope="operations" v-if="mode==='operations'&&!viewingHistory" v-model="operationSection" label="Seções de operações" :disabled="locked" :items="[['missions','Em andamento'],['history','Histórico']]" />
 <p v-if="mode==='contracts'&&data.decisions.length" class="batch-result">{{data.decisions.length}} decisão(ões) pendente(s). Consulte a decisão no card da missão em andamento.</p>
 <template v-if="mode==='contracts'">
  <section v-if="selectedContract&&!agendaContract" ref="plannerElement" class="panel visual-panel mission-planner">
   <div class="planner-heading">
    <button type="button" class="planner-back secondary" :disabled="locked" @click="backToContracts">← Contratos</button>
    <span>{{selectedContract.countryName}}</span>
   </div>
   <h2><GameLabel kind="mission" :code="selectedContract.type" :label="selectedContract.title" /></h2>
   <p v-if="selectedContract.diplomacy">{{diplomaticSummary(selectedContract)}}</p>
   <p v-if="selectedContract.status==='available'&&selectedContract.offerUpdate">{{selectedContract.offerUpdate.summary}}<span v-if="selectedContract.offerUpdate.analysisOutdated"> Sua análise de risco é anterior à mudança.</span></p>
   <p v-if="selectedContract.securityCoverage">Cobertura do posto · {{formatCampaignDuration(selectedContract.securityCoverage.turns)}} · mínimo {{selectedContract.minimumOperators}} operadores</p>
   <p class="planner-deadline">{{selectedContract.status==='accepted'?'Mobilizar até ':'Aceitar até '}}{{dateAt(selectedContract.mobilizationDueTurn??selectedContract.expiresTurn)}}</p>
   <nav class="preparation-nav" aria-label="Etapas da missão">
    <button v-for="(step,index) in preparationSteps" :key="step[0]" type="button" :class="{active:preparationStep===step[0]}" :aria-current="preparationStep===step[0]?'step':undefined" :disabled="locked" @click="preparationStep=step[0]">
     <span aria-hidden="true">{{stepDone(step[0],index)?'✓':index+1}}</span>{{step[1]}}
    </button>
   </nav>

   <form id="mission-preparation-form" @submit.prevent="review" @change="preview=null;planError=''">
    <section v-show="preparationStep==='team'" class="preparation-stage">
     <h3 class="sr-only">Formação da missão</h3>
     <p v-if="surveyObjective">Recomendados: percepção, furtividade e técnica. Um atirador de precisão ou operador de drone pode ajudar na observação.</p>
     <div v-if="surveyPreparation" class="survey-advice" role="status">
      <p v-if="surveyPreparation.perception.recommended!==null"><strong>Percepção recomendada: {{surveyPreparation.perception.recommended}}</strong> · {{surveyPreparation.perception.best?'Maior na equipe: '+surveyPreparation.perception.best.value+' ('+surveyPreparation.perception.best.name+')':'Nenhum operador selecionado'}}.</p>
      <p v-else><strong>Percepção e furtividade são recomendadas</strong><span v-if="surveyPreparation.perception.best"> · Maior percepção: {{surveyPreparation.perception.best.value}} ({{surveyPreparation.perception.best.name}})</span>.</p>
      <p v-if="surveyPreparation.perception.met===true">Recomendação de percepção atendida.</p>
      <p v-else-if="surveyPreparation.perception.met===false">Percepção abaixo da recomendação. Isso não impede o início da missão.</p>
     </div>
     <FormationSlots :crew="formationCrew" :seats="seatPlan" :minimum="Math.max(2,selectedContract.minimumOperators??2)" :leader="leader" :deputy="deputy" :strengths="formationStrengths" :attribute-names="formationAttributeNames" :familiarity="familiarity" :disabled="locked" @lead="appointLeader" />
     <p v-if="seatsMissing&&selectedVehicle" role="status" class="formation-notice">{{operatorCount}} operadores não cabem em {{selectedVehicle.name}}. Reduza a equipe ou troque o transporte na etapa Kits.</p>
     <p v-if="specialtyGaps.length" class="formation-gaps">Especialidades que faltam: {{specialtyGaps.map(gap=>gap.label.toLowerCase()+' (até +'+gap.bonus.toLocaleString('pt-BR')+')').join(', ')}}.</p>
     <button v-if="lastFormation" type="button" class="secondary action-block" :disabled="locked" @click="repeatFormation">Repetir última formação</button>
     <p v-if="formationNotice" role="status" class="formation-notice">{{formationNotice}}</p>
     <p v-if="!formationOptions.length">Nenhum operador contratado. Recrute para iniciar a preparação.</p>
     <fieldset v-else :disabled="locked" class="formation-list">
      <legend>Selecionar operadores <span v-if="fitWeights.length">· Compatibilidade de atributos /100</span></legend>
      <label v-for="o in formationOptions" :key="o.id" class="member-check formation-operator" :class="{selected:members.includes(o.id),unavailable:!canSelectOperator(o)}">
       <input type="checkbox" :checked="members.includes(o.id)" :disabled="!members.includes(o.id)&&(!canSelectOperator(o)||operatorCount>=seatPlan.limit)" @change="toggleMember(o)">
       <OperatorPortrait :name="o.name" :specialization="o.specialization" :gender="o.gender" :portrait-variant="o.portraitVariant" />
       <span class="formation-operator-info">
        <strong>{{o.name}}</strong>
        <small>{{specialtyNames[o.specialization]??o.specialization}} · {{planningAvailability(o)}}</small>
        <small v-if="fitWeights.length">{{fitWeights.slice(0,3).map(([key])=>formationAttributeNames[key]+' '+(o.attributes?.[key]??0)).join(' · ')}}</small>
       </span>
       <MetricBar v-if="fitWeights.length" class="formation-fit" label="Compatibilidade de atributos" :value="o.fit" :maximum="100" :display-value="o.fit+'/100'" hide-label />
      </label>
     </fieldset>
     <ul v-if="specialtyForecast.length" class="formation-specialties" aria-label="Especialidades da equipe úteis nesta missão">
      <li v-for="item in specialtyForecast" :key="item.stage+item.specialization"><strong>{{item.label}}</strong> · {{item.operator}} · +{{item.impact.toLocaleString('pt-BR',{maximumFractionDigits:1})}} de desempenho em “{{item.stage}}”</li>
     </ul>
     <div v-if="members.length" class="planning-directives formation-leadership">
      <label class="personnel-label">Substituto
       <select v-model="deputy" :disabled="locked">
        <option value="">Sem substituto</option>
        <option v-for="id in members.filter(id=>id!==leader)" :key="id" :value="id">{{leadershipLabel(id)}}</option>
       </select>
      </label>
     </div>
     <details class="card-details">
      <summary>Atributos recomendados</summary>
      <MissionFit :contract="selectedContract" :operators="formationOptions" />
      <div class="preparation-links action-row">
       <button type="button" class="secondary" :disabled="locked" @click="leavePreparation('operators','roster')">Ver efetivo</button>
       <button type="button" class="secondary" :disabled="locked" @click="leavePreparation('operators','recruitment')">Recrutar operadores</button>
      </div>
     </details>
    </section>

    <section v-show="preparationStep==='kits'" class="preparation-stage">
     <h3>Equipamentos da missão</h3>
     <p>Obrigatórios · <KitList :categories="selectedContract.requiredEquipment" empty="nenhum" /></p>
     <ul v-if="kitOptions.length>1" class="other-kit-options">
      <li v-for="option in kitOptions.slice(1)" :key="option.category">
       <div><GameLabel kind="kit" :code="option.category" /><small v-if="option.dueTurn!=null">Previsão · {{dateAt(option.dueTurn)}}</small></div>
       <button type="button" class="secondary action-block" :disabled="locked" @click="leavePreparation('infrastructure',option.section,option)">{{option.action}}</button>
      </li>
     </ul>
     <template v-if="data.logistics">
      <p v-if="clientVehicle">Transporte do cliente · {{clientVehicle.name}}</p>
      <label v-else-if="readyVehicles.length" class="personnel-label">Transporte
       <select v-model="vehicleId" :disabled="locked">
        <option value="" :disabled="!!objective&&!objective.modes.includes('foot')">{{objective&&!objective.modes.includes('foot')?'Selecione um veículo':'A pé'}}</option>
        <option v-for="vehicle in availableVehicles" :key="vehicle.id" :value="vehicle.id">
         {{vehicle.name}} · {{transportOperatorCapacity(vehicle.catalogId)}} lugares · carga {{transportLoadCapacity(vehicle.catalogId)}} · {{vehicle.condition}}%
        </option>
        <optgroup v-if="incompatibleVehicles.length" label="Incompatíveis com esta missão">
         <option v-for="vehicle in incompatibleVehicles" :key="vehicle.id" :value="vehicle.id" disabled>{{vehicle.name}}</option>
        </optgroup>
       </select>
      </label>
      <p v-if="selectedVehicle">−{{selectedVehicle.fatigueReduction}} de fadiga na primeira e na última etapa.</p>
      <div v-if="!clientVehicle&&(!availableVehicles.length||!returnReady)" class="preparation-links action-row">
       <button type="button" class="secondary" :disabled="locked" @click="leavePreparation('infrastructure','garage')">Ver Garagem · {{availableVehicles.length?'ver opções de transporte':readyVehicles.length?'sem veículos compatíveis':'sem veículos disponíveis'}}</button>
      </div>
     </template>
     <p v-if="!objective||objective.kind!=='passengers'&&plannedReturn?.compatible" role="status">
      {{selectedVehicle?'Operadores':'Operadores a pé'}} {{operatorCount}} / {{operatorCapacity}}<strong v-if="transportFull"> · Reduza a equipe ou escolha um veículo com mais vagas</strong>
     </p>
     <button v-if="seatsMissing" type="button" class="secondary action-block" :disabled="locked" @click="preparationStep='team'">Ajustar equipe</button>
     <p v-if="data.logistics&&!objective" role="status">
      Carga {{kitForecast.load}} / {{kitForecast.limit}}<strong v-if="overloaded"> · Acima do limite</strong>
     </p>
     <section v-if="objective&&plannedReturn" class="panel" :aria-label="surveyObjective?'Acesso e carga dos kits':escortCarrier?'Capacidade na partida':'Capacidade de retorno'">
      <h3>{{surveyObjective?'Acesso e carga dos kits':escortCarrier?'Capacidade na partida':'Capacidade de retorno'}}</h3>
      <p v-if="escortCarrier==='client'">O comboio do cliente leva a carga. Reserve espaço apenas para os kits da equipe.</p>
      <button v-if="!data.logistics" type="button" class="secondary" :disabled="locked" @click="leavePreparation('infrastructure','garage')">Abrir Garagem na Sede</button>
      <p v-else-if="!plannedReturn.compatible">Transporte necessário · {{objective.modes.map(mode=>transportModeLabels[mode]).join(' / ')}}</p>
      <template v-else>
       <p role="status">Carga · {{plannedReturn.load.used}} dos kits<span v-if="plannedReturn.load.reserved"> + {{plannedReturn.load.reserved}} {{escortCarrier?'da carga contratada':'do objetivo'}}</span> / {{plannedReturn.load.limit}}
        <strong> · {{plannedReturn.load.free<0?'Faltam '+(-plannedReturn.load.free):plannedReturn.load.free+' livres'}}</strong>
       </p>
       <p v-if="objective.kind==='passengers'" role="status">Lugares · {{plannedReturn.seats.used}} operadores + {{plannedReturn.seats.reserved}} {{selectedContract.type==='extraction'?'para evacuação':'resgatados'}} / {{plannedReturn.seats.limit}}
        <strong> · {{plannedReturn.seats.free<0?'Faltam '+(-plannedReturn.seats.free):plannedReturn.seats.free+' livres'}}</strong>
       </p>
      </template>
     </section>
     <p v-if="selectedContract.recommendedEquipment?.length">Recomendados · <KitList :categories="selectedContract.recommendedEquipment" /></p>
     <div v-if="surveyPreparation" class="survey-advice" role="status">
      <p><strong>Levantamento: kit de drone ou precisão nível {{surveyKitLevel(surveyPreparation.kit.recommendedQuality)}} recomendado.</strong></p>
      <p v-if="surveyPreparation.kit.best">Selecionado: {{surveyPreparation.kit.best.category==='drone'?'Drone':'Precisão'}} {{surveyKitLevel(surveyPreparation.kit.best.quality)}} · {{surveyPreparation.kit.met?'recomendação atendida':'nível abaixo do recomendado'}}.</p>
      <p v-else>Nenhum kit de drone ou precisão selecionado.</p>
      <p v-if="!surveyPreparation.kit.met">Esta recomendação não impede o início da missão.</p>
     </div>
     <fieldset v-if="readyKits.length" :disabled="locked">
      <legend>Kits aptos · efeitos estimados</legend>
       <p>Serviços em andamento são interrompidos na mobilização. O kit sai com a condição e os suprimentos atuais.</p>
      <label v-for="k in readyKits" :key="k.id" class="member-check">
       <input v-model="equipmentIds" type="checkbox" :value="k.id">
       <span>
        <GameLabel kind="kit" :code="k.category" :label="k.name" />
        · {{selectedContract.requiredEquipment?.includes(k.category)?'Categoria obrigatória':selectedContract.recommendedEquipment?.includes(k.category)?'Recomendado':'Opcional'}}
        <br><small>Condição {{k.condition}} · suprimentos {{k.supplies}} · carga {{k.missionWeight}}</small>
        <template v-if="kitForecast.effects[k.id]?.lines.length">
         <template v-for="line in kitForecast.effects[k.id].lines" :key="line"><br><small>{{line}}</small></template>
        </template>
        <template v-else><br><small>Sem benefício nesta missão</small></template>
        <template v-if="kitForecast.effects[k.id]?.reduced"><br><small>Efeito reduzido por repetição</small></template>
       </span>
      </label>
     </fieldset>
     <div class="preparation-links action-row">
      <button type="button" class="secondary" :disabled="locked" @click="leavePreparation('infrastructure','inventory')">Abrir Depósito</button>
     </div>
    </section>

    <section v-show="preparationStep==='plan'" class="preparation-stage">
     <h3>Revise o plano</h3>
     <p>{{operatorCount}} operadores · {{equipmentIds.length}} {{equipmentIds.length===1?'kit':'kits'}} · líder {{name(leader)||'não definido'}}.</p>
     <details v-if="blockedStep&&selectedContract.status==='available'" class="card-details">
      <summary>Aceitar com pendências</summary>
      <p>O prazo de mobilização começa no aceite. Termine a preparação antes de agendar a missão.</p>
      <button type="button" class="secondary action-block" :disabled="locked" @click="acceptBeforePreparation">Aceitar contrato agora</button>
     </details>
     <details class="advanced-options">
      <summary>Diretrizes da missão</summary>
      <div class="planning-directives">
       <label class="personnel-label">Postura<select v-model="posture" :disabled="locked"><option value="cautious">Cautelosa</option><option value="balanced">Equilibrada</option><option value="aggressive">Agressiva</option></select></label>
       <label class="personnel-label">Prioridade<select v-model="priority" :disabled="locked"><option value="objective">Objetivo</option><option value="team_safety">Segurança da equipe</option><option value="deadline">Prazo</option></select></label>
       <label class="personnel-label">Tolerância a risco<select v-model="risk" :disabled="locked"><option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option></select></label>
       <label class="personnel-label">Política de retirada<select v-model="policy" :disabled="locked"><option value="conservative">Conservadora</option><option value="normal">Normal</option><option value="persistent">Persistente</option></select></label>
      </div>
     </details>
    </section>
   </form>

   <section v-if="preparationStep==='launch'&&preview" class="preparation-stage">
    <h3>Revisão de mobilização</h3>
    <p v-if="preview.intelligenceAdvice">{{preview.intelligenceAdvice}}</p>
    <p>{{preview.operatorIds.map(name).join(', ')}}</p>
    <p>Líder: {{name(preview.leaderId)}}<span v-if="preview.deputyId"> · Substituto: {{name(preview.deputyId)}}</span> · Entrosamento: {{preview.familiarity}}/100</p>
    <p>{{selectedVehicle?.name??clientVehicle?.name??'A pé'}} · {{preview.operatorIds.length}} / {{preview.operatorCapacity}} operadores</p>
    <p v-if="preview.securityCoverage">Cobertura · {{formatCampaignDuration(preview.securityCoverage.turns)}} no posto, além da mobilização e entrega.</p>
    <p v-if="preview.returnPlan">{{surveyObjective?'Levantamento':escortCarrier?'Partida':'Retorno'}} · {{returnRequirement(preview.returnPlan.objective,selectedContract.type)}}. {{preview.returnPlan.capacity.load.free}} de carga livre<span v-if="preview.returnPlan.objective.kind==='passengers'"> · {{preview.returnPlan.capacity.seats.free}} lugares livres</span>.</p>
    <p>Mobilização: {{money(preview.mobilizationCents)}}<br>Adiantamento: {{money(preview.advanceCents)}}<br>Saldo previsto: {{money(preview.cashAfterCents)}}<br>Reserva máxima inicial: {{formatCampaignDuration(preview.maxTurns)}}<br>Carga dos kits: {{preview.load}} / {{preview.loadCapacity}}</p>
    <details class="card-details">
     <summary>Condições de mobilização</summary>
     <p>Falha ou retirada devolve o adiantamento e mantém a despesa de mobilização. Condições e reputação podem mudar. Kits ficam indisponíveis até o retorno. Desgaste e consumo não geram débito adicional.</p>
    </details>
   </section>
   <details class="card-details planner-briefing">
    <summary>Briefing e requisitos do contrato</summary>
    <p v-if="selectedContract.briefing">{{selectedContract.briefing}}</p>
    <p><OrganizationEmblem :id="selectedContract.clientId" />Contratante: {{selectedContract.clientName}} · até {{money(selectedContract.rewardCents)}}</p>
    <button type="button" class="secondary" @click="showContractBriefing(selectedContract.id)">Ver briefing e estimativas</button>
    <p v-if="objective">{{returnRequirement(objective,selectedContract.type)}}</p>
    <p>Mínimo: {{selectedContract.minimumOperators}} operadores · kits <KitList :categories="selectedContract.requiredEquipment" empty="nenhum obrigatório" />.</p>
   </details>

   <div class="planner-action">
    <template v-if="preparationStep==='team'">
     <p v-if="readiness.teamIssues.length" role="status">{{readiness.teamIssues[0]}}</p>
     <button v-if="formationOptions.length<selectedContract.minimumOperators" type="button" class="primary" :disabled="locked" @click="leavePreparation('operators','recruitment')">Recrutar operadores</button>
     <button v-else type="button" class="primary" :disabled="locked||!stepReady('team')" @click="preparationStep='kits'">Continuar para kits</button>
    </template>
    <template v-else-if="preparationStep==='kits'">
     <p v-if="kitOptions.length" role="status"><GameLabel kind="kit" :code="kitOptions[0].category" /> · {{kitOptions[0].dueTurn!=null?'Previsão '+dateAt(kitOptions[0].dueTurn):'Sem kit apto'}}</p>
     <p v-else-if="readiness.missingEquipment.length" role="status">Selecione · <KitList :categories="readiness.missingEquipment" /></p>
     <button v-if="kitOptions.length" type="button" class="primary" :disabled="locked" @click="leavePreparation('infrastructure',kitOptions[0].section,kitOptions[0])">{{kitOptions[0].action}}</button>
     <button v-else type="button" class="primary" :disabled="locked||!stepReady('kits')" @click="preparationStep='plan'">Continuar para o plano</button>
    </template>
    <template v-else-if="preparationStep==='plan'">
     <p v-if="planError" class="planner-error" role="alert">{{planError}}</p>
     <button v-if="blockedStep" type="button" class="primary" :disabled="locked" @click="preparationStep=blockedStep">{{blockedStep==='team'?'Completar equipe':transportFull||!returnReady?'Ajustar transporte':'Completar kits'}}</button>
     <template v-else-if="selectedContract.status==='available'">
      <p>O prazo de mobilização começa agora. A validação vem em seguida.</p>
      <button type="button" class="primary" :disabled="locked" @click="acceptOffer(selectedContract)">Aceitar contrato</button>
     </template>
     <button v-else type="submit" form="mission-preparation-form" class="primary" :disabled="locked">Validar formação e custos</button>
    </template>
    <template v-else>
     <p v-if="!preview">Valide o plano antes de agendar.</p>
     <button v-if="!preview" type="button" class="primary" :disabled="locked" @click="preparationStep='plan'">Revisar plano</button>
     <button v-else type="button" class="primary" :disabled="locked" @click="run('/contracts/'+selectedContract.id+'/start',{...preview.body,expectedVersion:preview.stateVersion})">Agendar início da missão</button>
    </template>
   </div>
  </section>
  <template v-else>
   <div v-if="agendaContract" class="contract-toolbar">
    <button type="button" class="secondary action-block" @click="emit('clear-agenda-contract')">{{selectedContract?'Voltar à preparação':'Ver lista de contratos'}}</button>
   </div>
   <template v-else>
   <div v-if="regionId" class="contract-region">
    <span>{{regionName||data.contracts.find((c:any)=>c.regionId===regionId)?.regionName||'País selecionado'}}</span>
    <button type="button" class="secondary action-block" @click="emit('clear-region')">Ver todos os países</button>
   </div>
   <h1 class="contract-list-title section-page-title">Contratos</h1>
   <label class="personnel-label contract-type">
    <span class="contract-type-label">Tipo de contrato</span>
    <GameLabelSelect v-model="filter" kind="mission" all="Todos os tipos" />
   </label>
   <details class="card-list-options contract-list-options">
    <summary>Busca e filtros{{activeFilters?' ('+activeFilters+')':''}}</summary>
   <div class="contract-toolbar">
    <input v-model="search" type="search" aria-label="Buscar contratos" placeholder="Buscar contratos">
   </div>
   <div class="contract-filters">
    <label class="personnel-label">Situação
     <select v-model="statusFilter">
      <option value="board">Disponíveis, aceitos e com rivais</option><option value="all">Todas as situações</option><option value="available">Disponíveis</option><option value="accepted">Aceitos</option><option value="active">Missões da companhia</option><option value="rival_active">Em execução por rival</option>
     </select>
    </label>
   </div>
   </details>
   </template>

  <section v-if="!visibleContracts.length" class="empty action-empty"><h3>Nenhum contrato encontrado</h3><template v-if="search||filter||regionId||statusFilter!=='board'"><p>Tente ampliar os filtros para consultar outras ofertas.</p><button class="secondary" :disabled="locked" @click="search='';filter='';statusFilter='board';emit('clear-region')">Limpar filtros →</button></template><template v-else><p>Novas ofertas chegam em {{dateAt(nextCommercialContractRefresh(game.currentTurn))}}. Enquanto isso, prepare os operadores e os kits.</p><button class="secondary" :disabled="locked" @click="emit('navigate','overview')">Preparar companhia →</button></template></section>
   <section v-for="group in contractGroups" :key="group.id" class="contract-list" :aria-labelledby="agendaContract?undefined:'contratos-'+group.id">
    <h2 v-if="!agendaContract" :id="'contratos-'+group.id" class="contract-group-title">{{group.title}} <span>{{group.contracts.length}}</span></h2>
    <article v-for="c in group.contracts" :key="c.id" :id="'operations-c-'+c.id" data-action-card tabindex="-1"
     class="contract-list-card visual-panel visual-focus" :class="{'contract-rival-active':c.status==='rival_active','contract-has-impediment':impediments(c).length>0}">
     <MissionThumbnail :region-id="c.regionId" :type="c.type" />
     <p v-if="contractOutlook.get(c.id)" class="contract-outlook">
      <span v-if="contractOutlook.get(c.id).risk" :class="'risk-'+contractOutlook.get(c.id).risk.band">{{riskBandLabels[contractOutlook.get(c.id).risk.band as keyof typeof riskBandLabels]}}</span>
      <span v-else>Risco sem estimativa</span>
      <span v-if="contractOutlook.get(c.id).fit" :class="'fit-'+contractOutlook.get(c.id).fit.level">{{fitLabels[contractOutlook.get(c.id).fit.level as keyof typeof fitLabels]}}</span>
     </p>
     <div class="contract-list-copy">
      <div class="contract-list-heading">
       <h2><button type="button" class="contract-card-open" @click="showDossier(c.id)">{{contractCardTitle(c)}}</button></h2>
       <CardNews :game-id="game.id" :news-key="'contracts.'+c.id+'.offer:new'" :label="c.title" />
      </div>
      <p><GameLabel kind="mission" :code="c.type" /><template v-if="c.countryName"> · {{c.countryName}}</template></p>
      <div class="contract-list-terms">
       <strong class="contract-list-pay">Até {{money(c.rewardCents)}}</strong>
       <span v-if="contractDeadline(c)" class="contract-list-deadline">{{contractDeadline(c)}}</span>
      </div>
      <p class="contract-list-requirements">
       <span v-if="contractOutlook.get(c.id)"><span class="sr-only">Duração </span>{{formatCampaignDuration(contractOutlook.get(c.id).turns)}}</span>
       <span>{{c.minimumOperators}} {{c.minimumOperators===1?'operador':'operadores'}}</span>
       <span v-for="category in c.requiredEquipment" :key="category"><GameLabel kind="kit" :code="category" /></span>
      </p>
      <p v-if="impediments(c).length" class="contract-impediment"><span aria-hidden="true">&#128274;</span> {{impediments(c)[0]}}<span v-if="impediments(c).length>1"> · +{{impediments(c).length-1}} {{impediments(c).length===2?'impedimento':'impedimentos'}}</span></p>
      <StateBadge v-if="c.status!=='available'||scheduled(c.id).length" :status="scheduled(c.id).length?'planned':c.status" :label="scheduled(c.id).length?'Ação agendada':statusNames[c.status]||c.status" />
      <NavigationBadge :status="navigationNews.status(game.id,'contracts.'+c.id+'.intelligence')" />
     </div>
     <span class="contract-card-chevron" aria-hidden="true">›</span>
    </article>
   </section>
  </template>
   <FocusDialog v-if="dossier" :key="dossier.id" title="Contratos" fullscreen :busy="busy" :error="error" @close="closeDossier">
    <MissionThumbnail class="contract-dossier-photo" :region-id="dossier.regionId" :type="dossier.type" />
    <article class="contract-dossier visual-panel">
     <div class="contract-dossier-heading">
      <div class="contract-dossier-status">
       <GameLabel kind="mission" :code="dossier.type" />
       <StateBadge :status="scheduled(dossier.id).length?'planned':dossier.status" :label="scheduled(dossier.id).length?'Ação agendada':statusNames[dossier.status]||dossier.status" />
      </div>
      <h2>{{dossier.title}}</h2>
      <p>{{dossier.countryName}}</p>
     </div>
     <dl class="contract-dossier-terms">
      <div><dt>Pagamento máximo</dt><dd>{{money(dossier.rewardCents)}}</dd></div>
      <div v-if="contractDeadline(dossier)">
       <dt>{{dossier.status==='accepted'?'Mobilizar até':'Aceitar até'}}</dt>
       <dd>{{dateAt(dossier.status==='accepted'?(dossier.mobilizationDueTurn??dossier.expiresTurn):dossier.expiresTurn)}}</dd>
      </div>
     </dl>
     <section>
      <h3>Requisitos</h3>
      <p>{{dossier.minimumOperators}} {{dossier.minimumOperators===1?'operador':'operadores'}}<template v-if="dossier.requiredEquipment.length"> · <KitList :categories="dossier.requiredEquipment" /></template></p>
      <p v-if="dossier.securityCoverage">Cobertura · {{formatCampaignDuration(dossier.securityCoverage.turns)}}</p>
      <p v-if="dossier.returnObjective">{{returnRequirement(dossier.returnObjective,dossier.type)}}</p>
     </section>
     <section v-if="impediments(dossier).length" class="contract-impediments">
      <h3>{{dossier.status==='rival_active'||dossier.diplomacy?.restricted?'Indisponível':'Sem condições de mobilizar'}}</h3>
      <ul><li v-for="reason in impediments(dossier)" :key="reason">{{reason}}</li></ul>
      <p v-if="dossier.status==='available'&&!dossier.diplomacy?.restricted">Você pode aceitar a oferta e preparar os recursos antes do prazo de mobilização.</p>
     </section>
     <section class="contract-dossier-briefing">
      <h3>Briefing e estimativas<CardNews v-if="operationalReport" :game-id="game.id" :news-key="'contracts.'+dossier.id+'.intelligence:operational'" label="Estimativas atualizadas" /></h3>
      <p v-if="dossier.objective">{{dossier.objective}}</p>
      <p v-if="dossier.briefing&&dossier.briefing!==dossier.objective">{{dossier.briefing}}</p>
      <p v-if="dossier.context">{{dossier.context}}</p>
      <p v-if="dossier.diplomacy">{{diplomaticSummary(dossier)}}</p>
      <p v-if="dossier.rival" class="contract-rival-company"><OrganizationEmblem :id="dossier.rival.id" /><strong>{{dossier.rival.name}}</strong></p>
      <p v-if="dossier.status==='available'&&dossier.previousRewardCents!=null" class="contract-reopened">Reaberto após falha de rival · antes {{money(dossier.previousRewardCents)}}</p>
      <ContractEstimates :contract="dossier" />
      <p v-if="contractOutlook.get(dossier.id)?.fit" class="contract-fit"><strong :class="'fit-'+contractOutlook.get(dossier.id).fit.level">{{fitLabels[contractOutlook.get(dossier.id).fit.level as keyof typeof fitLabels]}}</strong> · preparo estimado {{contractOutlook.get(dossier.id).fit.capacity}} para dificuldade {{contractOutlook.get(dossier.id).fit.difficulty.min}}–{{contractOutlook.get(dossier.id).fit.difficulty.max}}. Usa seus melhores operadores disponíveis hoje. Não conta kits, especialidades, entrosamento nem sorte.</p>
      <p><OrganizationEmblem :id="dossier.clientId" />{{dossier.source==='commercial'?'Oferta comercial':'Demanda emergente'}} · {{dossier.clientName}}</p>
      <p>Fonte da estimativa de risco · {{dossier.intelSource}}<br>Adiantamento · {{money(dossier.advanceCents)}}</p>
      <template v-if="operationalReport">
       <p v-if="operationalReport.stale">A oferta mudou após a coleta. Confira as condições atuais do contrato.</p>
       <template v-else>
        <p v-if="operationalReport.concern==='low'">A análise indica baixo risco de ferimentos. Se faltar espaço, priorize os kits exigidos.</p>
        <p v-else>A análise indica risco {{operationalReport.concern==='high'?'elevado':'moderado'}} de ferimentos. Considere levar um kit médico em boas condições e um operador médico.</p>
       </template>
       <template v-if="operationalPreparation">
        <p>Duração sem atrasos · {{formatCampaignDuration(operationalPreparation.baseTurns)}}<br>Mobilização por operador · {{money(operationalPreparation.mobilizationPerOperatorCents)}}</p>
        <p v-if="operationalPreparation.clientVehicleName">Transporte fornecido pelo cliente · {{operationalPreparation.clientVehicleName}}</p>
        <p v-else-if="data.logistics&&(operationalPreparation.footLoadCapacity!=null||operationalPreparation.compatibleVehicleFamilies.length)">
         <template v-if="operationalPreparation.footLoadCapacity!=null">A pé · carga até {{operationalPreparation.footLoadCapacity}}.<br></template>
         <template v-if="operationalPreparation.compatibleVehicleFamilies.length">Veículos compatíveis · {{operationalPreparation.compatibleVehicleFamilies.join(', ')}}.</template>
        </p>
        <p v-if="operationalPreparation.skills.length">Competências prioritárias · {{operationalPreparation.skills.map((skill:string)=>skillNames[skill]??skill).join(', ')}}</p>
        <p v-if="dossier.requiredEquipment.length">Carga mínima dos kits · {{operationalPreparation.minimumKitLoad}}</p>
       </template>
      </template>
      <IntelligencePanel v-else compact operational-only :game="game" target-type="contract" :target-id="dossier.id"
       @changed="emit('changed')" @processing="dossierIntelProcessing=$event;emit('processing',$event)" />
     </section>
     <div class="contract-dossier-actions" v-if="dossier.originEventId||dossier.status==='accepted'">
      <button v-if="dossier.originEventId" type="button" class="secondary" @click="emit('open-world',{regionId:dossier.regionId,eventId:dossier.originEventId})">Consultar notícia de origem</button>
      <button v-if="dossier.status==='accepted'&&!scheduled(dossier.id,'start').length&&!scheduled(dossier.id,'cancel').length" type="button" class="secondary" :disabled="locked||dossierIntelProcessing" @click="run('/contracts/'+dossier.id+'/cancel')">Cancelar aceite · sem custo</button>
     </div>
     <PendingOrderNotice :orders="scheduled(dossier.id)" label-kind="mission" :label-code="dossier.type" :disabled="locked||dossierIntelProcessing" @remove="run('/orders/'+$event+'/cancel')" />
     <p v-if="notice" class="personnel-notice" role="status">{{notice}}</p>
     <button v-if="pending&&!busy" type="button" class="primary" @click="run(pending.path,pending.body)">Repetir comando</button>
    </article>
    <template v-if="selectedContract?.id!==dossier.id&&contractAction(dossier)" #footer>
     <button type="button" class="primary contract-prepare" :disabled="locked||dossierIntelProcessing" @click="actOnContract(dossier)">{{contractAction(dossier)}}</button>
    </template>
   </FocusDialog>
 </template>
 <template v-else>
  <section v-if="!visibleMissions.length&&(viewingHistory||!(data.pendingOrders??[]).some((o:any)=>o.kind==='start'))" class="empty action-empty">
   <p v-if="viewingHistory">Nenhuma operação encerrada.</p>
   <template v-else><h3>Prepare sua próxima operação</h3><p>Escolha um contrato e prepare a equipe antes de iniciar a mobilização.</p><button class="primary" :disabled="locked" @click="emit('navigate','contracts')">Encontrar contrato →</button></template>
  </section>
  <div class="operation-cards">
   <OperationOverviewCard v-for="m in visibleMissions" :key="m.id" :id="'operations-m-'+m.id"
    :title="m.contractTitle||contractsById.get(m.contractId)?.title||'Missão registrada'"
    :mission-type="m.contractType??contractsById.get(m.contractId)?.type"
    :region-id="m.regionId??contractsById.get(m.contractId)?.regionId"
    :status="m.status" :status-label="statusNames[m.status]||m.status"
    :timing-label="m.endedTurn!=null?'Encerrada em':m.status==='returning'?'Retorno previsto':m.status==='awaiting_decision'?'Prazo da decisão':m.stageName||'Próxima etapa'"
    :timing-value="m.endedTurn!=null?dateAt(m.endedTurn):m.status==='awaiting_decision'?(missionDecisions.has(m.id)?dateAt(missionDecisions.get(m.id).expiresTurn):undefined):m.stageDueTurn!=null?dateAt(m.stageDueTurn):undefined"
    :completed-stages="m.completedStages" :total-stages="m.totalStages" :operator-count="m.crew.length"
    :kit-count="assignedMissionResources(m,data.logistics).kits?.length" :vehicle-count="assignedMissionResources(m,data.logistics).vehicles?.length"
    :archived="viewingHistory" :ended="m.endedTurn!=null" @open="details(m,m.endedTurn!=null?'reports':'overview')">
    <template v-if="viewingHistory" #news>
     <CardNews :game-id="game.id" :news-key="'operations.history:'+m.id" :label="m.contractTitle||'Missão'" />
    </template>
    <template #urgent>
     <OperationDecision :game="game" v-if="missionDecisions.has(m.id)" inline
      :id="'operations-d-'+missionDecisions.get(m.id).id" tabindex="-1"
      :decision="missionDecisions.get(m.id)" :brief="decisionBrief(missionDecisions.get(m.id),m,contractsById.get(m.contractId),people.operators)" :orders="scheduled(missionDecisions.get(m.id).id)" :disabled="locked"
      @choose="resolveDecision(missionDecisions.get(m.id).id,$event)" @remove-order="run('/orders/'+$event+'/cancel')" />
     <PendingOrderNotice :orders="scheduled(m.id)" label-kind="mission" :label-code="m.contractType" :disabled="locked" @remove="run('/orders/'+$event+'/cancel')" />
    </template>
    <template #dialog>
     <FocusDialog v-if="selectedMission?.id===m.id" title="Operação" fullscreen :busy="busy" :error="error" @close="closeMissionDetails">
      <div class="operation-dossier">
       <header class="operation-dossier-heading">
        <MissionThumbnail :region-id="m.regionId??contractsById.get(m.contractId)?.regionId" :type="m.contractType??contractsById.get(m.contractId)?.type" />
        <div><StateBadge :status="m.status" :label="statusNames[m.status]||m.status" /><h2>{{m.contractTitle||contractsById.get(m.contractId)?.title||'Missão registrada'}}</h2></div>
       </header>
       <nav class="operation-dossier-tabs" aria-label="Detalhes da operação">
        <button type="button" class="secondary" :aria-pressed="missionDetailTab==='overview'" @click="missionDetailTab='overview'">Resumo e formação</button>
        <button type="button" class="secondary" :aria-pressed="missionDetailTab==='reports'" @click="missionDetailTab='reports'">Relatórios</button>
       </nav>
       <button v-if="pending&&!busy" type="button" class="primary action-block" @click="run(pending.path,pending.body)">Repetir comando</button>
       <section v-if="missionDetailTab==='overview'" class="operation-dossier-overview">
        <CapacityBar label="Etapas concluídas" :value="m.completedStages" :maximum="m.totalStages" />
        <p class="operation-detail-meta">Início · {{dateAt(m.startedTurn,true)}}<span v-if="m.endedTurn!=null"> · Encerramento · {{dateAt(m.endedTurn,true)}}</span></p>
        <section v-if="m.endedTurn==null" class="operation-dossier-section">
         <h3>{{m.status==='returning'?'Retorno':m.status==='awaiting_decision'?'Aguardando decisão':'Etapa atual'}}</h3>
         <p v-if="m.status==='active'||m.status==='returning'"><strong>{{m.status==='active'?m.stageName+' · ':''}}{{dateAt(m.stageDueTurn)}}</strong></p>
         <p v-if="m.status==='active'&&m.stageDescription">{{m.stageDescription}}</p>
         <p v-if="m.status==='awaiting_decision'">Consulte a decisão pendente no card da operação.</p>
         <p v-if="m.securityCoverage">Cobertura do posto · {{m.securityCoverage.completed}} de {{m.securityCoverage.turns}} dias cumpridos.</p>
         <p v-if="m.returnPlan?.objective.escortCarrier">{{m.returnPlan.objective.name}} · {{m.returnPlan.objective.escortCarrier==='client'?'no comboio do cliente':m.returnPlan.capacity.load.reserved+' de carga na frota própria'}}.</p>
         <p v-else-if="m.returnPlan?.objective.kind==='survey'">{{returnRequirement(m.returnPlan.objective,m.contractType)}}</p>
         <p v-else-if="m.returnPlan">Retorno · {{m.returnPlan.objective.kind==='cargo'?m.returnPlan.capacity.load.reserved+' de carga reservada':m.returnPlan.capacity.seats.reserved+' lugares reservados'}} para o objetivo.</p>
        </section>
        <section class="operation-dossier-section">
         <h3>{{m.endedTurn==null?'Formação atual':'Formação no retorno'}} · {{m.crew.length}}</h3>
         <MissionSnapshot v-for="member in missionCrew(m)" :key="member.operatorId" :name="member.name" :caption="member.caption" :metrics="missionCrewMetrics(member.condition)" />
         <p v-if="!m.crew.length">Nenhum operador registrado.</p>
        </section>
        <section v-if="m.endedTurn==null" class="operation-dossier-section">
         <h3>Recursos vinculados</h3>
         <template v-if="assignedMissionResources(m,data.logistics).kits!==undefined">
          <MissionSnapshot v-for="kit in assignedMissionResources(m,data.logistics).kits" :key="kit.id" :name="kit.name" :kit-category="kit.category??''" :metrics="[{label:'Condição',value:kit.condition},{label:'Suprimentos',value:kit.supplies}]" />
          <p v-if="!assignedMissionResources(m,data.logistics).kits?.length">Nenhum kit vinculado.</p>
         </template>
         <template v-if="assignedMissionResources(m,data.logistics).vehicles!==undefined">
          <MissionSnapshot v-for="vehicle in assignedMissionResources(m,data.logistics).vehicles" :key="vehicle.id" :name="vehicle.name" caption="Veículo próprio" :metrics="[{label:'Condição',value:vehicle.condition}]" />
          <p v-if="!assignedMissionResources(m,data.logistics).vehicles?.length">Nenhum veículo próprio vinculado.</p>
         </template>
         <p v-if="!data.logistics">Informações de recursos indisponíveis.</p>
        </section>
        <section class="operation-dossier-section">
         <h3>Boletim da missão</h3>
         <MissionTurnBrief :mission="m" :game="game" :current-turn="data.currentTurn" />
        </section>
        <section v-if="['active','awaiting_decision'].includes(m.status)" class="operation-dossier-section">
         <button v-if="withdrawal?.id!==m.id" type="button" class="secondary action-block" :disabled="locked||!!scheduled(m.id).length" @click="withdrawal=m">Solicitar retirada</button>
         <div v-else class="operation-withdrawal">
          <strong>Confirmar retirada?</strong>
          <p>A equipe iniciará o retorno após a confirmação da ordem no próximo avanço. O resultado financeiro será calculado conforme as regras da missão.</p>
          <div class="action-row">
           <button type="button" class="secondary" :disabled="busy" @click="withdrawal=null">Voltar</button>
           <button type="button" class="primary" :disabled="locked||!!scheduled(m.id).length" @click="confirmWithdrawal(m)">Agendar retirada</button>
          </div>
         </div>
        </section>
        <PendingOrderNotice :orders="scheduled(m.id)" label-kind="mission" :label-code="m.contractType" :disabled="locked" @remove="run('/orders/'+$event+'/cancel')" />
       </section>
       <section v-else class="inline-action mission-reports">
 <p v-if="reportsLoading" role="status">Carregando relatórios…</p>
 <p v-else-if="!reports.length">Nenhum relatório disponível.</p>

 <section v-if="closingReport" class="mission-closing">
  <h3>{{closingReport.title}}</h3>
  <p class="report-meta">{{m.contractTitle}} · {{dateAt(closingReport.turn,true)}}</p>
  <p><strong>Por que deu esse resultado?</strong> {{closingReason}}</p>
  <p v-if="closingReport.coverage">Cobertura do posto · {{closingReport.coverage.completed}} de {{closingReport.coverage.required}} dias cumpridos.</p>
  <p v-if="closingReport.returnObjective">
   <template v-if="closingReport.returnObjective.kind==='cargo'">{{closingReport.returnObjective.name}} · {{closingReport.returnObjective.delivered?'entregue':'sem entrega'}}</template>
   <template v-else-if="closingReport.returnObjective.kind==='survey'">Levantamento {{closingReport.returnObjective.detail}} · {{closingReport.returnObjective.surveyedSites}} de {{closingReport.returnObjective.sites}} locais no relatório entregue</template>
   <template v-else>{{m.contractType==='extraction'?'Evacuados na volta':'Resgatados na volta'}} · {{closingReport.returnObjective.returned??(closingReport.returnObjective.delivered?closingReport.returnObjective.people:0)}} de {{closingReport.returnObjective.people}}</template>
  </p>
  <p v-if="executionReport?.reason">{{executionReport.heading}} · {{executionReport.reason}}</p>
  <p v-if="closingReport.totalPaidCents>0&&closingReport.rewardCents>0">
   {{closingReport.totalPaidCents>=closingReport.rewardCents?'Pagamento integral.':'Pagamento parcial de '+Math.round(closingReport.totalPaidCents/closingReport.rewardCents*100)+'%.'}}
  </p>
  <p v-else-if="closingReport.paymentCents<0">Adiantamento devolvido.</p>
  <dl class="closing-figures">
   <div v-if="closingCash"><dt>Impacto no caixa</dt><dd :class="closingCash.netCents<0?'debit':closingCash.netCents>0?'credit':''">{{closingCash.netCents>0?'+':''}}{{money(closingCash.netCents)}}</dd></div>
   <div v-else-if="closingReport.totalPaidCents!==undefined"><dt>Total recebido</dt><dd>{{money(closingReport.totalPaidCents)}}</dd></div>
   <div v-if="closingReport.reputationDelta!==undefined"><dt>Reputação</dt><dd>{{closingReport.reputationDelta>0?'+':''}}{{closingReport.reputationDelta}}</dd></div>
   <div v-if="returnCrew.length&&returnCrew.every(operator=>operator.availability)"><dt>Disponíveis no retorno</dt><dd>{{readyAtReturn}} de {{returnCrew.length}}</dd></div>
  </dl>
  <section v-if="closingReport.promotions?.length" class="mission-promotions" aria-label="Promoções">
   <h4>Promoções</h4>
   <ul>
    <li v-for="promotion in closingReport.promotions" :key="promotion.operatorId">
     <span>{{promotion.name}}</span>
     <OperatorRank :level="promotion.level" />
    </li>
   </ul>
  </section>
  <details v-if="closingReport.progression?.length" class="card-details">
   <summary>Experiência da equipe</summary>
   <div class="report-detail-body">
    <p v-for="operator in closingReport.progression" :key="operator.operatorId">{{operator.name}} · +{{operator.xpGained}} XP</p>
    <p v-if="closingReport.familiarityGain">Entrosamento: +{{closingReport.familiarityGain}} por dupla, até o limite de 100.</p>
   </div>
  </details>
  <details class="card-details">
   <summary>Acerto financeiro</summary>
   <div class="report-detail-body">
    <p v-if="closingCash">Mobilização {{money(closingCash.mobilizationCents)}}</p>
    <p v-if="closingReport.advanceCents!==undefined">Adiantamento {{money(closingReport.advanceCents)}}</p>
    <p>{{closingReport.paymentCents<0?'Devolução':'Acerto final'}} {{money(Math.abs(closingReport.paymentCents))}}</p>
   </div>
  </details>
  <details v-if="returnCrew.length" class="card-details">
   <summary>Formação no retorno</summary>
   <MissionSnapshot v-for="operator in returnCrew" :key="operator.operatorId"
    :name="operator.name" :caption="[operator.injurySeverity==='serious'?'Ferimento grave':undefined,operator.shakenTurns?'Abalado por '+formatCampaignDuration(operator.shakenTurns):undefined,operator.availability?availabilityLabels[operator.availability]:undefined].filter(Boolean).join(' · ')" :metrics="missionCrewMetrics(operator)" />
  </details>
  <details v-if="closingReport.evacuationChoice" class="card-details">
   <summary>Decisão de evacuação</summary>
   <p>{{closingReport.evacuationChoice.label==='Aguardar mais um turno'?'Aguardar o transporte':closingReport.evacuationChoice.label}} · {{dateAt(closingReport.evacuationChoice.turn,true)}}<span v-if="closingReport.evacuationChoice.automatic"> · decisão automática</span></p>
  </details>
 </section>
 <section v-else-if="!reportsLoading&&m.endedTurn==null" class="mission-closing">
  <h3>{{m.contractTitle||'Operação em andamento'}}</h3>
  <p v-if="missionDecisions.has(m.id)">Decisão pendente · até {{dateAt(missionDecisions.get(m.id).expiresTurn)}}</p>
  <p v-else>{{m.status==='returning'?'Retorno previsto':'Próxima etapa · '+m.stageName}} · {{dateAt(m.stageDueTurn)}}</p>
  <p v-if="progressReports.length">{{progressReports[0].heading}} · {{progressReports[0].reason||formatCampaignReport(progressReports[0].description)}}</p>
 </section>

 <details v-if="progressReports.length" class="card-details">
 <summary>Ver etapas · {{progressReports.length}}</summary>
 <details v-for="report in progressReports" :key="report.id" class="card-details report-timeline-entry">
  <summary>
   <span class="report-summary">
    <span class="report-turn">{{dateAt(report.turn,true)}}</span>
    <strong>{{report.heading}}</strong>
    <StateBadge v-if="report.result" v-bind="report.result" />
   </span>
  </summary>
  <div class="report-detail-body">
   <p v-if="report.stageDescription">{{report.stageDescription}}</p>
   <p v-if="report.reason"><strong>Relato de campo</strong> {{report.reason}}</p>
   <p v-if="!report.reason">{{formatCampaignReport(report.description)}}</p>
   <p v-if="report.injury"><strong>{{report.injury.severity==='serious'?'Ferimento grave':'Ferimento leve'}}</strong> · {{report.injury.name}} · −{{report.injury.damage}} de saúde<span v-if="report.injury.medicalReduction"> · {{report.injury.medicName}} reduziu {{report.injury.medicalReduction}} de dano</span></p>
   <p v-if="report.shock?.length"><strong>Abalo após o ferimento grave</strong> · {{report.shock.map((operator:any)=>operator.name).join(', ')}} · {{formatCampaignDuration(report.shock[0].turns)}}</p>
   <MissionReportFactors v-if="report.assessment" :assessment="report.assessment" />
   <div v-if="report.conditions?.length">
    <h4>Equipe após a etapa</h4>
    <MissionSnapshot v-for="operator in report.conditions" :key="operator.operatorId" :name="operator.name" :caption="operator.fatigueGained>0?'+'+operator.fatigueGained+' de fadiga na etapa':undefined" :metrics="missionCrewMetrics(operator)" />
   </div>
   <p v-if="report.transport">{{report.transport.name}} · −{{report.transport.fatigueReduction}} de fadiga · condição {{report.transport.condition}}%</p>
   <div v-if="report.equipment?.length">
    <h4>Kits após a etapa</h4>
    <MissionSnapshot v-for="kit in report.equipment" :key="kit.id" :name="kit.name" :kit-category="kit.category ?? reportedKitCategory(kit.name) ?? ''" :caption="missionKitContribution(kit)" :metrics="missionKitMetrics(kit)" />
   </div>
   <p v-if="report.intelligence">Inteligência nível {{report.intelligence.level}}<span v-if="report.intelligence.stale"> · desatualizada</span><span v-if="report.intelligence.conflicting"> · fontes conflitantes</span></p>
  </div>
 </details>
 </details>
 <details v-if="departure" class="card-details report-departure">
  <summary>Inteligência inicial <span class="report-meta">{{dateAt(departure.collectedTurn,true)}}</span></summary>
  <div class="report-detail-body">
   <p v-for="topic in departure.contract.topics" :key="topic.topic">{{topic.topic==='risk'?'Risco':'Dificuldade'}} · {{topic.estimate?topic.estimate.min+'–'+topic.estimate.max:'desconhecido'}} · confiança {{topic.confidence}}% · válida até {{dateAt(topic.validUntilTurn)}}</p>
  </div>
 </details>
       </section>
      </div>
     </FocusDialog>
    </template>
   </OperationOverviewCard>
  </div>
 </template>
</div>
</template>

<style scoped>
.mission-promotions ul{list-style:none;padding:0;margin:.35rem 0}
.mission-promotions li{display:flex;align-items:center;flex-wrap:wrap;gap:.25rem .55rem;padding:.2rem 0}
.mission-promotions li>span:first-child{overflow-wrap:anywhere}

.contract-toolbar,.contract-region,.planner-heading{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2)}
.contract-toolbar,.contract-region,.contract-filters{margin-bottom:var(--space-3)}
.contract-toolbar input{flex:1;min-width:0;min-height:46px;padding:8px 12px;border:1px solid var(--command-line);border-radius:0;background:var(--command-surface);color:inherit}
.contract-toolbar button,.contract-region button,.planner-back{min-height:46px;padding:8px 12px;font-size:var(--text-caption)}
.contract-region,.planner-heading,.planner-deadline{font-size:var(--text-caption)}
.contract-filters{grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2)}
.contract-filters .personnel-label{margin-bottom:0}
.contract-list-title{margin:0 0 var(--space-2)}
.contract-type{margin:0 0 var(--space-2)}
.contract-type-label{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%)}
.contract-list-options{margin-bottom:var(--space-2)}
.contract-list{display:grid;gap:var(--space-2)}
.contract-list-card{
 position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;align-content:start;
 min-width:0;padding:0;border:1px solid var(--command-line);background:var(--command-surface)
}
.contract-list-card:is(:hover,:focus-within){border-color:var(--command-warning);background:var(--command-raised)}
.contract-list-card.contract-has-impediment{border-color:var(--status-danger-border)}
.contract-has-impediment>.mission-thumbnail{filter:saturate(.45);opacity:.8}
.contract-list-copy p.contract-impediment,.contract-impediments{color:var(--command-danger)}
.contract-impediment{padding-block-start:4px}
.contract-impediments ul{margin:0;padding-inline-start:20px}
.contract-list-card>.mission-thumbnail{grid-area:1/1/2/-1;aspect-ratio:16/7;border-width:0 0 1px}
.contract-list-card>.contract-list-copy{padding:var(--space-2)}
.contract-list-card>.contract-card-chevron{padding-inline-end:var(--space-2)}
@media(min-width:760px){.contract-list{grid-template-columns:repeat(auto-fill,minmax(320px,1fr))}.contract-group-title{grid-column:1/-1}}
.contract-list-copy{display:grid;gap:3px;min-width:0;overflow-wrap:anywhere}
.contract-list-copy p{margin:0;color:var(--color-text-muted);font-size:var(--text-caption);line-height:1.22}
.contract-list-copy>.state-badge{justify-self:start;max-width:100%;white-space:normal;overflow-wrap:anywhere}
.contract-list+.contract-list{margin-top:var(--space-4)}
.contract-group-title{margin:0;font-size:var(--text-subtitle);line-height:1.3}
.contract-group-title>span{color:var(--color-text-muted);font-weight:400}
.contract-outlook{grid-area:1/1/2/-1;align-self:end;position:relative;display:flex;flex-wrap:wrap;gap:3px 6px;margin:0;padding:var(--space-2);font-size:var(--text-caption);line-height:1.3}
.contract-outlook>span{padding:2px 6px;background:var(--command-bg);border:1px solid var(--command-line);color:var(--color-text)}
.contract-outlook>:is(.risk-low,.fit-ready){border-color:var(--command-accent);color:var(--command-accent)}
.contract-outlook>:is(.risk-moderate,.fit-close){border-color:var(--command-warning);color:var(--command-warning)}
.contract-outlook>:is(.risk-high,.fit-below){border-color:var(--command-danger);color:var(--command-danger)}
.contract-fit .fit-ready{color:var(--command-accent)}
.contract-fit .fit-close{color:var(--command-warning)}
.contract-fit .fit-below{color:var(--command-danger)}
.contract-list-requirements{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px var(--space-2)}
.contract-list-requirements>span{max-width:100%}
.contract-list-heading{display:flex;align-items:start;gap:4px}
.contract-list-heading h2{min-width:0;overflow-wrap:anywhere;margin:0;font-size:var(--text-subtitle);line-height:1.05}
.contract-card-open{max-width:100%;white-space:normal;overflow-wrap:anywhere;padding:0;min-height:0;min-width:0;border:0;background:none;color:inherit;font:inherit;text-align:start}
.contract-card-open::after{content:"";position:absolute;inset:0}
.contract-list-heading :deep(.card-news){position:relative;z-index:1}
.contract-list-terms{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--space-1) var(--space-2);min-width:0}
.contract-list-pay{color:var(--command-accent);font:700 var(--text-section)/1.2 var(--ui-numeric-font);font-variant-numeric:tabular-nums}
.contract-list-deadline{font-size:var(--text-caption);color:var(--command-warning)}
.contract-list-card .contract-list-requirements>span+span{border-inline-start:1px solid var(--command-line);padding-inline-start:var(--space-2)}
.contract-card-chevron{color:var(--color-text-muted);font-size:1.55rem;line-height:1}
.contract-dossier-photo{height:clamp(112px,23dvh,240px)}
.contract-dossier{display:grid;gap:var(--space-3);padding:var(--space-4);background:var(--command-surface)}
.contract-dossier :is(h2,h3,p,dl,dd){margin:0;overflow-wrap:anywhere}
.contract-dossier-heading h2{margin:var(--space-2) 0 var(--space-1);font-size:var(--text-title);line-height:1.05}
.contract-dossier-status{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.contract-dossier-status :deep(.state-badge){white-space:normal}
.contract-dossier>section:not(.intel-panel),.contract-dossier-terms{display:grid;gap:var(--space-2);padding-block-start:var(--space-3);border-top:1px solid var(--command-line)}
.contract-dossier-terms{grid-template-columns:repeat(2,minmax(0,1fr))}
.contract-dossier-terms>div{min-width:0;background:var(--command-raised);padding:var(--space-2)}
.contract-dossier-terms dt{font-size:var(--text-caption);color:var(--color-text-muted)}
.contract-dossier-terms dd{font:700 var(--text-value)/1.2 var(--ui-numeric-font);color:var(--command-accent)}
.contract-dossier>.intel-panel{padding-block-start:var(--space-3);border-top:1px solid var(--command-line)}
.contract-dossier-actions{display:grid;gap:var(--space-2)}
.contract-prepare.primary{width:100%;min-height:var(--control-touch-size);white-space:normal}
.operations-history-title{margin:0 0 var(--space-3)}
.operations-capacity{display:grid;gap:var(--space-2);padding:var(--space-3);margin-bottom:var(--space-3)}
.operations-pending{color:var(--command-warning);font-size:var(--text-caption)}
.operation-cards{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3)}
@media(min-width:760px){.operation-cards{grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));align-items:start}}
.operation-dossier{min-width:0;display:grid;gap:var(--space-3);padding:var(--space-3)}
.operation-dossier-heading{display:grid;gap:var(--space-2);min-width:0;overflow-wrap:anywhere}
.operation-dossier-heading>.mission-thumbnail{aspect-ratio:16/7;max-height:240px}
.operation-dossier-heading h2{margin:var(--space-1) 0 0;font-size:var(--text-title);line-height:var(--line-heading)}
.operation-dossier-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);margin:0;padding:0}
.operation-dossier-tabs button{min-height:var(--control-touch-size);white-space:normal}
.operation-dossier-tabs button[aria-pressed=true]{background:var(--command-accent);border-color:var(--command-accent);color:var(--color-background)}
.operation-dossier-overview,.operation-dossier-section{display:grid;gap:var(--space-2);min-width:0;overflow-wrap:anywhere}
.operation-dossier-overview p,.operation-dossier-section h3{margin:0}
.operation-dossier-section{padding-top:var(--space-3);border-top:1px solid var(--command-line)}
.operation-dossier-section h3{font-size:var(--text-section)}
.operation-detail-meta{font-size:var(--text-caption);color:var(--color-text-muted)}
.operation-withdrawal{display:grid;gap:var(--space-2);border-inline-start:2px solid var(--command-warning);padding:var(--space-3);background:var(--command-raised)}
.operation-dossier .mission-reports{margin:0;padding:0;min-width:0}
.planner-heading{margin-bottom:var(--space-2);color:#b6c9d1}
.mission-planner>h2{margin:0 0 var(--space-1)}
.mission-planner .preparation-nav{margin:var(--space-3) 0}
.mission-planner .preparation-nav button{overflow-wrap:anywhere;min-height:var(--control-touch-size);padding-block:4px;gap:2px}
.planner-briefing{margin-top:var(--space-3)}
.planner-action{display:grid;gap:var(--space-1);margin-top:var(--space-3);padding:var(--space-2);border:1px solid var(--command-line);border-radius:0;background:var(--command-surface)}
.planner-action p{font-size:var(--text-caption);line-height:1.4;color:var(--command-warning)}
.planner-action .planner-error{color:var(--command-danger)}
.other-kit-options{list-style:none;padding:0;margin:var(--space-2) 0}
.other-kit-options li{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);padding:var(--space-2) 0;border-bottom:1px solid var(--command-line)}
.other-kit-options small{display:block;font-size:var(--text-caption)}
@media(max-width:640px){
 .contract-region,.other-kit-options li{flex-direction:column;align-items:stretch}
}
@media(max-width:999px) and (min-height:500px){
 .planner-action{position:sticky;bottom:6px;z-index:3}
}
@media(max-width:420px){
 .contract-filters{grid-template-columns:1fr}
 .contract-card-chevron{font-size:var(--text-section)}
}
@media(max-width:360px){
 .mission-planner .preparation-nav{grid-template-columns:repeat(2,minmax(0,1fr))}
 .formation-operator{grid-template-columns:20px 36px minmax(0,1fr) auto;gap:var(--space-1)}
 .formation-operator :deep(.operator-portrait){width:36px;height:43px}
}
.mission-closing { display:grid; gap:.55rem; margin-bottom:1.25rem; }
.mission-closing > :is(h3,p) { margin:0; }
.mission-closing > button { justify-self:start; }
.mission-crew summary span { margin-inline-start:.35rem; }
.closing-figures { display:flex; flex-wrap:wrap; gap:.55rem 1.3rem; margin:0; padding:.65rem 0; }
.closing-figures dt { color:#b6c9d1; font-size:var(--text-caption); }
.closing-figures dd { margin:0; font-weight:700; }
.report-timeline-entry { margin:0; }
.report-timeline-entry + .report-timeline-entry { border-top:1px solid var(--command-line,#304047);border-start-start-radius:0;border-start-end-radius:0; }
.report-summary { display:inline-flex; flex-wrap:wrap; align-items:baseline; gap:.3rem .55rem; }
.report-summary :deep(.state-badge) { padding:2px 6px; }
.report-turn { color:var(--command-info); font-size:var(--text-caption); font-variant-numeric:tabular-nums; }
.report-meta { font-size:.875em; opacity:.85; }
.report-detail-body :is(h4,p) { margin:.4rem 0; }
.report-departure { margin-top:.8rem; }
/* Mobile-friendly formation selection: single compact list, no nested cards. */
.formation-specialties{display:grid;gap:var(--space-1);margin:var(--space-2) 0;padding:0;list-style:none;font-size:var(--text-caption);line-height:1.4}
.mission-planner .formation-gaps{margin:var(--space-2) 0;font-size:var(--text-caption);line-height:1.4;color:var(--command-warning)}
.formation-notice{color:var(--command-warning)}
.mission-planner .formation-list{min-width:0;margin:0;padding:0;border:0}
.formation-list legend{padding:0;margin-bottom:var(--space-1);font-size:var(--text-caption);color:var(--command-info)}
.formation-operator{display:grid;grid-template-columns:20px 40px minmax(0,1fr) auto;gap:var(--space-2);align-items:center;border-bottom:1px solid var(--command-line);padding:var(--space-2) var(--space-1);min-height:var(--control-touch-size);cursor:pointer}
.formation-operator.selected{background:color-mix(in srgb,var(--command-accent) 10%,transparent);box-shadow:inset 2px 0 var(--command-accent)}
.formation-operator:focus-within{outline:var(--focus-ring-width) solid var(--focus-ring-color);outline-offset:-2px}
.formation-operator.unavailable:not(.selected){cursor:default;opacity:.8}
.formation-operator :deep(.operator-portrait){width:40px;height:48px}
.formation-operator-info{min-width:0;display:grid;gap:2px;overflow-wrap:anywhere}
.formation-operator-info small{font-size:var(--text-caption);color:var(--command-info)}
.formation-fit{min-width:46px;text-align:right;font-variant-numeric:tabular-nums}
.formation-fit :deep(.visual-meter-label strong){white-space:nowrap}
.formation-leadership{margin-top:var(--space-3)}
</style>
