<script setup lang="ts">
import {isImportantMissionEvent} from '../../../packages/domain/index'
import type {AgendaItem} from '../utils/agendaItem'
import {campaignDateTime} from '../../../packages/rules/campaign-time'
import {commandOperations,commandRosterNames,commandOperationPreview,type CommandOperation} from '../utils/commandOperations'
import {commandMapSummary} from '../utils/commandMapSummary'
import {countrySituation} from '../utils/countrySituation'
import type {Headline} from '../../../packages/domain/headlines'
import {commandMobilization} from '../utils/commandMobilization'
import {endedSince} from '../utils/missionDebrief'
const logisticsSummary=ref<any>(null)
const mobilizationRows=computed(()=>commandMobilization(personnelSummary.value,logisticsSummary.value,operationsSummary.value.missions??[],command.value?.pendingOrders??[]))
const browserStorage=useRuntimeConfig().public.storageMode==='browser'
const games=ref<any[]>([]),game=ref<any>(null),events=ref<any[]>([]),world=ref<any[]>([]),ledger=ref<any[]>([])
const tab=ref('overview'),busy=ref(false),error=ref(''),name=ref('Vanguard Security'),seed=ref(''),batch=ref(1),stop=ref(true),result=ref<any>(null),showCreate=ref(false)
const advanceDuration=computed(()=>{
 const last=result.value
 if(!last)return null
 const start=last.currentTurn-last.processedTurns
 return {
  processed:formatCampaignInterval(game.value,start,last.currentTurn),
  requested:formatCampaignInterval(game.value,start,start+last.requestedTurns),
 }
})
useHead(()=>({title:game.value?game.value.name+' · OPERATORS — PMC Command':'OPERATORS — PMC Command'}))
const financeSection=ref('summary'),financeOpen=ref(false)
function closeFinance(){
 if(window.history.state?.operatorsFinance)window.history.back()
 else financeOpen.value=false
}
const sectionRoutes=useState<Record<string,string>>('campaign-sections',()=>({}))
const activeScope=useState('campaign-active-scope',()=> 'overview')
const visited=ref<string[]>([])
const missionContext=useState<any>('mission-preparation',()=>null)
// While a team is being assembled on a small screen, the planner takes the place of the campaign bars.
const preparingMission=computed(()=>tab.value==='contracts'&&!!game.value&&missionContext.value?.gameId===game.value.id&&!agendaContractId.value&&!agendaOpen.value&&!pendingAdvance.value&&result.value?.status!=='failed')
const kitNavigation=ref<{category:string;catalogId?:string}|null>(null)
const personnelDestination=ref<{section:string}|null>(null)
const area=computed(()=>['contracts','operations'].includes(tab.value)?'missions':['operators','infrastructure','finance'].includes(tab.value)?'company':tab.value==='world'?'overview':tab.value)
const areaItems=[['overview','◈','Comando'],['missions','▤','Missões'],['company','♙','Companhia']]
const mobileDestinations=[
 {label:'Comando',icon:'antenna',tab:'overview',section:'',scopes:['overview','operations','world']},
 {label:'Operadores',icon:'company',tab:'operators',section:'',scopes:['operators']},
 {label:'Contratos',icon:'clipboard',tab:'contracts',section:'',scopes:['contracts']},
 {label:'Sede',icon:'headquarters',tab:'infrastructure',section:'headquarters',scopes:['infrastructure']},
]
const areaTabs=computed(()=>area.value==='missions'?[['contracts','Contratos'],['operations','Operações']]:area.value==='company'?[['operators','Operadores'],['infrastructure','Instalações'],['finance','Finanças']]:[])
const showAreaTabs=computed(()=>areaTabs.value.length>1&&!(tab.value==='operations'&&sectionRoutes.value.operations==='history'))
const lastArea=ref<Record<string,string>>({})
function navigate(destination:string,section='',kit?:{category:string;catalogId?:string}){
 agendaContractId.value=''
 agendaFocus?.()
 const next=destination==='missions'?(lastArea.value.missions||'contracts'):destination==='company'?(lastArea.value.company||'operators'):destination
 if(next==='operations'&&!section&&sectionRoutes.value.operations==='history')section='missions'
 if(next==='infrastructure'){
  section=section||'headquarters'
  kitNavigation.value=kit??null
 }
 if(next==='operators'){
  section=['roster','recruitment'].includes(section)?section:section?'roster':(personnelSummary.value.employed===0?'recruitment':'roster')
  personnelDestination.value={section}
 }
 if(next==='finance'){
  if(section)financeSection.value=section
  financeOpen.value=true
  return
 }
 if(section)sectionRoutes.value={...sectionRoutes.value,[next]:section}
 tab.value=next
}
watch(tab,()=>{
 activeScope.value=tab.value
 lastArea.value[area.value]=tab.value
 if(!visited.value.includes(tab.value))visited.value.push(tab.value)
},{flush:'sync',immediate:true})

const startingApp=ref(true)
const authState=ref('loading'),setupReady=ref(false)
const canCreate=computed(()=>authState.value==='signedIn'&&setupReady.value&&registrationCountries.value.some(c=>c.id===registrationCountryId.value)&&difficultyOptions.value.some(d=>d.id===difficulty.value))
const navigationNews=useNavigationNews()
function newsForArea(key:string){
 if(!game.value)return ''
 const tabs=key==='missions'?['contracts','operations']:key==='company'?['operators','infrastructure','finance']:['overview','world']
 return tabs.some(value=>navigationNews.status(game.value.id,value)==='new')?'new':''
}
function mobileDestinationStatus(scopes:string[]){
 if(scopes.some(scope=>navigationNews.status(game.value.id,scope)==='new'))return 'new'
 return companyAlerts.value.some((alert:any)=>scopes.includes(alert.tab)&&alert.tab!=='overview')?'attention':''
}

