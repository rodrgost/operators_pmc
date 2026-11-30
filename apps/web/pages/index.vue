<script setup lang="ts">
import {isImportantMissionEvent} from '../../../packages/domain/index'
import type {AgendaItem} from '../utils/agendaItem'
import {campaignDateTime,campaignDuration} from '../../../packages/rules/campaign-time'
import {commandOperations,type CommandOperation} from '../utils/commandOperations'
const browserStorage=useRuntimeConfig().public.storageMode==='browser'
const games=ref<any[]>([]),game=ref<any>(null),events=ref<any[]>([]),world=ref<any[]>([]),ledger=ref<any[]>([])
const companyInitials=computed(()=>(game.value?.name?.match(/[\p{L}\p{N}]+/gu)??[])
 .slice(0,2).map((word:string)=>[...word][0]).join('').toLocaleUpperCase('pt-BR'))
const tab=ref('overview'),busy=ref(false),error=ref(''),name=ref('Vanguard Security'),seed=ref(''),batch=ref(1),stop=ref(true),result=ref<any>(null),showCreate=ref(false)
useHead(()=>({title:game.value?game.value.name+' · OPERATORS — PMC Command':'OPERATORS — PMC Command'}))
const financeSection=ref('summary')
const sectionRoutes=useState<Record<string,string>>('campaign-sections',()=>({}))
const activeScope=useState('campaign-active-scope',()=> 'overview')
const visited=ref<string[]>([])
const missionContext=useState<any>('mission-preparation',()=>null)
const kitNavigation=ref<{category:string;catalogId?:string}|null>(null)
const personnelDestination=ref<{section:string}|null>(null)
const area=computed(()=>['contracts','operations'].includes(tab.value)?'missions':['operators','infrastructure','finance'].includes(tab.value)?'company':tab.value==='world'?'overview':tab.value)
const areaItems=[['overview','◈','Comando'],['missions','▤','Missões'],['company','♙','Companhia']]
const mobileDestinations=[
 {label:'Comando',icon:'antenna',tab:'overview',section:'',scopes:['overview','operations','world']},
 {label:'Equipes',icon:'company',tab:'operators',section:'squads',scopes:['operators']},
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
  section=section||'roster'
  personnelDestination.value={section}
 }
 if(next==='finance'&&section)financeSection.value=section
 if(section)sectionRoutes.value={...sectionRoutes.value,[next]:section}
 tab.value=next
}
watch(tab,()=>{
 activeScope.value=tab.value
 lastArea.value[area.value]=tab.value
 if(!visited.value.includes(tab.value))visited.value.push(tab.value)
},{flush:'sync',immediate:true})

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
const ledgerNewest=computed(()=>[...ledger.value].sort((a:any,b:any)=>b.turn-a.turn))
const command=ref<any>(null),loadingCampaign=ref(true),scrollContainer=ref<HTMLElement|null>(null),cancelRequest=ref<any>(null)
const contractRegion=ref('')
const contractCountryName=computed(()=>world.value.find(c=>c.id===contractRegion.value||c.regions?.some((region:any)=>region.id===contractRegion.value))?.name)
const worldContext=useState<Record<string,string>>('world-region',()=>({}))
const worldFocus=useState<Record<string,string>>('world-event',()=>({}))
const commandDossierOpen=ref(false)
const commandCountry=computed(()=>{
 const selected=worldContext.value[game.value?.id]||'karsen'
 return world.value.find(country=>country.id===selected||country.regions?.some((region:any)=>region.id===selected))??world.value[0]
})
function selectCommandCountry(id:string){
 worldContext.value={...worldContext.value,[game.value.id]:id}
}
function openCountryContracts(regionId:string){
 commandDossierOpen.value=false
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
const commandCards=computed(()=>commandOperations(operationsSummary.value,personnelSummary.value.squads??[],command.value?.pendingOrders??[],game.value.currentTurn))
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
function openInterruptedDecision(){
 if(interruptedDecision.value)openOperationCard('decisions','operations-d-'+interruptedDecision.value.id)
}
function openCommandOperation(operation:CommandOperation){
 if(operation.newsKey)navigationNews.markRead(game.value.id,operation.newsKey)
 if(operation.decision)return openOperationCard('decisions','operations-d-'+operation.decision.id)
 if(operation.tone==='preparation'){
  navigate('contracts')
  agendaContractId.value=operation.id
  return focusAgendaCard('operations-c-'+operation.id)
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
function openAgendaItem(item:AgendaItem){
 const target=item.targetId
 if(item.tab==='operations'){
  if(item.id.startsWith('decision-'))return openOperationCard('decisions','operations-d-'+item.id)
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

const entryName=(type:string)=>(({intelligence_analysis:'Análise de inteligência',equipment_purchase:'Compra de kits',vehicle_purchase:'Compra de veículo',logistics_kit_refund:'Reembolso de kit Logístico',vehicle_maintenance:'Manutenção de veículo',equipment_maintenance:'Reparo de kit',equipment_resupply:'Reposição de suprimentos',equipment_refurbish:'Reparo e reposição de kit',headquarters_upgrade:'Melhoria da sede',headquarters_maintenance:'Manutenção da sede',operator_training:'Treinamento',operator_treatment:'Tratamento',initial_capital:'Capital inicial',signing_bonus:'Bônus de assinatura',salary_payment:'Pagamento salarial',mission_mobilization:'Mobilização',mission_advance:'Adiantamento de missão',mission_completion:'Acerto de missão',advance_refund:'Devolução de adiantamento'} as Record<string,string>)[type]||'Movimentação financeira')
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
async function select(id:string){const entering=!game.value;busy.value=true;error.value='';try{await api('/games/'+id+'/logistics');await api('/games/'+id+'/intelligence');const selected=await api('/games/'+id);const [nextEvents,nextWorld,nextLedger,nextPersonnel,nextOperations,nextCommand]=await Promise.all([api(`/games/${id}/timeline`),api(`/games/${id}/world/countries`),api(`/games/${id}/finances/ledger`),api(`/games/${id}/finances/summary`),api(`/games/${id}/operations`),api(`/games/${id}/command-center`)]);game.value=selected;events.value=nextEvents;world.value=nextWorld;ledger.value=nextLedger;personnelSummary.value=nextPersonnel;operationsSummary.value=nextOperations;command.value=nextCommand;navigationNews.sync(id,nextCommand.navigationNews??{},nextCommand.latestAdvance?.startTurn??selected.currentTurn);localStorage.setItem('operators-game',id);result.value=command.value?.latestAdvance??null;pendingAdvance.value=result.value?.status==='processing'?result.value.command:null;if(entering&&scrollContainer.value)scrollContainer.value.scrollTop=0;return true}catch(e:any){error.value=e.data?.message||'Não foi possível abrir a partida.';return false}finally{busy.value=false}}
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
async function advance(){if(!game.value||busy.value||personnelWorking.value)return;busy.value=true;error.value='';try{const command=pendingAdvance.value||{requestId:crypto.randomUUID(),expectedVersion:game.value.stateVersion,turns:Number(batch.value),stopOnImportant:stop.value};pendingAdvance.value=command;const r=await api(`/games/${game.value.id}/advance`,{method:'POST',body:command});const id=game.value.id;result.value=r;if(!await select(id))return;result.value=r;pendingAdvance.value=null}catch(e:any){error.value=e.data?.message||'Falha de conexão. Tente novamente para consultar a mesma requisição.';if(e.status>=400&&e.status<500){pendingAdvance.value=null;await select(game.value.id);error.value=e.data?.message||'Revise as ordens antes de avançar.'}}finally{busy.value=false}}
async function cancelOrder(orderId:string){
 if(busy.value||personnelWorking.value)return;busy.value=true;error.value='';
 const request=cancelRequest.value||{orderId,body:{requestId:crypto.randomUUID(),expectedVersion:game.value.stateVersion}};cancelRequest.value=request;
 try{await api(`/games/${game.value.id}/orders/${request.orderId}/cancel`,{method:'POST',body:request.body});cancelRequest.value=null;await select(game.value.id)}catch(e:any){if(e.status>=400&&e.status<500){cancelRequest.value=null;await select(game.value.id)}error.value=e.data?.message||'Falha ao remover a ordem. Repita para recuperar a mesma solicitação.'}finally{busy.value=false}
}
async function resume(){if(!game.value||busy.value||personnelWorking.value||result.value?.status!=='failed')return;busy.value=true;error.value='';try{const r=await api(`/games/${game.value.id}/advances/${result.value.requestId}/resume`,{method:'POST',body:{expectedVersion:game.value.stateVersion}});result.value=r;if(!await select(game.value.id))return;result.value=r}catch(e:any){error.value=e.data?.message||'Não foi possível retomar.'}finally{busy.value=false}}
async function home(){if(busy.value||personnelWorking.value)return;busy.value=true;error.value='';try{await load();game.value=null;agendaFocus?.();agendaOpen.value=false;personnelDestination.value=null;agendaContractId.value='';operationTarget.value=null;missionContext.value=null;visited.value=[];sectionRoutes.value={};tab.value='overview';showCreate.value=false;contractRegion.value='';if(typeof window!=='undefined'){await nextTick();window.scrollTo({top:0,left:0,behavior:'instant'})}}catch{error.value='Não foi possível carregar as companhias. Tente novamente.'}finally{busy.value=false}}
onMounted(async()=>{const restoreRoute=useCampaignRoutes({game,tab,sections:sectionRoutes,financeSection,scrollContainer,select,home,isLocked:()=>busy.value||personnelWorking.value});try{await load();await restoreRoute()}catch{error.value='Não foi possível conectar. Atualize a página para tentar novamente.'}finally{loadingCampaign.value=false}})
</script>
<template>
<div v-if="!game" class="campaign-home">
 <header class="home-header"><a class="home-logo" href="/" @click.prevent="home">OPERATORS<span>PMC COMMAND</span></a><span class="home-private"><i class="live-dot"></i> {{authState==='signedIn'?'CAMPANHAS PESSOAIS':'PMC COMMAND'}}</span></header>
 <main class="home-content"><InstallApp /><section class="home-intro"><div><div class="eyebrow">SEU CENTRO DE OPERAÇÕES</div><h1>{{authState==='signedOut'?'Seu comando começa aqui.':'Escolha sua companhia.'}}</h1><p>{{authState==='signedOut'?'Recrute operadores, organize equipes e comande missões em Asterra. Entre para criar sua companhia e salvar seu progresso.':'Retome uma campanha em andamento ou estabeleça um novo comando em Asterra.'}}</p></div><button v-if="setupReady&&games.length" class="primary" :disabled="busy||!!pendingCreation" @click="showCreate=!showCreate">{{showCreate?'Fechar criação':'Criar companhia'}}</button></section>
 <p v-if="browserStorage" class="panel">Suas campanhas ficam salvas somente neste navegador e aparelho, sem precisar de conta. Limpar os dados do site ou usar navegação anônima pode apagar seu progresso. Não há sincronização entre aparelhos.</p>
 <div v-if="error" class="error" role="alert">{{error}} <button v-if="!pendingCreation" class="secondary action-block" :disabled="busy" @click="home">Tentar novamente</button></div>
 <section v-if="authState==='signedOut'" class="panel sign-in-panel"><h2>Entre para jogar</h2><p>Use sua conta ChatGPT. Cada jogador acessa somente suas próprias companhias.</p><a class="primary sign-in-link action-block" href="/signin-with-chatgpt?return_to=%2F" target="_top">Entrar com ChatGPT →</a></section>
 <section v-if="loadingCampaign" class="panel" role="status">Carregando companhias…</section>
 <section v-else-if="setupReady&&(showCreate||!games.length||pendingCreation)" class="panel create home-create"><div><span class="eyebrow">NOVO COMANDO</span><h2>Estabeleça sua companhia.</h2><p>Escolha o nome que representará seu comando. Cada companhia tem sua própria campanha e progresso.</p></div><form @submit.prevent="create"><label>Nome da companhia<input v-model="name" :disabled="busy||!!pendingCreation" required minlength="2" maxlength="60" placeholder="Nome da sua companhia"></label><label>País de registro<select v-model="registrationCountryId" :disabled="busy||!!pendingCreation" required><option v-for="c in registrationCountries" :key="c.id" :value="c.id">{{c.name}}</option></select><small>Escolha permanente. As relações com outros países podem afetar suas ofertas.</small></label><label>Semente da campanha (opcional)<input v-model="seed" :disabled="busy||!!pendingCreation" maxlength="100" placeholder="Automática a cada nova companhia"><small>Deixe em branco para variar operadores e missões. A mesma semente reproduz as condições iniciais da campanha.</small></label><fieldset class="difficulty-fieldset" :disabled="busy||!!pendingCreation"><legend>Dificuldade da campanha</legend><div class="difficulty-options"><label v-for="profile in difficultyOptions" :key="profile.id" :class="['difficulty-choice',{selected:difficulty===profile.id}]"><input v-model="difficulty" type="radio" name="difficulty" :value="profile.id"><span><strong>{{profile.label}}</strong><small>{{profile.description}}</small></span></label></div><p class="difficulty-permanent">A dificuldade não poderá ser alterada nesta campanha.</p><details v-if="selectedDifficulty" class="difficulty-details"><summary>Ver modificadores · {{selectedDifficulty.label}}</summary><dl><div><dt>Eventos negativos</dt><dd>×{{selectedDifficulty.negativeEvents}}</dd></div><div><dt>Oportunidades favoráveis</dt><dd>×{{selectedDifficulty.positiveEvents}}</dd></div><div><dt>Complicações em missão</dt><dd>×{{selectedDifficulty.missionComplications}}</dd></div><div><dt>Frequência dos rivais</dt><dd>×{{selectedDifficulty.rivalInterest}}</dd></div><div><dt>Remuneração de novos contratos</dt><dd>×{{selectedDifficulty.contractReward}}</dd></div></dl><p>Aplicados sobre as regras-base, respeitando o contexto. Preços, salários, atributos e prazos são iguais nos três níveis.</p></details></fieldset><button class="primary" :disabled="busy||!canCreate">{{busy?'Criando companhia…':pendingCreation?'Repetir criação':'Criar companhia →'}}</button></form></section>
 <section v-if="setupReady&&!loadingCampaign&&games.length" class="company-list-section"><div class="home-section-heading"><h2>Campanhas em andamento</h2><span>{{games.length}} {{games.length===1?'companhia':'companhias'}}</span></div><div class="company-grid"><article v-for="g in games" :key="g.id" class="company-card"><div class="company-card-top"><span class="eyebrow">COMPANHIA INDEPENDENTE</span><span class="tag">{{g.status==='financial_crisis'?'Atenção financeira':'Em andamento'}}</span></div><h3>{{g.name}}</h3><p>País de registro: {{g.registrationCountryName||'País não informado'}}</p><p class="company-difficulty">{{g.difficultyLabel||'Normal'}} · permanente</p><p class="company-progress">{{formatGameDate(g.date)}}</p><div class="company-metrics"><div><span>CAIXA</span><strong>{{currency(g.cashCents)}}</strong></div><div><span>REPUTAÇÃO</span><strong>{{g.reputation}}<small> / 100</small></strong></div></div><div class="company-card-actions action-row"><button class="secondary" :disabled="busy||!!pendingCreation" @click="tab='overview';select(g.id)">{{busy?'Abrindo companhia…':'Entrar na companhia →'}}</button><button class="company-delete" :aria-label="'Excluir companhia '+g.name" :disabled="busy||!!pendingCreation" @click="requestDelete(g)">Excluir companhia</button></div></article></div></section>
 <section v-if="deletingCompany" class="delete-company-backdrop"><form class="panel delete-company-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-company-title" @submit.prevent="removeCompany"><h2 id="delete-company-title">Excluir companhia?</h2><p>Você excluirá <strong>{{deletingCompany.name}}</strong> e todo o progresso, operadores, missões e histórico desta campanha. Esta ação é imediata e não pode ser desfeita.</p><label>Digite o nome da companhia para confirmar<input v-model="deleteName" :disabled="busy" autocomplete="off" autofocus></label><p v-if="error" class="error" role="alert">{{error}}</p><div class="heading-actions action-row"><button type="button" class="secondary" :disabled="busy" @click="deletingCompany=null">Cancelar</button><button type="submit" class="danger" :disabled="busy||deleteName!==deletingCompany.name">{{busy?'Excluindo…':'Excluir definitivamente'}}</button></div></form></section>
 </main>
</div>
<div v-else class="shell planned-shell pmc-mobile" :class="{'has-campaign-area-nav':showAreaTabs}">
 <header class="account-bar">
  <div class="account-identity">
   <details class="company-details">
    <summary :title="game.name" :aria-label="'Detalhes de '+game.name">
     <span class="desktop-company-name">{{game.name}}</span>
     <span class="mobile-company">
      <span class="mobile-company-crest" aria-hidden="true">
       <GameIcon :name="companyInitials?'company-shield':'operator-shield'" />
       <span v-if="companyInitials">{{companyInitials}}</span>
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
   </details>
   <small>Semana {{campaignWeek(game.currentTurn)}} · {{dateAt(game.currentTurn)}}</small>
  </div>
  <button class="account-balance balance-link" :disabled="busy||personnelWorking" :aria-label="'Abrir finanças. '+(financeAlerts.length?'Há avisos financeiros. ':'')+'Turno '+game.currentTurn+'. Saldo de '+currency(game.cashCents,true)" @click="navigate('finance','summary')">
   <span class="mobile-turn-number" aria-hidden="true">Turno {{game.currentTurn}}</span>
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
 <main ref="scrollContainer" class="campaign-scroll" :class="{'personnel-scroll-snap':tab==='operators'&&!agendaOpen,'contract-scroll-snap':tab==='contracts'&&!agendaOpen,'operations-scroll-snap':tab==='operations'&&!agendaOpen,'world-scroll-snap':tab==='world'&&!agendaOpen}" tabindex="0" aria-label="Área da campanha">
 <div v-if="tab==='overview'&&world.length" class="command-map">
  <OperationsMap :countries="world" :selected-country-id="commandCountry?.id" :disabled="busy||personnelWorking" @select="selectCommandCountry" />
  <div v-if="commandCountry" class="command-map-actions">
   <select aria-label="Selecionar país" :value="commandCountry.id" :disabled="busy||personnelWorking" @change="selectCommandCountry(($event.target as HTMLSelectElement).value)">
    <option v-for="location in world" :key="location.id" :value="location.id">{{location.name}}</option>
   </select>
   <button type="button" class="secondary" aria-haspopup="dialog" :disabled="busy||personnelWorking" @click="selectCommandCountry(commandCountry.id);commandDossierOpen=true">Dossiê</button>
   <button type="button" class="secondary" :disabled="busy||personnelWorking" @click="openCountryContracts(commandCountry.id)">Ver contratos</button>
  </div>
  <FocusDialog v-if="commandDossierOpen" title="Dossiê do país" :busy="personnelWorking" @close="commandDossierOpen=false">
   <WorldPanel :game="game" in-command @open-contracts="openCountryContracts" @changed="select(game.id)" @processing="personnelWorking=$event" />
  </FocusDialog>
 </div>
 <div class="content">
  <h1 v-if="!areaTabs.length" class="sr-only">{{tab==='world'?'Mundo':areaItems.find(item=>item[0]===area)?.[2]}}</h1>
 <template v-if="game">
 <p v-if="game.status==='financial_crisis'&&tab==='finance'" class="company-crisis" role="status">Atenção financeira · Revise o caixa e os compromissos.</p>
 <div v-if="tab==='overview'" class="command-overview">
  <section class="mobile-command-operations" aria-labelledby="mobile-operations-title">
   <div class="command-operations-heading">
    <h2 id="mobile-operations-title">Operações</h2>
    <button type="button" class="command-operations-link" :disabled="busy||personnelWorking" @click="navigate('operations','history')">
     Histórico de operações <span aria-hidden="true">→</span>
    </button>
   </div>
   <div v-if="commandCards.current.length" class="command-operation-list">
    <CommandOperationCard v-for="operation in commandCards.current" :key="operation.id" :operation="operation" :current-turn="game.currentTurn"
     :disabled="busy||personnelWorking" :unread="!!operation.newsKey&&navigationNews.status(game.id,operation.newsKey)==='new'" @open="openCommandOperation(operation)" />
   </div>
   <div v-else class="command-operations-empty">
    <p>Nenhuma operação em andamento.</p>
    <button type="button" class="secondary" :disabled="busy||personnelWorking" @click="contractRegion='';navigate('contracts')">
     Ver contratos <span aria-hidden="true">→</span>
    </button>
   </div>
   <div v-if="commandCards.alerts.length" class="command-operational-alerts">
    <button type="button" class="command-operational-alert command-plate" :disabled="busy||personnelWorking" @click="openCommandOperation(commandCards.alerts[0])">
     <GameIcon name="alert" />
     <span>
      <strong>{{commandCards.alerts[0].team??commandCards.alerts[0].title}}</strong>
      <span>{{commandCards.alerts[0].decision?.title}}</span>
     </span>
     <span aria-hidden="true">›</span>
    </button>
    <button v-if="commandCards.alerts.length>1" type="button" class="command-operations-link" :disabled="busy||personnelWorking" @click="navigate('operations','decisions')">
     Ver todas as decisões ({{commandCards.alerts.length}})
    </button>
   </div>
   <section v-if="commandCards.recent.length" aria-labelledby="mobile-recent-results">
    <h3 id="mobile-recent-results">Resultados recentes</h3>
    <div class="command-operation-list">
     <CommandOperationCard v-for="operation in commandCards.recent" :key="operation.id" :operation="operation" :current-turn="game.currentTurn"
      :disabled="busy||personnelWorking" :unread="!!operation.newsKey&&navigationNews.status(game.id,operation.newsKey)==='new'" @open="openCommandOperation(operation)" />
    </div>
   </section>
  </section>
  <section v-if="commandDeadlines.length||command?.pendingOrders?.length||companyAlerts.length" class="panel command-attention desktop-command-operations">
   <h2>Pendências</h2>
   <button v-for="item in commandDeadlines.slice(0,3)" :key="item.id" type="button" class="agenda-item" :disabled="busy||personnelWorking" @click="openAgendaItem(item)">
    <span><GameLabel v-bind="item.labelIcon" :label="item.title" /></span><strong>Até {{dateAt(item.dueTurn)}}</strong>
   </button>
   <button v-if="commandDeadlines.length>3||command?.pendingOrders?.length" type="button" class="agenda-item" @click="agendaOpen=true">
    <span>{{command?.pendingOrders?.length?command.pendingOrders.length+' '+(command.pendingOrders.length===1?'ordem para confirmar':'ordens para confirmar'):'Ver todas as pendências'}}</span><strong>Abrir agenda →</strong>
   </button>
   <details v-if="companyAlerts.length" :open="companyAlerts.some((alert:any)=>alert.severity==='critical')" class="command-details">
    <summary>{{companyAlerts.length}} {{companyAlerts.length===1?'alerta da companhia':'alertas da companhia'}}</summary>
    <article v-for="a in companyAlerts" :key="a.id" class="command-alert" :class="a.severity">
     <div><h3>{{a.title}}</h3><p>{{a.description}}</p></div>
     <button class="secondary action-block" :disabled="busy||personnelWorking" @click="a.id==='planning'?agendaOpen=true:navigate(a.tab)">Revisar</button>
    </article>
   </details>
  </section>
  <FirstMissionGuide :command="command" :employed="personnelSummary.employed||0" concise :disabled="busy||personnelWorking" @navigate="navigate" />
  <section v-if="operationsToShow.length" class="panel command-alerts desktop-command-operations" aria-labelledby="operations-overview-title">
   <h2 id="operations-overview-title">Operações</h2>
  <article v-for="mission in operationsToShow" :key="mission.id" class="command-alert">
   <MissionThumbnail class="command-desktop-thumb" :region-id="mission.regionId" :type="mission.contractType" />
   <div>
    <h3><GameLabel kind="mission" :code="mission.contractType" :label="mission.contractTitle || 'Operação'" /><CardNews :game-id="game.id" :news-key="'operations.'+(mission.endedTurn==null?'missions:':'history:')+mission.id" :label="mission.contractTitle||'Operação'" /></h3>
    <StateBadge v-if="mission.endedTurn!=null" :status="mission.status" :label="operationEndLabels[mission.status]??'Encerrado'" />
    <p v-else>{{mission.status==='awaiting_decision'?'Aguardando decisão':mission.status==='returning'?'Equipe retornando':'Em execução · '+mission.stageName}}</p>
    <MissionTurnBrief :mission="mission" :game="game" :current-turn="game.currentTurn" compact />
   </div>
   <button class="secondary action-block" :disabled="busy||personnelWorking" @click="openOperationCard(mission.endedTurn==null?'missions':'history','operations-m-'+mission.id,mission.endedTurn!=null)">{{mission.endedTurn==null?'Acompanhar':'Ver resultado'}}</button>
  </article>
 </section>
  <button v-if="!operationsToShow.length" class="secondary command-contracts action-block desktop-command-operations" :disabled="busy||personnelWorking" @click="contractRegion='';navigate('contracts')">Ver contratos · {{availableContracts}} disponíveis</button>
  <details v-if="result||command?.latestAdvance" class="panel command-details">
   <summary>Último avanço · {{campaignDuration(result?.processedTurns??0)}}<template v-if="result?.status==='failed'"> · interrompido por falha</template></summary>
   <p v-if="result">Até {{dateAt(result.currentTurn)}} · {{campaignDuration(result.processedTurns)}} de {{campaignDuration(result.requestedTurns)}}.</p>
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
    <div><div class="event-title">{{event.type==='turn_completed'?'Período concluído':event.title}}<small>{{dateAt(event.turn)}}</small></div><p>{{formatCampaignEvent(game,event)}}</p></div>
   </div>
  </details>
  <details class="panel command-details desktop-command-operations">
   <summary>Situação da companhia</summary>
   <div class="brief-line"><span>Reputação</span><strong>{{game.reputation}} / 100</strong></div>
   <div class="brief-line"><span>Operadores com vínculo</span><strong>{{personnelSummary.employed||0}} / {{personnelSummary.capacity||12}}</strong></div>
   <div class="brief-line"><span>Tempo de campanha</span><strong>{{campaignDuration(game.currentTurn)}}</strong></div>
   <div class="brief-line"><span>Custo semanal</span><strong>{{currency(command?.finance?.weeklyTotalCents||0)}}</strong></div>
   <nav class="command-shortcuts action-row" aria-label="Atalhos da companhia">
    <button class="secondary" :disabled="busy||personnelWorking" @click="navigate('operators','recruitment')">Recrutar operadores</button>
    <button class="secondary" :disabled="busy||personnelWorking" @click="navigate('operators','squads')">Gerenciar equipes</button>
    <button class="secondary" :disabled="busy||personnelWorking" @click="navigate('infrastructure','inventory')">Comprar kits</button>
   </nav>
  </details>
 </div>
 <WorldPanel v-if="tab==='world'" :game="game" @open-contracts="openCountryContracts" @changed="select(game.id)" @processing="personnelWorking=$event" />
 <CampaignAlerts v-if="tab==='infrastructure'" :alerts="depotAlerts" />
 <CampaignAlerts v-if="tab==='operators'" :alerts="personnelAlerts" />
 <LogisticsPanel v-if="visited.includes('infrastructure')" v-show="tab==='infrastructure'" :game="game" :section="sectionRoutes.infrastructure" :kit-navigation="kitNavigation" @update:section="kitNavigation=null;sectionRoutes.infrastructure=$event" @changed="select(game.id)" @processing="personnelWorking=$event" />
 <PersonnelPanel v-if="visited.includes('operators')" v-show="tab==='operators'" :game="game" :destination="personnelDestination" @changed="select(game.id)" @processing="personnelWorking=$event" />
 <OperationsPanel v-for="panelMode in ['contracts','operations'].filter(t=>visited.includes(t))" :key="panelMode" v-show="tab===panelMode" :game="game" :mode="panelMode" :active="tab===panelMode" :region-id="contractRegion" :region-name="contractCountryName" :ledger="ledger" :agenda-contract-id="agendaContractId" @clear-agenda-contract="agendaContractId=''" :card-target="panelMode==='operations'?operationTarget:null" @card-opened="operationTarget===$event&&(operationTarget=null)" @navigate="navigate" @follow-operation="openOperationCard('missions','operations-m-'+$event)" @clear-region="contractRegion=''" @open-world="openWorld($event)" @changed="select(game.id)" @processing="personnelWorking=$event" />
 <template v-if="tab==='finance'">
  <SectionNav :game-id="game.id" scope="finance" v-model="financeSection" label="Seções de finanças" :items="[['summary','Resumo'],['ledger','Livro-razão']]" />
  <CampaignAlerts v-if="financeSection==='summary'" :alerts="financeAlerts" />
  <section v-if="financeSection==='ledger'" id="finance-ledger" class="panel finance-ledger" aria-labelledby="ledger-title">
   <div class="panel-heading"><h2 id="ledger-title">Movimentações confirmadas</h2></div>
   <p v-if="!ledgerNewest.length" class="empty">Nenhuma movimentação confirmada.</p>
   <table v-else role="table">
    <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Data e hora</th><th role="columnheader" scope="col">Lançamento</th><th role="columnheader" scope="col">Valor</th></tr></thead>
    <tbody role="rowgroup">
     <tr v-for="entry in ledgerNewest" :key="entry.sourceId+':'+entry.entryType" role="row">
      <td role="cell" class="ledger-date"><span class="ledger-value">{{formatGameDate(entry.date)}}</span></td>
      <td role="cell" class="ledger-description"><span class="ledger-value">{{entry.description||entryName(entry.entryType)}}<small v-if="entry.detail" class="ledger-detail">{{entry.detail}}</small></span></td>
      <td role="cell" class="ledger-amount" :class="entry.amountCents<0?'debit':'credit'">{{currency(entry.amountCents,true)}}</td>
     </tr>
    </tbody>
   </table>
  </section>
  <CompanyFinanceSummary v-else :game="game" :command="command" />
 </template>

 </template>
 </div>
 </main>
 <TurnDock v-model:agenda-open="agendaOpen" :game="game" :command="command" :busy="busy" :locked="personnelWorking" :turns="batch" :stop="stop" :pending="!!pendingAdvance" :result="result" :has-interrupted-decision="!!interruptedDecision" :error="error" @open-decision="openInterruptedDecision" @update:turns="batch=$event" @update:stop="stop=$event" @advance="advance" @resume="resume" @cancel="cancelOrder" @open-item="openAgendaItem" />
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
 .personnel-scroll-snap,.contract-scroll-snap,
 .operations-scroll-snap,.world-scroll-snap{
  container-type:size;
  scroll-snap-type:y proximity;
 }
 :global(.contract-scroll-snap:has(.mission-planner, .card-list-options[open])),
 :global(.personnel-scroll-snap:has(.card-list-options[open])){
  scroll-snap-type:none;
 }
 .personnel-scroll-snap>.content,
 .contract-scroll-snap>.content{
  scroll-snap-align:start;
 }
 .personnel-scroll-snap :deep(.personnel-directory .operator-card[data-action-card]),
 .contract-scroll-snap :deep(.contract-snap-item),
 .operations-scroll-snap :deep(.active-operation-cards>.operation-card),
 .world-scroll-snap :deep(.world-region-snap){
  scroll-snap-align:center;
 }
 /* Give the final card room to reach the center even when it is short. */
 .personnel-scroll-snap :deep(.personnel:has(.personnel-directory .operator-card[data-action-card]))::after,
 .contract-scroll-snap :deep(.compact-contracts:has(.contract-snap-item))::after,
 .operations-scroll-snap :deep(.active-operation-cards:has(.operation-card))::after,
 .world-scroll-snap :deep(.country-view:has(.world-region-snap))::after{
  content:"";
  display:block;
  block-size:50cqh;
  pointer-events:none;
 }
}
.command-overview{display:grid;gap:var(--space-3)}
.command-map{display:grid;gap:var(--space-2);max-width:1080px;margin:auto;padding:var(--space-3) 38px 0}
.command-map-actions{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:var(--space-2)}
.command-map-actions :is(button,select){min-height:48px;padding:6px 8px}
.command-map-actions select{min-width:0;border:1px solid var(--command-line);background:var(--command-surface);color:inherit}
@media(max-width:999px){
 .command-map{padding:0}
 .command-map-actions{padding:0 var(--mobile-gutter)}
}
@media(min-width:1100px){
 .command-map{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:start}
}
.command-overview .panel{margin:0;padding:var(--space-3) var(--space-4)}
.command-attention h2,.command-overview .command-alerts h2{margin-bottom:var(--space-2)}
.command-overview .command-alerts>.command-alert{display:grid;grid-template-columns:minmax(90px,16%) minmax(0,1fr) auto;gap:var(--space-3)}
.command-desktop-thumb{align-self:stretch;min-height:80px}
.command-attention>.agenda-item{min-height:50px}
.command-details>summary{min-height:44px;display:list-item;padding:10px 0;cursor:pointer;font-weight:600}
.command-overview>.command-details:not([open]){padding-block:0}
.command-contracts{justify-self:start}
.finance-ledger .panel-heading{margin:0;padding-bottom:var(--space-2)}
.finance-ledger .ledger-amount{font-variant-numeric:tabular-nums}
@media(max-width:699px){
 .finance-ledger{padding:var(--space-3)}
 .finance-ledger table,.finance-ledger tbody{display:block}
 .finance-ledger thead{position:absolute;display:block;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
 .finance-ledger tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"description amount" "date amount";gap:2px 10px;padding:var(--space-2) 0}
 .finance-ledger td{display:block;padding:0;text-align:left;overflow-wrap:anywhere}
 .finance-ledger td::before{content:none}
 .finance-ledger .ledger-description{grid-area:description}
 .finance-ledger .ledger-date{grid-area:date;color:#b6c9d1;font-size:var(--text-caption)}
 .finance-ledger .ledger-amount{grid-area:amount;text-align:right;font-weight:600}
}
.preparation-return-link{grid-column:1/-1;display:flex;align-items:center;gap:var(--space-2);min-width:0;min-height:44px;text-align:left;padding:6px 10px;font-size:var(--text-caption)}
.preparation-return-link strong{white-space:nowrap}
.preparation-return-link>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--command-info)}
</style>