const deletingCompany=ref<any>(null),deleteName=ref('')
const registrationCountryId=ref('valdoria'),registrationCountries=ref<any[]>([])
const difficulty=ref('normal'),difficultyOptions=ref<any[]>([])
const selectedDifficulty=computed(()=>difficultyOptions.value.find(p=>p.id===difficulty.value))
const currency=(value:number,precise=false)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD',minimumFractionDigits:precise?2:0,maximumFractionDigits:precise?2:0}).format(value/100)
function formatGameDate(value:string){return campaignDateTime(new Date(value),true)}
const dateAt=(turn:number)=>formatCampaignTurn(game.value,turn)
const command=ref<any>(null),loadingCampaign=ref(true),scrollContainer=ref<HTMLElement|null>(null),cancelRequest=ref<any>(null)
const contractRegion=ref('')
const contractCountryName=computed(()=>world.value.find(c=>c.id===contractRegion.value||c.regions?.some((region:any)=>region.id===contractRegion.value))?.name)
const worldContext=useState<Record<string,string>>('world-region',()=>({}))
const worldFocus=useState<Record<string,string>>('world-event',()=>({}))
const commandDossierOpen=ref(false),commandMapCountryId=ref(''),commandMapExpanded=ref(false)
const commandCountry=computed(()=>world.value.find(country=>country.id===commandMapCountryId.value))
function selectCommandCountry(id:string){
 commandMapCountryId.value=id
 contractRegion.value=id
 if(id){worldContext.value={...worldContext.value,[game.value.id]:id};commandMapExpanded.value=false}
}
watch(()=>game.value?.id,()=>{debriefQueue.value=[];commandMapCountryId.value='';commandMapExpanded.value=false})
watch(tab,destination=>{if(destination!=='overview')commandMapExpanded.value=false})
function openCountryContracts(regionId:string){
 commandDossierOpen.value=false
 agendaContractId.value=''
 contractRegion.value=regionId
 navigate('contracts')
}
watch([tab,()=>game.value?.id],()=>{if(tab.value!=='overview'||!game.value)commandDossierOpen.value=false})
function openWorld(target:{regionId:string;eventId:string}){worldContext.value={...worldContext.value,[game.value.id]:target.regionId};worldFocus.value={...worldFocus.value,[game.value.id]:target.eventId};tab.value='world'}
const pendingAdvance=ref<any>(null)
const pendingCreation=ref<any>(null)
const personnelSummary=ref<any>({}),personnelWorking=ref(false),operationsSummary=ref<any>({missions:[],decisions:[]})
const operationTarget=ref<{id:string;report?:boolean}|null>(null)
const agendaOpen=ref(false),agendaContractId=ref('')
let agendaFocus:(()=>void)|undefined
const activeOperations=computed(()=>(operationsSummary.value.missions??[]).filter((mission:any)=>['active','awaiting_decision','returning'].includes(mission.status)))
const recentOperations=computed(()=>(operationsSummary.value.missions??[]).filter((mission:any)=>isRecentMissionEnd(mission.endedTurn,game.value?.currentTurn)))
const operationsToShow=computed(()=>[...activeOperations.value,...recentOperations.value])
const commandCards=computed(()=>commandOperations(operationsSummary.value,commandRosterNames(personnelSummary.value),command.value?.pendingOrders??[],game.value.currentTurn,!!command.value?.planningError))
const commandPreview=computed(()=>commandOperationPreview(commandCards.value.current))
const commandScheduledPreview=computed(()=>commandCards.value.current.filter(item=>item.tone==='preparation'&&item.scheduled).slice(0,2))
const mapSummary=computed(()=>commandMapSummary(world.value,operationsSummary.value.contracts??[],commandCards.value,game.value?.currentTurn??0))
const mapSituations=computed(()=>Object.fromEntries(world.value.map(country=>[country.id,countrySituation(country)])))
const commandHeadlines=computed<Headline[]>(()=>command.value?.latestAdvance?.headlines??[])
const mapCounts=computed(()=>Object.fromEntries(Object.entries(mapSummary.value.byCountry).map(([id,scope])=>[id,scope.counts])))
const commandCountryScope=computed(()=>commandMapCountryId.value?mapSummary.value.byCountry[commandMapCountryId.value]??mapSummary.value.global:mapSummary.value.global)
const operationEndLabels:Record<string,string>={completed:'Concluído',failed:'Fracassado',withdrawn:'Retirada concluída'}
const operationDecisions=computed(()=>[...operationsSummary.value.decisions].sort((a:any,b:any)=>a.expiresTurn-b.expiresTurn))
const companyAlerts=computed(()=>(command.value?.alerts??[]).filter((alert:any)=>alert.id!=='decisions'))
const financeAlerts=computed(()=>companyAlerts.value.filter((alert:any)=>alert.tab==='finance'))
const personnelAlerts=computed(()=>companyAlerts.value.filter((alert:any)=>alert.tab==='operators'))
const depotAlerts=computed(()=>companyAlerts.value.filter((alert:any)=>alert.tab==='infrastructure'&&alert.id!=='hq-debt'))
const commandDeadlines=computed<AgendaItem[]>(()=> (command.value?.agenda??[]).filter((item:AgendaItem)=>item.requiresAction))
const availableContracts=computed(()=>(operationsSummary.value.contracts??[]).filter((contract:any)=>contract.status==='available').length)
const interruptedDecision=computed(()=>result.value?.reason==='critical_decision'
 ? operationDecisions.value.find((decision:any)=>decision.createdTurn===result.value.currentTurn)
 : undefined)
function openOperationCard(section:string,id:string,report=false){
 operationTarget.value={id,report}
 navigate('operations',section)
}
const debriefQueue=ref<string[]>([])
const debriefMission=computed(()=>(operationsSummary.value.missions??[]).find((mission:any)=>mission.id===debriefQueue.value[0]))
function openDebriefReport(id:string){
 debriefQueue.value=debriefQueue.value.filter(mission=>mission!==id)
 openOperationCard('history','operations-m-'+id,true)
}
function openInterruptedDecision(){
 if(interruptedDecision.value)openOperationCard('missions','operations-d-'+interruptedDecision.value.id)
}
function openCommandContract(id:string){
 navigate('contracts')
 agendaContractId.value=id
 focusAgendaCard('operations-c-'+id)
}
function openCommandOperation(operation:CommandOperation){
 if(operation.decision)return openOperationCard('missions','operations-d-'+operation.decision.id)
 if(operation.tone==='preparation'){
  return openCommandContract(operation.id)
 }
 return openOperationCard(operation.tone==='recent'?'history':'missions','operations-m-'+operation.id,operation.tone==='recent')
}
function focusAgendaCard(id:string){
 let observer:MutationObserver|undefined
 let frame=0
 const timeout=window.setTimeout(stop,3000)
 function stop(){
  observer?.disconnect()
  window.cancelAnimationFrame(frame)
  window.clearTimeout(timeout)
  agendaFocus=undefined
 }
 function check(){
  const card=document.getElementById(id)
  if(!card?.getClientRects().length)return
  if(!card.hasAttribute('tabindex'))card.tabIndex=-1
  card.focus({preventScroll:true})
  if(card.closest('dialog[open]'))card.scrollIntoView({block:'nearest',behavior:'instant'})
  else scrollCampaignElement(card,'center')
  stop()
 }
 agendaFocus=stop
 observer=new MutationObserver(()=>{window.cancelAnimationFrame(frame);frame=window.requestAnimationFrame(check)})
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style']})
 frame=window.requestAnimationFrame(check)
}
function openHeadline(headline:Headline){
 if(headline.kind==='treatment_finished'){
  navigate('operators','roster')
  if(headline.operatorId)focusAgendaCard('personnel-o-'+headline.operatorId)
  return
 }
 if(headline.kind==='rival_claimed'){contractRegion.value='';agendaContractId.value='';return navigate('contracts')}
 const country=world.value.find(item=>item.id===headline.regionId||item.regions?.some((region:any)=>region.id===headline.regionId))
 if(country)selectCommandCountry(country.id)
}
function openAgendaItem(item:AgendaItem){
 const target=item.targetId
 if(item.tab==='operations'){
  if(item.id.startsWith('decision-'))return openOperationCard('missions','operations-d-'+item.id)
  if(item.id.startsWith('mission-'))return openOperationCard('missions','operations-m-'+(target??item.id.slice('mission-'.length)))
 }
 if(item.tab==='contracts'&&(target||item.id.startsWith('mobilization-'))){
  navigate('contracts')
  agendaContractId.value=target??item.id.slice('mobilization-'.length)
  return focusAgendaCard('operations-c-'+agendaContractId.value)
 }
 if(item.tab==='operators'){
  navigate('operators','roster')
  const operator=target??(item.id.startsWith('activity-')?item.id.slice('activity-'.length):'')
  if(operator)focusAgendaCard('personnel-o-'+operator)
  return
 }
 if(item.tab==='infrastructure'){
  const module=item.id.startsWith('module-')
  navigate('infrastructure',module?'headquarters':'inventory',{category:''})
  return focusAgendaCard(module?'logistics-m-'+(target??item.id.slice('module-'.length)):'logistics-k-'+(target??item.id))
 }
 if(item.tab==='world'&&target){
  navigate('overview')
  selectCommandCountry(target)
  commandDossierOpen.value=true
  return focusAgendaCard('intelligence-region-'+target)
 }
 if(item.tab==='finance')return navigate('finance','summary')
 navigate(item.tab)
}

const entryName=(type:string)=>(({training_removal_refund:'Reembolso de treinamento',intelligence_analysis:'Análise de inteligência',equipment_purchase:'Compra de kits',vehicle_purchase:'Compra de veículo',equipment_sale:'Venda de kit',vehicle_sale:'Venda de veículo',logistics_kit_refund:'Reembolso de kit Logístico',vehicle_maintenance:'Manutenção de veículo',equipment_maintenance:'Reparo de kit',equipment_resupply:'Reposição de suprimentos',equipment_refurbish:'Reparo e reposição de kit',headquarters_upgrade:'Melhoria da sede',headquarters_maintenance:'Manutenção da sede',operator_training:'Treinamento',operator_treatment:'Tratamento',initial_capital:'Capital inicial',signing_bonus:'Bônus de assinatura',salary_payment:'Pagamento salarial',mission_mobilization:'Mobilização',mission_advance:'Adiantamento de missão',mission_completion:'Acerto de missão',advance_refund:'Devolução de adiantamento'} as Record<string,string>)[type]||'Movimentação financeira')
async function api(path:string,options:any={}){return await $fetch<any>('/api/v1'+path,options)}
async function load(){
 setupReady.value=false;loadingCampaign.value=true;authState.value='loading';
 try{
  const session=await api('/session');
  if(!session.authenticated){authState.value='signedOut';games.value=[];error.value='';return}
  authState.value='signedIn';
  const [list,profiles,countries]=await Promise.all([api('/games'),api('/difficulties'),api('/registration-countries')]);
  if(!profiles.length||!countries.length)throw new Error('Configuração incompleta');
  games.value=list;difficultyOptions.value=profiles;registrationCountries.value=countries;setupReady.value=true;
 }catch(e:any){
  if(e.status===401||e.statusCode===401){authState.value='signedOut';games.value=[];error.value='';return}
  authState.value='error';throw e;
 }finally{loadingCampaign.value=false}
}
async function select(id:string){const entering=!game.value;busy.value=true;error.value='';try{const nextLogistics=await api('/games/'+id+'/logistics');await api('/games/'+id+'/intelligence');const selected=await api('/games/'+id);const [nextEvents,nextWorld,nextLedger,nextPersonnel,nextOperations,nextCommand]=await Promise.all([api(`/games/${id}/timeline`),api(`/games/${id}/world/countries`),api(`/games/${id}/finances/ledger`),api(`/games/${id}/finances/summary`),api(`/games/${id}/operations`),api(`/games/${id}/command-center`)]);logisticsSummary.value=nextLogistics;game.value=selected;events.value=nextEvents;world.value=nextWorld;ledger.value=nextLedger;personnelSummary.value=nextPersonnel;operationsSummary.value=nextOperations;command.value=nextCommand;navigationNews.sync(id,nextCommand.navigationNews??{},nextCommand.latestAdvance?.startTurn??selected.currentTurn);localStorage.setItem('operators-game',id);result.value=command.value?.latestAdvance??null;pendingAdvance.value=result.value?.status==='processing'?result.value.command:null;if(entering&&scrollContainer.value)scrollContainer.value.scrollTop=0;return true}catch(e:any){error.value=e.data?.message||'Não foi possível abrir a partida.';return false}finally{busy.value=false}}
function requestDelete(company:any){deletingCompany.value=company;deleteName.value='';error.value=''}
async function removeCompany(){
 if(busy.value||!deletingCompany.value||deleteName.value!==deletingCompany.value.name)return;
 busy.value=true;error.value='';
 try{await api('/games/'+deletingCompany.value.id,{method:'DELETE',body:{confirmationName:deleteName.value,expectedVersion:deletingCompany.value.stateVersion}});deletingCompany.value=null;await load()}
 catch(e:any){if(e.status===404){deletingCompany.value=null;await load()}else error.value=e.data?.message||'Não foi possível excluir. Atualize a lista para verificar e tente novamente.'}
 finally{busy.value=false}
}
async function create(){
 if(busy.value||personnelWorking.value||(!canCreate.value&&!pendingCreation.value))return;
 busy.value=true;error.value='';
 try{
  if(!canCreate.value){await load();if(!canCreate.value)return}
  const command=pendingCreation.value||{requestId:crypto.randomUUID(),name:name.value,seed:seed.value.trim()||crypto.randomUUID(),difficulty:difficulty.value,registrationCountryId:registrationCountryId.value};
  pendingCreation.value=command;
  const created=await api('/games',{method:'POST',body:command});
  await load();
  if(!await select(created.id))return;
  pendingCreation.value=null;showCreate.value=false;
 }catch(e:any){
  if(e.status>=400&&e.status<500)pendingCreation.value=null;
  error.value=e.data?.message||'Falha de conexão. Tente novamente para recuperar a mesma criação.';
 }finally{busy.value=false}
}
async function advance(){if(!game.value||busy.value||personnelWorking.value)return;busy.value=true;error.value='';try{const previousMissions=new Set((operationsSummary.value.missions??[]).map((mission:any)=>mission.id));const command=pendingAdvance.value||{requestId:crypto.randomUUID(),expectedVersion:game.value.stateVersion,turns:Number(batch.value),stopOnImportant:stop.value};pendingAdvance.value=command;const startTurn=game.value.currentTurn;const r=await api(`/games/${game.value.id}/advance`,{method:'POST',body:command});const id=game.value.id;result.value=r;if(!await select(id))return;result.value=r;pendingAdvance.value=null;debriefQueue.value=endedSince(operationsSummary.value.missions??[],startTurn);const started=(operationsSummary.value.missions??[]).filter((mission:any)=>!previousMissions.has(mission.id));if(started.length===1)openOperationCard('missions','operations-m-'+started[0].id);else if(started.length>1)navigate('operations','missions')}catch(e:any){error.value=e.data?.message||'Falha de conexão. Tente novamente para consultar a mesma requisição.';if(e.status>=400&&e.status<500){pendingAdvance.value=null;await select(game.value.id);error.value=e.data?.message||'Revise as ordens antes de avançar.'}}finally{busy.value=false}}
async function cancelOrder(orderId:string){
 if(busy.value||personnelWorking.value)return;busy.value=true;error.value='';
 const request=cancelRequest.value||{orderId,body:{requestId:crypto.randomUUID(),expectedVersion:game.value.stateVersion}};cancelRequest.value=request;
 try{await api(`/games/${game.value.id}/orders/${request.orderId}/cancel`,{method:'POST',body:request.body});cancelRequest.value=null;await select(game.value.id)}catch(e:any){if(e.status>=400&&e.status<500){cancelRequest.value=null;await select(game.value.id)}error.value=e.data?.message||'Falha ao remover a ordem. Repita para recuperar a mesma solicitação.'}finally{busy.value=false}
}
async function resume(){if(!game.value||busy.value||personnelWorking.value||result.value?.status!=='failed')return;busy.value=true;error.value='';try{const startTurn=game.value.currentTurn;const r=await api(`/games/${game.value.id}/advances/${result.value.requestId}/resume`,{method:'POST',body:{expectedVersion:game.value.stateVersion}});result.value=r;if(!await select(game.value.id))return;result.value=r;debriefQueue.value=endedSince(operationsSummary.value.missions??[],startTurn)}catch(e:any){error.value=e.data?.message||'Não foi possível retomar.'}finally{busy.value=false}}
async function home(){if(busy.value||personnelWorking.value)return;busy.value=true;error.value='';try{await load();game.value=null;financeOpen.value=false;agendaFocus?.();agendaOpen.value=false;personnelDestination.value=null;agendaContractId.value='';operationTarget.value=null;missionContext.value=null;visited.value=[];sectionRoutes.value={};tab.value='overview';showCreate.value=false;contractRegion.value='';if(typeof window!=='undefined'){await nextTick();window.scrollTo({top:0,left:0,behavior:'instant'})}}catch{error.value='Não foi possível carregar as companhias. Tente novamente.'}finally{busy.value=false}}
onMounted(async()=>{const restoreRoute=useCampaignRoutes({game,tab,sections:sectionRoutes,financeSection,financeOpen,scrollContainer,select,home,isLocked:()=>busy.value||personnelWorking.value});try{await load();await restoreRoute()}catch{error.value='Não foi possível conectar. Atualize a página para tentar novamente.'}finally{loadingCampaign.value=false;startingApp.value=false}})
</script>
<template>
<AppStartup v-if="startingApp" />
<div v-if="!game" class="campaign-home">
 <header class="home-header"><a class="home-logo" href="/" @click.prevent="home">
  <img src="/favicon.svg?v=shield" width="40" height="40" alt="">
  <div>OPERATORS<span>PMC COMMAND</span></div>
 </a><span class="home-private"><i class="live-dot"></i> {{authState==='signedIn'?'CAMPANHAS PESSOAIS':'PMC COMMAND'}}</span></header>
 <main class="home-content"><InstallApp /><section class="home-intro"><div><div class="eyebrow">SEU CENTRO DE OPERAÇÕES</div><h1>{{authState==='signedOut'?'Seu comando começa aqui.':'Escolha sua companhia.'}}</h1><p>{{authState==='signedOut'?'Recrute operadores, monte formações e comande missões em Asterra. Entre para criar sua companhia e salvar seu progresso.':'Retome uma campanha em andamento ou estabeleça um novo comando em Asterra.'}}</p></div><button v-if="setupReady&&games.length" class="primary" :disabled="busy||!!pendingCreation" @click="showCreate=!showCreate">{{showCreate?'Fechar criação':'Criar companhia'}}</button></section>
 <p v-if="browserStorage" class="panel">Suas campanhas ficam salvas somente neste navegador e aparelho, sem precisar de conta. Limpar os dados do site ou usar navegação anônima pode apagar seu progresso. Não há sincronização entre aparelhos.</p>
 <div v-if="error" class="error" role="alert">{{error}} <button v-if="!pendingCreation" class="secondary action-block" :disabled="busy" @click="home">Tentar novamente</button></div>
 <section v-if="authState==='signedOut'" class="panel sign-in-panel"><h2>Entre para jogar</h2><p>Use sua conta ChatGPT. Cada jogador acessa somente suas próprias companhias.</p><a class="primary sign-in-link action-block" href="/signin-with-chatgpt?return_to=%2F" target="_top">Entrar com ChatGPT →</a></section>
 <section v-if="loadingCampaign" class="panel" role="status">Carregando companhias…</section>
 <section v-else-if="setupReady&&(showCreate||!games.length||pendingCreation)" class="panel create home-create"><div><span class="eyebrow">NOVO COMANDO</span><h2>Estabeleça sua companhia.</h2><p>Escolha o nome que representará seu comando. Cada companhia tem sua própria campanha e progresso.</p></div><form @submit.prevent="create"><label>Nome da companhia<input v-model="name" :disabled="busy||!!pendingCreation" required minlength="2" maxlength="60" placeholder="Nome da sua companhia"></label><label>País de registro<select v-model="registrationCountryId" :disabled="busy||!!pendingCreation" required><option v-for="c in registrationCountries" :key="c.id" :value="c.id">{{c.name}}</option></select><small>Escolha permanente. As relações com outros países podem afetar suas ofertas.</small></label><label>Semente da campanha (opcional)<input v-model="seed" :disabled="busy||!!pendingCreation" maxlength="100" placeholder="Automática a cada nova companhia"><small>Deixe em branco para variar operadores e missões. A mesma semente reproduz as condições iniciais da campanha.</small></label><fieldset class="difficulty-fieldset" :disabled="busy||!!pendingCreation"><legend>Dificuldade da campanha</legend><div class="difficulty-options"><label v-for="profile in difficultyOptions" :key="profile.id" :class="['difficulty-choice',{selected:difficulty===profile.id}]"><input v-model="difficulty" type="radio" name="difficulty" :value="profile.id"><span><strong>{{profile.label}}</strong><small>{{profile.description}}</small></span></label></div><p class="difficulty-permanent">A dificuldade não poderá ser alterada nesta campanha.</p><details v-if="selectedDifficulty" class="difficulty-details"><summary>Ver modificadores · {{selectedDifficulty.label}}</summary><dl><div><dt>Eventos negativos</dt><dd>×{{selectedDifficulty.negativeEvents}}</dd></div><div><dt>Oportunidades favoráveis</dt><dd>×{{selectedDifficulty.positiveEvents}}</dd></div><div><dt>Complicações em missão</dt><dd>×{{selectedDifficulty.missionComplications}}</dd></div><div><dt>Frequência dos rivais</dt><dd>×{{selectedDifficulty.rivalInterest}}</dd></div><div><dt>Remuneração de novos contratos</dt><dd>×{{selectedDifficulty.contractReward}}</dd></div></dl><p>Aplicados sobre as regras-base, respeitando o contexto. Preços, salários, atributos e prazos são iguais nos três níveis.</p></details></fieldset><button class="primary" :disabled="busy||!canCreate">{{busy?'Criando companhia…':pendingCreation?'Repetir criação':'Criar companhia →'}}</button></form></section>
 <section v-if="setupReady&&!loadingCampaign&&games.length" class="company-list-section"><div class="home-section-heading"><h2>Campanhas em andamento</h2><span>{{games.length}} {{games.length===1?'companhia':'companhias'}}</span></div><div class="company-grid"><article v-for="g in games" :key="g.id" class="company-card"><div class="company-card-top"><span class="eyebrow">COMPANHIA INDEPENDENTE</span><span class="tag">{{g.status==='financial_crisis'?'Atenção financeira':'Em andamento'}}</span></div><h3>{{g.name}}</h3><p>País de registro: {{g.registrationCountryName||'País não informado'}}</p><p class="company-difficulty">{{g.difficultyLabel||'Normal'}} · permanente</p><p class="company-progress">{{formatGameDate(g.date)}}</p><div class="company-metrics"><div><span>CAIXA</span><strong>{{currency(g.cashCents)}}</strong></div><div><span>REPUTAÇÃO</span><strong>{{g.reputation}}<small> / 100</small></strong></div></div><div class="company-card-actions action-row"><button class="secondary" :disabled="busy||!!pendingCreation" @click="tab='overview';select(g.id)">{{busy?'Abrindo companhia…':'Entrar na companhia →'}}</button><button class="company-delete" :aria-label="'Excluir companhia '+g.name" :disabled="busy||!!pendingCreation" @click="requestDelete(g)">Excluir companhia</button></div></article></div></section>
 <FocusDialog v-if="deletingCompany" class="delete-company-dialog" title="Excluir companhia?" :busy="busy" :error="error" @close="deletingCompany=null">
  <form id="delete-company-form" @submit.prevent="removeCompany">
   <p>Você excluirá <strong>{{deletingCompany.name}}</strong> e todo o progresso, operadores, missões e histórico desta campanha. Esta ação é imediata e não pode ser desfeita.</p>
   <label>Digite o nome da companhia para confirmar<input v-model="deleteName" :disabled="busy" autocomplete="off"></label>
  </form>
  <template #footer>
   <div class="heading-actions action-row">
    <button type="button" class="secondary" :disabled="busy" @click="deletingCompany=null">Cancelar</button>
    <button type="submit" form="delete-company-form" class="danger" :disabled="busy||deleteName!==deletingCompany.name">{{busy?'Excluindo…':'Excluir definitivamente'}}</button>
   </div>
  </template>
 </FocusDialog>
 </main>
</div>
<div v-else class="shell planned-shell pmc-mobile" :class="{'has-campaign-area-nav':showAreaTabs,'preparing-mission':preparingMission}">
 <header class="account-bar">
  <div class="account-identity">
   <CompanyDetails>
    <summary :title="game.name" :aria-label="'Detalhes de '+game.name">
     <span class="desktop-company-name">{{game.name}}</span>
     <span class="mobile-company">
      <span class="mobile-company-crest" aria-hidden="true">
       <img src="/icons/icon-192.png?v=shield" alt="" width="28" height="28">
      </span>
      <strong>{{game.name}}</strong>
      <span class="mobile-company-chevron" aria-hidden="true">⌄</span>
     </span>
     <span class="company-details-chevron" aria-hidden="true">⌄</span>
    </summary>
    <div class="company-details-content">
     <h2>{{game.name}}</h2>
     <dl>
      <div><dt>Registro</dt><dd>{{game.registrationCountryName||'País não informado'}}</dd></div>
      <div><dt>Dificuldade</dt><dd>{{game.difficultyLabel||'Normal'}} · permanente</dd></div>
      <div><dt>Situação</dt><dd>{{game.status==='financial_crisis'?'Atenção financeira':'Companhia ativa'}}</dd></div>
      <div><dt>Mundo</dt><dd>Asterra</dd></div>
      <div><dt>Data da campanha</dt><dd>{{formatGameDate(game.date)}}</dd></div>
     </dl>
     <button class="secondary" :disabled="busy||personnelWorking" @click="home">← Trocar companhia</button>
    </div>
   </CompanyDetails>
   <small>{{dateAt(game.currentTurn)}}</small>
  </div>
  <button class="account-balance balance-link" aria-haspopup="dialog" :disabled="busy||personnelWorking" :aria-label="'Abrir finanças. '+(financeAlerts.length?'Há avisos financeiros. ':'')+dateAt(game.currentTurn)+'. Saldo de '+currency(game.cashCents,true)" @click="navigate('finance','summary')">
   <span class="mobile-turn-number" aria-hidden="true">{{dateAt(game.currentTurn)}}</span>
   <strong>{{currency(game.cashCents,true)}} <NavigationBadge v-if="financeAlerts.length" status="attention" /></strong>
  </button>
  <button v-if="missionContext?.gameId===game.id&&tab!=='contracts'" type="button" class="secondary preparation-return-link" :disabled="busy||personnelWorking" @click="navigate('contracts')">
   <strong>← Voltar à preparação</strong>
   <span><GameLabel kind="mission" :code="missionContext.type" :label="missionContext.title" /></span>
  </button>
 </header>
 <aside class="command-navigation"><button class="company-return" :disabled="busy||personnelWorking" @click="home" aria-label="Voltar às companhias">← Companhias</button><div class="workspace-label">CENTRO DE COMANDO</div><nav aria-label="Navegação principal"><button v-for="item in areaItems" :key="item[0]" :class="{active:area===item[0]}" :aria-current="area===item[0]?'page':undefined" :disabled="busy||personnelWorking" @click="navigate(item[0])"><span aria-hidden="true"><GameIcon :name="item[0]==='overview'?'command':item[0]" /></span>{{item[2]}}<NavigationBadge :status="newsForArea(item[0])" /></button></nav></aside>
 <nav class="mobile-bottom-nav" aria-label="Navegação principal">
  <button v-for="item in mobileDestinations" :key="item.tab" type="button"
   :aria-current="item.scopes.includes(tab)?'page':undefined"
   :disabled="busy||personnelWorking" @click="navigate(item.tab,item.section)">
   <GameIcon :name="item.icon" />
   <span>{{item.label}}</span>
   <NavigationBadge :status="mobileDestinationStatus(item.scopes)" />
  </button>
 </nav>
 <nav v-if="showAreaTabs" class="title-nav campaign-area-nav" aria-label="Áreas da seção"><div v-for="item in areaTabs" :key="item[0]" class="title-nav-item" :role="tab===item[0]?'heading':undefined" :aria-level="tab===item[0]?1:undefined"><button type="button" :class="{active:tab===item[0]}" :aria-current="tab===item[0]?'page':undefined" :disabled="busy||personnelWorking" @click="navigate(item[0])">{{item[1]}}<NavigationBadge v-if="game" :status="navigationNews.status(game.id,item[0])" /></button></div></nav>
 <main ref="scrollContainer" class="campaign-scroll" :class="{'campaign-scroll--command-map-expanded':tab==='overview'&&commandMapExpanded,'personnel-scroll-snap':tab==='operators'&&!agendaOpen,'world-scroll-snap':tab==='world'&&!agendaOpen}" tabindex="0" aria-label="Área da campanha">
 <section v-if="tab==='overview'&&world.length" class="command-workspace" :class="{'command-workspace--map-expanded':commandMapExpanded}">
  <h1 class="sr-only">Comando</h1>
  <CommandHeadlines v-if="commandHeadlines.length&&!commandMapExpanded" :headlines="commandHeadlines" :date-at="dateAt" :disabled="busy||personnelWorking" @open="openHeadline" />
  <div class="command-map command-map--workspace">
   <OperationsMap v-model:expanded="commandMapExpanded" :key="game.id" :countries="world" :counts="mapCounts" :situations="mapSituations" :selected-country-id="commandCountry?.id" :disabled="busy||personnelWorking" @select="selectCommandCountry" />
  </div>
  <template v-if="!commandMapExpanded">
   <CommandCountryContext v-if="commandCountry" :name="commandCountry.name" :counts="commandCountryScope.counts" :situation="mapSituations[commandCountry.id]" :disabled="busy||personnelWorking" @close="selectCommandCountry('')" @contracts="openCountryContracts(commandCountry.id)" @dossier="commandDossierOpen=true" />
   <section class="command-activity" aria-label="Resumo de operações">
    <div class="command-overview-stats">
     <button type="button" class="command-stat visual-panel visual-focus" :disabled="busy||personnelWorking" @click="navigate('operations','missions')"><strong>{{activeOperations.length}}</strong><span>Em curso</span></button>
     <button type="button" class="command-stat visual-panel visual-focus" :disabled="busy||personnelWorking" @click="contractRegion='';agendaContractId='';navigate('contracts')"><strong>{{mapSummary.global.counts.preparations}}</strong><span>Em preparação</span></button>
     <button type="button" class="command-stat visual-panel visual-focus" :disabled="busy||personnelWorking" @click="contractRegion='';agendaContractId='';navigate('contracts')"><strong>{{mapSummary.global.counts.available}}</strong><span>Contratos disponíveis</span></button>
    </div>
    <div v-if="commandPreview.length||commandScheduledPreview.length" class="command-preview-list">
     <div class="command-preview-heading"><h2>Operações</h2><button v-if="activeOperations.length>commandPreview.length" type="button" class="command-text-action" :disabled="busy||personnelWorking" @click="navigate('operations','missions')">Ver todas</button></div>
     <CommandOperationCard v-for="operation in commandPreview" :key="operation.id" :operation="operation" :current-turn="game.currentTurn" :disabled="busy||personnelWorking" @open="openCommandOperation(operation)" />
     <CommandOperationCard v-for="operation in commandScheduledPreview" :key="operation.id" :operation="operation" :current-turn="game.currentTurn" :disabled="busy||personnelWorking" @open="openCommandOperation(operation)" />
    </div>
   </section>
   <section v-if="commandDeadlines.length||command?.pendingOrders?.length" class="command-pending-section">
    <div class="command-preview-heading"><h2>Pendências</h2><button type="button" class="command-text-action" :disabled="busy||personnelWorking" @click="agendaOpen=true">Agenda</button></div>
    <div class="command-pending-list visual-panel">
     <button v-for="item in commandDeadlines.slice(0,3)" :key="item.id" type="button" class="command-pending-row" :disabled="busy||personnelWorking" @click="openAgendaItem(item)">
      <span><GameLabel v-bind="item.labelIcon" :label="item.title" /></span><strong>Até {{dateAt(item.dueTurn)}}</strong>
     </button>
     <button v-if="command?.pendingOrders?.length||commandDeadlines.length>3" type="button" class="command-pending-row" :disabled="busy||personnelWorking" @click="agendaOpen=true">
      <span>{{command?.pendingOrders?.length?command.pendingOrders.length+' '+(command.pendingOrders.length===1?'ação agendada':'ações agendadas'):'Mais pendências'}}</span><span class="command-pending-link">Revisar</span>
     </button>
    </div>
   </section>
   <FirstMissionGuide :command="command" :employed="personnelSummary.employed||0" concise :disabled="busy||personnelWorking" @navigate="navigate" @open-contract="openCommandContract" @review-orders="agendaOpen=true" />
   <CommandMobilization :rows="mobilizationRows" :disabled="busy||personnelWorking" @navigate="navigate" />
   <details class="command-secondary"><summary>Resumo da companhia</summary><div class="command-overview">
  <section v-if="companyAlerts.length" class="panel command-attention">
   <details v-if="companyAlerts.length" :open="companyAlerts.some((alert:any)=>alert.severity==='critical')" class="command-details">
    <summary>{{companyAlerts.length}} {{companyAlerts.length===1?'alerta da companhia':'alertas da companhia'}}</summary>
    <article v-for="a in companyAlerts" :key="a.id" class="command-alert" :class="a.severity">
     <div><h3>{{a.title}}</h3><p>{{a.description}}</p></div>
     <button class="secondary action-block" :disabled="busy||personnelWorking" @click="a.id==='planning'?agendaOpen=true:navigate(a.tab)">Revisar</button>
    </article>
   </details>
  </section>
  <details v-if="result||command?.latestAdvance" class="panel command-details">
   <summary>Último avanço · {{advanceDuration?.processed??'0 dias'}}<template v-if="result?.status==='failed'"> · interrompido por falha</template></summary>
   <p v-if="advanceDuration">Até {{dateAt(result.currentTurn)}} · {{advanceDuration.processed}} de {{advanceDuration.requested}}.</p>
   <template v-if="command?.latestAdvance">
    <p>Receitas {{currency(command.latestAdvance.receiptsCents,true)}} · despesas {{currency(command.latestAdvance.expensesCents,true)}}</p>
    <ul><li v-for="e in command.latestAdvance.events" :key="e.type+e.title">{{e.title}} <strong>× {{e.count}}</strong></li></ul>
   </template>
  </details>
  <details class="panel command-details">
   <summary>Registro de comando</summary>
   <p v-if="!events.length">Nenhum evento registrado.</p>
   <div v-for="event in events.slice(0,8)" :key="event.turn+'-'+event.sequence" class="event">
   <span class="event-marker" :class="{important:isImportantMissionEvent(event)}"></span>
    <div><div class="event-title">{{event.title==='Turno concluído'&&event.type==='turn_completed'?'Período concluído':event.title}}<small>{{dateAt(event.turn)}}</small></div><p>{{formatCampaignEvent(game,event)}}</p></div>
   </div>
  </details>
  <details class="panel command-details">
   <summary>Situação da companhia</summary>
   <div class="brief-line"><span>Reputação</span><strong>{{game.reputation}} / 100</strong></div>
   <div class="brief-line"><span>Operadores com vínculo</span><strong>{{personnelSummary.employed||0}} / {{personnelSummary.capacity||12}}</strong></div>
   <div class="brief-line"><span>Tempo de campanha</span><strong>{{formatCampaignInterval(game,0,game.currentTurn)}}</strong></div>
   <div class="brief-line"><span>Custo mensal</span><strong>{{currency(command?.finance?.monthlyTotalCents||0)}}</strong></div>
   <nav class="command-shortcuts action-row" aria-label="Atalhos da companhia">
    <button class="secondary" :disabled="busy||personnelWorking" @click="navigate('operators','recruitment')">Recrutar operadores</button>
    <button class="secondary" :disabled="busy||personnelWorking" @click="navigate('operators','roster')">Ver efetivo</button>
    <button class="secondary" :disabled="busy||personnelWorking" @click="navigate('infrastructure','catalog')">Comprar kits</button>
   </nav>
  </details>


   </div></details>
  </template>
  <FocusDialog v-if="commandDossierOpen" title="Dossiê do país" :busy="personnelWorking" @close="commandDossierOpen=false">
   <WorldPanel :game="game" in-command @open-contracts="openCountryContracts" @changed="select(game.id)" @processing="personnelWorking=$event" />
  </FocusDialog>
 </section>
 <div v-show="tab!=='overview'" class="content" :class="{'content--personnel':tab==='operators'}">
  <h1 v-if="!areaTabs.length" class="sr-only">{{tab==='world'?'Mundo':areaItems.find(item=>item[0]===area)?.[2]}}</h1>
 <template v-if="game">
 <WorldPanel v-if="tab==='world'" :game="game" @open-contracts="openCountryContracts" @changed="select(game.id)" @processing="personnelWorking=$event" />
 <CampaignAlerts v-if="tab==='infrastructure'" :alerts="depotAlerts" />
 <CampaignAlerts v-if="tab==='operators'" :alerts="personnelAlerts" />
 <LogisticsPanel v-if="visited.includes('infrastructure')" v-show="tab==='infrastructure'" :game="game" :section="sectionRoutes.infrastructure" :kit-navigation="kitNavigation" @update:section="kitNavigation=null;sectionRoutes.infrastructure=$event" @changed="select(game.id)" @processing="personnelWorking=$event" />
 <PersonnelPanel v-if="visited.includes('operators')" v-show="tab==='operators'" :game="game" :destination="personnelDestination" @open-mission="openOperationCard($event.endedTurn==null?'missions':'history','operations-m-'+$event.missionId,$event.endedTurn!=null)" @changed="select(game.id)" @processing="personnelWorking=$event" />
 <OperationsPanel v-for="panelMode in ['contracts','operations'].filter(t=>visited.includes(t))" :key="panelMode" v-show="tab===panelMode" :game="game" :mode="panelMode" :active="tab===panelMode" :region-id="contractRegion" :region-name="contractCountryName" :ledger="ledger" :agenda-contract-id="agendaContractId" @clear-agenda-contract="agendaContractId=''" :card-target="panelMode==='operations'?operationTarget:null" @card-opened="operationTarget===$event&&(operationTarget=null)" @navigate="navigate" @follow-operation="openOperationCard('missions','operations-m-'+$event)" @clear-region="contractRegion=''" @open-world="openWorld($event)" @changed="select(game.id)" @processing="personnelWorking=$event" />


 </template>
 </div>
 </main>
 <CompanyFinanceSummary v-if="financeOpen" v-model:section="financeSection" :game="game" :command="command"
  :ledger="ledger" :operations="operationsSummary" :alerts="financeAlerts" :entry-name="entryName" @close="closeFinance" />
 <MissionDebrief v-if="debriefMission" :key="debriefMission.id" :game-id="game.id" :mission="debriefMission" :ledger="ledger"
  :operators="personnelSummary.operators??[]" :remaining="debriefQueue.length-1" @next="debriefQueue=debriefQueue.slice(1)" @report="openDebriefReport" />
 <TurnDock v-model:agenda-open="agendaOpen" :game="game" :command="command" :operations="operationsSummary" :busy="busy" :locked="personnelWorking" :turns="batch" :stop="stop" :pending="!!pendingAdvance" :result="result" :has-interrupted-decision="!!interruptedDecision" :error="error" @open-decision="openInterruptedDecision" @update:turns="batch=$event" @update:stop="stop=$event" @advance="advance" @resume="resume" @cancel="cancelOrder" @open-item="openAgendaItem" />
</div>
</template>

<style scoped>
:deep(.card-list-options){margin-block-end:var(--space-3)}
:deep(.card-list-options>summary){
 min-height:44px;
 padding-block:10px;
 cursor:pointer;
 color:#cbd8df;
}
:deep(.card-list-options>summary small){margin-inline-start:var(--space-2);color:var(--command-info)}
.planned-shell.has-campaign-area-nav{
 grid-template-rows:auto auto minmax(0,1fr) auto auto;
 grid-template-areas:"account" "area-tabs" "campaign" "turn" "navigation";
}
.planned-shell>.campaign-area-nav{
 grid-area:area-tabs;
 width:100%;
 max-width:1080px;
 min-width:0;
 margin:0 auto;
 padding-inline:20px;
}
@media(max-width:999px){
 .planned-shell.has-campaign-area-nav{
  grid-template-rows:auto minmax(0,1fr) auto auto;
  grid-template-areas:"account" "campaign" "turn" "navigation";
 }
 .planned-shell>.campaign-area-nav{display:none}
}
@media(min-width:1000px){
 .planned-shell.has-campaign-area-nav{
  grid-template-rows:auto auto minmax(0,1fr) auto;
  grid-template-areas:"navigation account" "navigation area-tabs" "navigation campaign" "navigation turn";
 }
 .planned-shell>.campaign-area-nav{padding-inline:38px}
}
@media(max-width:759px){
 .personnel-scroll-snap,
 .world-scroll-snap{
  container-type:size;
  scroll-snap-type:y proximity;
 }
 :global(.personnel-scroll-snap:has(.card-list-options[open])),
 :global(.personnel-scroll-snap:has(.is-history-open)),
 :global(.world-scroll-snap:has(.country-details[open])){
  scroll-snap-type:none;
 }
 .personnel-scroll-snap>.content{
  scroll-snap-align:start;
 }
 .personnel-scroll-snap :deep(.personnel-directory .operator-card[data-action-card]),
 .world-scroll-snap :deep(.world-region-snap){
  scroll-snap-align:start;
  scroll-margin-block-start:var(--space-1);
 }
}
.command-overview{display:grid;gap:var(--space-3)}
.command-workspace{--command-content-inset:16px;width:100%;max-width:1080px;min-height:0;margin:0 auto}
.command-map--workspace{display:block;width:100%;margin:0;padding:0}
.campaign-scroll--command-map-expanded{overflow:hidden!important}
.command-workspace--map-expanded,.command-workspace--map-expanded>.command-map--workspace{height:100%}
@media(max-width:999px){.command-workspace{--command-content-inset:var(--mobile-gutter)}}
.command-activity{display:grid;gap:var(--space-3);padding:var(--space-3) var(--command-content-inset)}
.command-overview-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-1)}
.command-stat{display:grid;gap:var(--space-1);justify-items:start;align-content:start;min-height:var(--control-touch-size);padding:var(--space-2);font:inherit;text-align:left;color:var(--color-text);white-space:normal;overflow-wrap:anywhere}
.command-stat strong{font:700 var(--text-value)/1 var(--ui-numeric-font);color:var(--command-accent)}
.command-stat span{font-size:var(--text-caption);line-height:var(--line-heading)}
.command-stat:hover:not(:disabled){border-color:var(--command-accent)}
.command-preview-list{display:grid;gap:var(--space-2)}
.command-preview-heading{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);min-width:0}
.command-preview-heading>*{min-width:0}
.command-preview-heading h2{font-size:var(--text-section);margin:0;overflow-wrap:anywhere}
.command-text-action{min-height:var(--control-compact-size);border:0;background:transparent;color:var(--command-accent);padding:0 var(--space-1);font:inherit;white-space:normal;overflow-wrap:anywhere}
.command-pending-section{display:grid;gap:var(--space-2);margin:0 var(--command-content-inset) var(--space-3)}
.command-pending-row{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:var(--space-1) var(--space-2);min-height:var(--control-touch-size);width:100%;padding:var(--space-2) var(--space-3);border:0;background:transparent;color:var(--color-text);font:inherit;text-align:left;white-space:normal;overflow-wrap:anywhere}
.command-pending-row+.command-pending-row{border-top:1px solid var(--command-line)}
.command-pending-row strong{font-size:var(--text-caption);color:var(--command-warning)}
.command-pending-link{color:var(--command-accent)}
.command-secondary{margin:0 var(--command-content-inset) 20px;border:0;border-top:1px solid var(--command-line)}
.command-secondary>summary{min-height:48px;padding:12px 0;cursor:pointer;font-size:var(--text-body)}
.command-workspace :deep(.first-mission){margin:0 var(--command-content-inset) 12px;padding:8px 0;border:0;background:transparent}
.command-workspace :deep(.command-overview .panel){border:0;background:transparent}
.command-overview .panel{margin:0;padding:var(--space-3) var(--space-4)}
.command-attention h2,.command-overview .command-alerts h2{margin-bottom:var(--space-2)}
.command-overview .command-alerts>.command-alert{display:grid;grid-template-columns:minmax(90px,16%) minmax(0,1fr) auto;gap:var(--space-3)}
.command-desktop-thumb{align-self:stretch;min-height:80px}
.command-attention>.agenda-item{min-height:50px}
.command-details>summary{min-height:44px;display:list-item;padding:10px 0;cursor:pointer;font-weight:600}
.command-overview>.command-details:not([open]){padding-block:0}
.command-contracts{justify-self:start}
@media(max-width:999px){
 .preparing-mission>:is(.account-bar,.campaign-area-nav,.mobile-bottom-nav,.turn-dock){display:none!important}
}
.preparation-return-link{grid-column:1/-1;display:flex;align-items:center;gap:var(--space-2);min-width:0;min-height:44px;text-align:left;padding:6px 10px;font-size:var(--text-caption)}
.preparation-return-link strong{min-width:0;white-space:normal;overflow-wrap:anywhere}
.preparation-return-link>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--command-info)}
</style>


