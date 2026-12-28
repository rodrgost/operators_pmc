<script setup lang="ts">
import {maximumOperatorLevel} from '../utils/operatorRank'
import type {RosterAction} from '../utils/rosterRecommendation'
const {feedbackTarget,captureAction}=useActionFeedback()
const props=defineProps<{game:any;destination?:{section:string}|null}>()
const dateAt=(turn:number|null|undefined,includeYear=false)=>formatCampaignTurn(props.game,turn,includeYear)
const navigationNews=useNavigationNews()
const missionContext=useState<any>('mission-preparation',()=>null)
const emit=defineEmits(['changed','processing','open-mission'])
const data=ref<any>({operators:[],candidates:[],familiarity:[]}),busy=ref(false),error=ref(''),notice=ref(''),selected=ref<any>(null),history=ref<any[]>([])
const pendingStore=useState<Record<string,any>>('personnel-commands',()=>({}))
const pending=computed({get:()=>pendingStore.value[props.game.id]??null,set:(value:any)=>{pendingStore.value={...pendingStore.value,[props.game.id]:value}}})
const comparisonOpen=ref(false)
const specialty=ref(''),candidateSort=ref('specialty'),search=ref(''),comparisonIds=ref<string[]>([])
const candidates=computed(()=>candidateList(data.value.candidates,specialty.value,candidateSort.value,search.value))
const routes=useState<Record<string,string>>('campaign-sections',()=>({}))
const activeScope=useState('campaign-active-scope',()=> 'overview')
const personnelSections=[['roster','Efetivo'],['recruitment','Candidatos']]
const personnelSection=ref('roster')
const onlyCandidates=computed(()=>personnelSection.value==='recruitment')
function applyDestination(section:string|undefined){
 personnelSection.value=personnelSections.find(item=>item[0]===section)?.[0]??'roster'
 search.value=''
 specialty.value=''
}
watch([()=>routes.value.operators,activeScope],([section,active],previous)=>{
 if(active==='operators'&&(section!==previous?.[0]||!previous?.[1]))applyDestination(section)
},{immediate:true})
watch(()=>props.destination,request=>{if(request)applyDestination(request.section)},{immediate:true})
const recruitingFor=computed(()=>missionContext.value?.gameId===props.game.id?missionContext.value:null)
const fitWeights=computed(()=>missionFitWeights(recruitingFor.value?.type))
const comparison=computed(()=>data.value.candidates.filter((c:any)=>comparisonIds.value.includes(c.id)))
async function compareCandidate(id:string){comparisonIds.value=comparisonIds.value.includes(id)?comparisonIds.value.filter(x=>x!==id):[...comparisonIds.value.slice(-1),id];if(comparisonIds.value.length===2)comparisonOpen.value=true}
const money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n/100)
const labels:any={combat:'Combate',stealth:'Furtividade',technical:'Técnica',perception:'Percepção',endurance:'Resistência',leadership:'Liderança'}
const traits:Record<string,string>={disciplined:'disciplinado',cautious:'cauteloso',impulsive:'impulsivo',resilient:'resiliente',loyal:'leal',ambitious:'ambicioso'}
function traitNames(values:string[]|undefined){
 return values?.map(value=>traits[value]||value).join(', ')
}
const specs:any={general:'Geral',assault:'Combatente',sniper:'Atirador de precisão',explosives:'Especialista em explosivos',drone:'Operador de drone',medic:'Médico'}
const states:any={available:'Disponível',training:'Em treinamento',rest:'Descansando',recovery:'Em recuperação',mission:'Em missão',contract_pending:'Renovação pendente',recovery_needed:'Precisa de recuperação',exhausted:'Exausto'}
const base=()=>'/api/v1/games/'+props.game.id
const locked=computed(()=>busy.value||!!pending.value)
const visibleOperators=computed(()=>rosterList(data.value.operators,specialty.value,search.value))
const scheduled=(target:string)=>(data.value.pendingOrders??[]).filter((o:any)=>o.target===target||(o.kind==='start'&&[...(o.command?.memberIds??[])].includes(target)))
type OperatorView=RosterAction|'cancel'|'dismiss'|'reactivate'
const operatorView=ref<OperatorView>('dismiss')
const historyOperatorId=ref<string|null>(null)
const historyStatus=ref<'loading'|'ready'|'error'>('ready')
type HistoryTab='participations'|'familiarity'|'history'
const historyTab=ref<HistoryTab>('participations')
const historyTabs:{id:HistoryTab;label:string}[]=[{id:'participations',label:'Missões'},{id:'familiarity',label:'Entrosamento'},{id:'history',label:'Registros'}]
const historyPageSize=20
const historyHasMore=ref(false)
const missionRoles:Record<string,string>={leader:'Líder',deputy:'Substituto',member:'Integrante'}
const missionStatuses:Record<string,string>={active:'Em andamento',awaiting_decision:'Aguardando decisão',returning:'Em retorno',completed:'Concluída',failed:'Fracassada',withdrawn:'Retirada concluída'}
const roleLabel=(role:string)=>missionRoles[role]??'Integrante'
const statusLabel=(status:string)=>missionStatuses[status]??'Registrada'
const historyEmpty=computed(()=>historyTab.value==='participations'?'Nenhuma participação em missão.':historyTab.value==='familiarity'?'Nenhum entrosamento registrado. Ele aumenta após missões conjuntas.':'Nenhum registro.')

function availabilityLabel(operator:any){
 if(operator.pendingMission&&!operator.currentMission)return 'Mobilização agendada'
 if(operator.employment)return states[operator.availability]||'Indisponível'
 return operator.lastEmployment?.status==='dismissed'?'Dispensado':'Vínculo encerrado'
}
const actionLabels:Record<OperatorView,string>={reactivate:'Reativar vínculo',dismiss:'Dispensar operador',recovery:'Tratar',rest:'Descansar',cancel:'Gerenciar atividade'}
const activityLabels:Record<string,string>={rest:'Descanso',recovery:'Tratamento',training:'Treino',mission:'Missão'}
function currentOperatorActivity(operator:any){
 if(operator.reservation)return activityLabels[operator.reservation.kind]
 if(operator.baseActivity==='rest')return 'Descanso automático'
}
function recoveryDuration(operator:any){
 const minimum=operator.injurySeverity==='serious'?data.value.facilityRules?.seriousRecoveryTurns??0:0
 return operator.recoveryEstimate?.treatmentDays??Math.max(operator.recoveryTurns,minimum)
}
const points=(value:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(value)
const rosterActions=computed(()=>new Map<string,RosterAction|null>(data.value.operators.map((operator:any)=>[
 operator.id,rosterRecommendation(operator,scheduled(operator.id).length>0),
])))
function operatorOptions(operator:any){
 const recommended=rosterActions.value.get(operator.id)
 const options:OperatorView[]=[]
 if(recommended)options.push(recommended)
 if(!operator.employment&&operator.lastEmployment?.status==='expired')options.push('reactivate')
 if(operator.employment){
  options.push('dismiss')
  if(operator.health<100)options.push('recovery')
  if(operator.fatigue>0)options.push('rest')
 }
 if(operator.reservation&&operator.reservation.kind!=='mission')options.push('cancel')
 return [...new Set(options)]
}
function candidateStatus(candidate:any){
 if(candidate.scheduledOrderId)return {tone:'planned',label:'Contratação agendada'}
 if(data.value.employed>=data.value.capacity)return {tone:'unready',label:'Limite de vínculos atingido'}
 if(props.game.cashCents<candidate.signingBonusCents)return {tone:'unready',label:'Caixa insuficiente para o bônus'}
 return {tone:'available',label:'Disponível para contratação'}
}
const canUndo=(operator:any)=>operator.reservation?.start_turn===data.value.currentTurn&&!!operator.reservation

const hireOrders=(candidateId:string)=>(data.value.pendingOrders??[]).filter((o:any)=>o.kind==='hire'&&o.command.candidateId===candidateId)
async function refresh(){try{data.value=await $fetch(base()+'/personnel');return true}catch(e:any){error.value=e.data?.message||'Não foi possível carregar os operadores.';return false}}
let historyRequest=0
function openOperatorAction(event:MouseEvent,operator:any,view:OperatorView){
 (event.currentTarget as HTMLButtonElement).focus({preventScroll:true})
 selected.value=operator
 operatorView.value=view
 error.value=''
}
function closeOperatorHistory(operatorId:string){
 if(historyOperatorId.value!==operatorId)return
 historyRequest++
 historyOperatorId.value=null
 void nextTick(()=>document.getElementById('personnel-history-open-'+operatorId)?.focus({preventScroll:true}))
}
async function loadHistoryPage(reset=false){
 const operatorId=historyOperatorId.value
 if(!operatorId)return
 const request=++historyRequest
 const section=historyTab.value
 if(reset){history.value=[];historyHasMore.value=false}
 const offset=history.value.length
 historyStatus.value='loading'
 try{
  const entries=await $fetch<any[]>(base()+'/operators/'+encodeURIComponent(operatorId)+'/'+section+'?limit='+historyPageSize+'&offset='+offset)
  if(request===historyRequest){
   history.value=[...history.value,...entries]
   historyHasMore.value=entries.length===historyPageSize
   historyStatus.value='ready'
  }
 }catch{
  if(request===historyRequest)historyStatus.value='error'
 }
}
function selectHistoryTab(tab:HistoryTab){
 if(historyTab.value===tab)return
 historyTab.value=tab
 void loadHistoryPage(true)
}
async function showOperatorHistory(operatorId:string){
 if(historyOperatorId.value===operatorId)return
 historyOperatorId.value=operatorId
 historyTab.value='participations'
 void nextTick(()=>{
  if(historyOperatorId.value===operatorId){
   document.getElementById('personnel-history-back-'+operatorId)?.focus({preventScroll:true})
  }
 })
 await loadHistoryPage(true)
}
let dossierSwipe:{operatorId:string;pointerId:number;x:number;y:number;historyOpen:boolean}|null=null
function startDossierSwipe(event:PointerEvent,operatorId:string){
 dossierSwipe=null
 if(!event.isPrimary||event.button!==0||busy.value)return
 if(!(event.target instanceof Element)||event.target.closest('a,button,input,select,textarea,label,summary,[contenteditable]'))return
 dossierSwipe={
  operatorId,pointerId:event.pointerId,x:event.clientX,y:event.clientY,
  historyOpen:historyOperatorId.value===operatorId,
 }
 if(event.pointerType!=='touch')event.preventDefault()
 const card=event.currentTarget as HTMLElement
 card.setPointerCapture(event.pointerId)
}
function cancelDossierSwipe(event:PointerEvent){
 if(dossierSwipe?.pointerId===event.pointerId)dossierSwipe=null
}
function finishDossierSwipe(event:PointerEvent){
 const swipe=dossierSwipe
 if(!swipe||swipe.pointerId!==event.pointerId)return
 dossierSwipe=null
 if(swipe.historyOpen!==(historyOperatorId.value===swipe.operatorId))return
 const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y
 if(Math.abs(dx)<48||Math.abs(dx)<=1.35*Math.abs(dy))return
 if(dx<0&&!swipe.historyOpen)void showOperatorHistory(swipe.operatorId)
 if(dx>0&&swipe.historyOpen)closeOperatorHistory(swipe.operatorId)
}
watch(()=>[props.game.id,props.game.stateVersion,personnelSection.value],()=>{
 selected.value=null
 historyRequest++
 historyOperatorId.value=null
 dossierSwipe=null
})
function commandNotice(response:any){
 if(response.cancelledOrderId)return 'Ordem removida. A ação não será confirmada.'
 if(response.queued)return ''
 if(response.action==='activity_cancel'){
  if(!response.activityUndone)return 'Atividade interrompida. Os ganhos obtidos foram preservados.'
  return response.refundedCents?'Atividade desfeita. Estorno de '+money(response.refundedCents)+'.':'Atividade desfeita.'
 }
 if(response.action==='activity')return 'Atividade iniciada. Conclusão prevista para '+dateAt(response.dueTurn)+'.'
 if(response.action==='renew')return 'Vínculo reativado por prazo indeterminado.'
 if(response.action==='dismiss')return 'Operador dispensado. A vaga foi liberada.'
 return 'Comando confirmado.'
}
async function run(path:string,body:any,method='POST'){
 if(busy.value)return
 const command=pending.value||{path,body:{...body,requestId:crypto.randomUUID(),expectedVersion:data.value.stateVersion},method}
 pending.value=command;busy.value=true;emit('processing',true);error.value='';notice.value='';let done=false
 try{
  const response=await $fetch<any>(base()+command.path,{method:command.method as any,body:command.body})
  if(!await refresh())return;pending.value=null;selected.value=null;notice.value=commandNotice(response);done=true
 }catch(e:any){
  if(e.status>=400&&e.status<500){pending.value=null;await refresh()}
  error.value=e.data?.message||'Falha de conexão. Repetir usará o mesmo comando, sem duplicar efeitos.'
 }finally{busy.value=false;emit('processing',!!pending.value)}
 if(done)emit('changed')
}
watch(()=>[props.game.id,props.game.stateVersion],async()=>{selected.value=null;await refresh();comparisonIds.value=comparisonIds.value.filter(id=>data.value.candidates.some((candidate:any)=>candidate.id===id));if(!comparisonIds.value.length)comparisonOpen.value=false})
onMounted(async()=>{emit('processing',!!pending.value);await refresh()})

</script>
<template>
<div class="personnel" :aria-busy="busy" @click.capture="captureAction($event)">
 <SectionNav v-model="personnelSection" :game-id="game.id" scope="operators" :items="personnelSections" label="Seções de operadores" :disabled="locked" />
 <ActionFeedback :target="feedbackTarget" section="operators" :turn="game.currentTurn" v-model:error="error" v-model:notice="notice" />
 <div v-if="pending&&!busy" class="panel"><p>Há um comando aguardando confirmação. Repetir consulta a mesma solicitação.</p><button class="primary action-block" @click="run(pending.path,pending.body,pending.method)">Repetir comando</button></div>
 <section v-if="data.capacity!=null" class="personnel-overview visual-panel" aria-label="Resumo do efetivo">
  <CapacityBar label="Vínculos ativos" :value="data.employed" :maximum="data.capacity" :tone="data.employed>=data.capacity?'warning':'normal'" />
  <dl class="personnel-overview-facts">
   <div><dt>Folha mensal</dt><dd>{{money(data.monthlySalaryCents)}}</dd></div>
   <div v-if="onlyCandidates&&data.nextRecruitmentTurn!=null"><dt>Renovação do mercado</dt><dd :title="'Renovação dos candidatos: '+dateAt(data.nextRecruitmentTurn,true)">{{formatCampaignInterval(game,data.currentTurn,data.nextRecruitmentTurn).replace(/ dias?/,'d').replace(' semana','sem')}}</dd></div>
  </dl>
  <p v-if="data.arrearsCents" class="personnel-payroll-alert">Salários em atraso · {{money(data.arrearsCents)}}</p>
 </section>
 <p v-else-if="data.arrearsCents" class="debit">Em atraso: {{money(data.arrearsCents)}}</p>
 <details class="card-list-options">
  <summary>Busca e filtros <small v-if="search.trim()||specialty">Filtros ativos</small></summary>
 <div class="recruitment-toolbar personnel-toolbar">
  <input v-model="search" type="search" :aria-label="onlyCandidates?'Buscar candidatos':'Buscar operadores'" placeholder="Nome ou codinome">
 </div>
 <div class="company-filters">
  <label class="personnel-label">Especialidade<select v-model="specialty"><option value="">Todas</option><option v-for="(label,key) in specs" :key="key" :value="key">{{label}}</option></select></label>
  <label v-if="onlyCandidates" class="personnel-label">Ordenar candidatos<select v-model="candidateSort"><option value="specialty">Especialidade</option><option value="salary">Menor salário</option><option value="bonus">Menor bônus</option><option value="level">Maior nível</option><option value="leadership">Maior liderança</option></select></label>
  <button v-if="specialty||search.trim()" type="button" class="secondary action-block" @click="search='';specialty=''">Limpar busca e filtros</button>
 </div>
 </details>
 <section v-if="!onlyCandidates" class="personnel-directory" aria-labelledby="personnel-roster">
  <div class="directory-heading">
   <h2 id="personnel-roster">Efetivo · {{visibleOperators.length}}</h2>
  </div>
  <p v-if="!visibleOperators.length" class="directory-empty">{{search.trim()||specialty?'Nenhum operador corresponde aos filtros.':'Nenhum operador contratado.'}}</p>
  <div class="dossier-list">
    <article v-for="o in visibleOperators" :key="o.id" data-action-card :id="'personnel-o-'+o.id" :aria-label="o.name" tabindex="-1"
     class="operator-card operator-dossier roster-dossier" :class="{'is-history-open':historyOperatorId===o.id}"
     :data-operator-level="Math.min(o.level,maximumOperatorLevel)"
     @pointerdown="startDossierSwipe($event,o.id)" @pointerup="finishDossierSwipe"
     @pointercancel="cancelDossierSwipe" @lostpointercapture="cancelDossierSwipe" @dragstart.prevent
     @keydown.esc="closeOperatorHistory(o.id)">
     <div class="dossier-front" :inert="historyOperatorId===o.id">
      <div class="dossier-identity">
       <OperatorCardIdentity :person="o" :specialty="specs[o.specialization]" show-xp />
      </div>
      <div class="roster-state">
       <StateBadge :status="o.pendingMission&&!o.currentMission?'planned':o.availability" :label="availabilityLabel(o)" />
       <span v-if="currentOperatorActivity(o)&&!o.currentMission">
        <span class="sr-only">Atividade atual: </span>{{currentOperatorActivity(o)}}
       </span>
       <span v-if="o.shakenTurns>0">Abalado</span>
       <span v-if="o.employment&&o.missionAvailable&&o.availability!=='available'&&!o.pendingMission">Apto para mobilização</span>
       <span v-if="o.employment&&o.availability==='available'&&!o.missionAvailable&&!o.pendingMission">Não apto para mobilização</span>
      </div>
      <div v-if="o.currentMission||o.pendingMission" class="dossier-mission">
       <span><template v-if="o.currentMission">{{statusLabel(o.currentMission.status)}} · </template>{{roleLabel(o.currentMission?.currentRole??o.pendingMission?.role)}}</span>
       <strong>{{o.currentMission?.title??o.pendingMission?.title}}</strong>
       <button v-if="o.currentMission" type="button" class="secondary" :disabled="locked" @click="emit('open-mission',o.currentMission)">Ver missão</button>
      </div>
      <p v-else-if="o.reservation&&o.reservation.kind!=='mission'" class="reservation-detail">Reservado até {{dateAt(o.reservation.end_turn,true)}}</p>
      <dl class="dossier-fields" aria-label="Condição atual">
       <div><dt>Saúde</dt><dd>{{points(o.health)}}/100<span v-if="o.injurySeverity"> · {{o.injurySeverity==='serious'?'Ferimento grave':'Ferimento leve'}}</span></dd></div>
       <div><dt>Fadiga</dt><dd>{{points(o.fatigue)}}/100</dd></div>
      </dl>
      <p v-if="o.recoveryEstimate&&o.employment&&!o.currentMission&&!o.pendingMission&&(o.reservation?.kind==='recovery'||(!o.reservation&&o.health<100))" class="reservation-detail">
       {{o.reservation?.kind==='recovery'?'Tratamento restante':'Tratamento se iniciado agora'}}: {{formatCampaignDuration(o.recoveryEstimate.treatmentDays)}} · fadiga na alta {{points(o.recoveryEstimate.fatigueAfterTreatment)}}/100<template v-if="o.recoveryEstimate.restAfterTreatmentDays"> · +{{formatCampaignDuration(o.recoveryEstimate.restAfterTreatmentDays)}} de descanso para zerar fadiga</template>
      </p>
      <p v-else-if="o.employment&&o.fatigue>0&&!o.currentMission&&!o.pendingMission&&(!o.reservation||o.reservation.kind==='rest')" class="reservation-detail">Descanso até zerar fadiga: {{formatCampaignDuration(o.restTurns)}}</p>
      <p v-if="o.recoveryEstimate&&o.employment&&!o.missionAvailable&&!o.currentMission&&!o.pendingMission&&(!o.reservation||['rest','recovery'].includes(o.reservation.kind))&&o.recoveryEstimate.readyInDays>0" class="reservation-detail">Apto após {{formatCampaignDuration(o.recoveryEstimate.readyInDays)}} de recuperação efetiva.</p>
      <p v-if="o.arrearsCents" class="dossier-arrears">Salário em atraso · {{money(o.arrearsCents)}}</p>
      <PersonnelDossierProfile :labels="labels" :attributes="o.attributes" :traits="traitNames(o.traits)" :specialization="o.specialization" />
      <dl v-if="o.employment" class="dossier-fields dossier-salary">
       <div><dt>Salário mensal</dt><dd>{{money(o.employment.salary_cents)}}</dd></div>
      </dl>
      <PendingOrderNotice :orders="scheduled(o.id)" :disabled="locked" @remove="run('/orders/'+$event+'/cancel',{})" />
      <div class="dossier-actions action-row">
       <button v-for="action in operatorOptions(o)" :key="action" type="button"
        :class="action===rosterActions.get(o.id)?'primary':'secondary'" :disabled="locked" @click="openOperatorAction($event,o,action)">{{actionLabels[action]}}</button>
       <button :id="'personnel-history-open-'+o.id" type="button" class="secondary"
        :aria-controls="'personnel-history-'+o.id" :aria-expanded="historyOperatorId===o.id"
        @click="showOperatorHistory(o.id)">Histórico</button>
      </div>
     </div>
     <div :id="'personnel-history-'+o.id" class="dossier-back" :inert="historyOperatorId!==o.id">
      <section class="dossier-history-page" :aria-labelledby="'personnel-history-title-'+o.id">
       <header class="dossier-history-heading">
        <div>
         <h4 :id="'personnel-history-title-'+o.id">Histórico</h4>
         <p>{{o.name}}</p>
        </div>
        <div class="dossier-actions">
         <button :id="'personnel-history-back-'+o.id" type="button" class="secondary" @click="closeOperatorHistory(o.id)">Voltar à ficha</button>
        </div>
       </header>
       <nav v-if="historyOperatorId===o.id" class="dossier-history-tabs" aria-label="Histórico do operador">
       <button v-for="item in historyTabs" :key="item.id" type="button" :aria-pressed="historyTab===item.id" :class="historyTab===item.id?'primary':'secondary'" @click="selectHistoryTab(item.id)">{{item.label}}</button>
      </nav>
      <div v-if="historyOperatorId===o.id" class="dossier-history-scroll" tabindex="0" :aria-label="historyTabs.find(item=>item.id===historyTab)?.label">
       <p v-if="historyStatus==='ready'&&!history.length">{{historyEmpty}}</p>
       <ol v-if="history.length" class="dossier-history">
        <template v-if="historyTab==='participations'">
         <li v-for="mission in history" :key="mission.missionId">
          <span>{{dateAt(mission.startedTurn,true)}}<template v-if="mission.endedTurn!=null"> – {{dateAt(mission.endedTurn,true)}}</template></span>
          <strong>{{mission.title}}</strong>
          <span>{{statusLabel(mission.status)}} · {{roleLabel(mission.initialRole)}}<template v-if="mission.initialRole!=='leader'&&mission.currentRole==='leader'"> → Líder</template></span>
          <details v-if="mission.companions.length" class="history-companions">
           <summary>{{mission.companions.length}} {{mission.companions.length===1?'companheiro':'companheiros'}}</summary>
           <ul><li v-for="companion in mission.companions" :key="companion.operatorId">{{companion.name}} · {{roleLabel(companion.role)}}</li></ul>
          </details>
          <button type="button" class="secondary" :disabled="locked" @click="emit('open-mission',mission)">{{mission.endedTurn==null?'Ver missão':'Ver relatório'}}</button>
         </li>
        </template>
        <template v-else-if="historyTab==='familiarity'">
         <li v-for="partner in history" :key="partner.operatorId">
          <div class="familiarity-line"><strong>{{partner.name}}</strong><strong>{{partner.score}}/100</strong></div>
          <meter min="0" max="100" :value="partner.score" :aria-label="'Entrosamento com '+partner.name">{{partner.score}}/100</meter>
          <span>{{partner.jointMissions}} {{partner.jointMissions===1?'missão conjunta encerrada':'missões conjuntas encerradas'}}<template v-if="partner.lastMissionTurn!=null"> · Última: {{dateAt(partner.lastMissionTurn,true)}}</template></span>
         </li>
        </template>
        <template v-else>
         <li v-for="(event,i) in history" :key="i"><span>{{dateAt(event.turn,true)}}</span><strong>{{event.title}}</strong></li>
        </template>
       </ol>
       <p v-if="historyStatus==='loading'" role="status">Carregando…</p>
       <div v-else-if="historyStatus==='error'" role="alert"><p>Não foi possível carregar os registros.</p><button type="button" class="secondary" @click="loadHistoryPage()">Tentar novamente</button></div>
       <button v-else-if="historyHasMore" type="button" class="secondary" @click="loadHistoryPage()">Carregar mais</button>
      </div>
      </section>
     </div>
    </article>
   </div>
 </section>
 <FocusDialog v-if="selected&&!onlyCandidates" :title="actionLabels[operatorView]" :busy="busy" :error="error"
  @close="selected=null" @click.capture="feedbackTarget='#personnel-o-'+selected.id">
  <section class="operator-sheet">
   <OperatorCardIdentity :person="selected" :specialty="specs[selected.specialization]" show-xp />
    <template v-if="operatorView==='dismiss'">
     <p>Dispensar {{selected.name}} agora? Isso libera a vaga e encerra o vínculo. O histórico e os salários em atraso são preservados.</p>
     <p v-if="selected.reservation||scheduled(selected.id).length">Conclua a missão ou encerre as atividades e ordens agendadas antes de dispensar.</p>
    </template>
    <template v-else-if="operatorView==='reactivate'">
     <p>Reativar {{selected.name}} por prazo indeterminado, sem novo bônus de contratação?</p>
     <p v-if="selected.arrearsCents" class="debit">Quite {{money(selected.arrearsCents)}} em salários antes de reativar.</p>
     <p v-else-if="data.employed>=data.capacity">Limite de vínculos atingido.</p>
    </template>
    <template v-else-if="operatorView==='rest'||operatorView==='recovery'">
     <p v-if="operatorView==='rest'">Fadiga {{points(selected.fatigue)}}/100 · -{{points(data.restFatiguePerTurn)}} pts/dia · duração {{formatCampaignDuration(selected.restTurns)}} · sem custo.</p>
     <p v-else>Saúde {{points(selected.health)}}/100 · +{{points(selected.recoveryEstimate?.healingRate??data.recoveryHealthPerTurn)}} pts/dia · duração {{formatCampaignDuration(recoveryDuration(selected))}} · {{data.facilityRules?.treatmentCostCents?money(data.facilityRules.treatmentCostCents):'sem custo'}}.</p>
     <p v-if="operatorView==='recovery'&&selected.recoveryEstimate">Durante o tratamento: −{{points(data.restFatiguePerTurn)}} pts de fadiga/dia. Fadiga estimada na alta: {{points(selected.recoveryEstimate.fatigueAfterTreatment)}}/100.<template v-if="selected.recoveryEstimate.restAfterTreatmentDays"> Descanso adicional estimado: {{formatCampaignDuration(selected.recoveryEstimate.restAfterTreatmentDays)}}.</template></p>
     <p v-if="operatorView==='recovery'&&selected.injurySeverity==='serious'&&data.facilityRules">Tratamento mínimo de {{formatCampaignDuration(selected.recoveryEstimate?.minimumDays??data.facilityRules.seriousRecoveryTurns)}}.</p>
     <p v-if="selected.reservation||scheduled(selected.id).length">Há uma atividade, missão ou ordem em aberto para este operador.</p>
     <p v-else>Conclusão estimada em {{dateAt(data.currentTurn+(operatorView==='rest'?selected.restTurns:recoveryDuration(selected)))}}.</p>
    </template>
    <template v-else-if="operatorView==='cancel'&&selected.reservation">
     <p>{{activityLabels[selected.reservation.kind]}} · conclusão prevista para {{dateAt(selected.reservation.end_turn)}}.</p>
     <p v-if="!canUndo(selected)&&(selected.minimumTreatmentEndTurn??0)>data.currentTurn">Tratamento mínimo até {{dateAt(selected.minimumTreatmentEndTurn)}}.</p>
     <p v-else-if="!canUndo(selected)">A interrupção preserva os ganhos obtidos, sem reembolso.</p>
    </template>
  </section>
  <template #footer>
   <div class="action-row">
    <button v-if="operatorView==='dismiss'" type="button" class="primary" :disabled="locked||!!selected.reservation||!!scheduled(selected.id).length" @click="run('/operators/'+selected.id+'/dismiss',{})">Confirmar dispensa</button>
    <button v-else-if="operatorView==='reactivate'" type="button" class="primary" :disabled="locked||!!selected.arrearsCents||data.employed>=data.capacity" @click="run('/operators/'+selected.id+'/renew-contract',{})">Confirmar reativação</button>
    <button v-else-if="operatorView==='rest'||operatorView==='recovery'" type="button" class="primary" :disabled="locked||!!selected.reservation||!!scheduled(selected.id).length" @click="run('/operators/'+selected.id+'/activities',{type:operatorView})">{{operatorView==='rest'?'Confirmar descanso':'Confirmar tratamento'}}</button>
    <button v-else-if="operatorView==='cancel'&&selected.reservation" type="button" class="primary" :disabled="locked||!!scheduled(selected.id).length||(!canUndo(selected)&&(selected.minimumTreatmentEndTurn??0)>data.currentTurn)" @click="run('/operators/'+selected.id+'/activities/cancel',{})">{{canUndo(selected)?'Desfazer atividade':'Interromper atividade'}}</button>
    <button type="button" class="secondary" :disabled="busy" @click="selected=null">Voltar à ficha</button>
   </div>
  </template>
 </FocusDialog>
 <section v-if="onlyCandidates" class="personnel-directory" aria-labelledby="personnel-candidates">
  <div class="recruitment-meta directory-heading">
   <h2 id="personnel-candidates">Candidatos · {{candidates.length}}</h2>
   <button v-if="comparison.length" type="button" class="secondary action-block" @click="comparisonOpen=true">Comparar ({{comparison.length}})</button>
  </div>
  <FocusDialog v-if="comparisonOpen&&comparison.length" title="Comparar operadores" @close="comparisonOpen=false"><section class="panel visual-panel candidate-comparison" aria-label="Comparação de operadores"><div class="comparison-toolbar"><button class="secondary" @click="comparisonIds=[];comparisonOpen=false">Limpar</button></div><p v-if="comparison.length===1">Selecione mais um candidato para comparar lado a lado.</p><div class="comparison-row comparison-heading"><span>Perfil</span><strong v-for="c in comparison" :key="c.id">{{c.name}}<small>{{specs[c.specialization]}} · nível {{c.level}}</small></strong></div><div class="comparison-row"><span>Salário / mês</span><strong v-for="c in comparison" :key="c.id">{{money(c.salaryCents)}}</strong></div><div class="comparison-row"><span>Bônus inicial</span><strong v-for="c in comparison" :key="c.id">{{money(c.signingBonusCents)}}</strong></div><div v-for="(label,key) in labels" :key="key" class="comparison-row"><span>{{label}}</span><strong v-for="c in comparison" :key="c.id">{{c.attributes[key]}}</strong></div></section></FocusDialog>
  <p v-if="data.candidates.length&&!candidates.length" class="empty">Nenhum candidato encontrado. <button type="button" class="secondary action-block" @click="search='';specialty=''">Limpar filtros</button></p>
  <p v-if="!data.candidates.length" class="empty">O mercado renova no primeiro dia do próximo mês.</p>
  <div class="dossier-list">
   <article v-for="c in candidates" :key="c.id" data-action-card :id="'personnel-c-'+c.id" :aria-label="c.name" tabindex="-1"
    class="operator-card operator-dossier" :data-operator-level="Math.min(c.level,maximumOperatorLevel)">
    <div class="dossier-identity">
     <OperatorCardIdentity :person="c" :specialty="specs[c.specialization]"><CardNews :game-id="game.id" :news-key="'operators.recruitment:'+c.id" :label="c.name" /></OperatorCardIdentity>
    </div>
    <div v-for="status in [candidateStatus(c)]" :key="status.label" class="roster-state">
     <StateBadge :status="status.tone" :label="status.label" />
    </div>
    <section class="dossier-block">
     <h4>Oferta de contratação</h4>
     <dl class="dossier-fields">
      <div><dt>Salário mensal</dt><dd>{{money(c.salaryCents)}}</dd></div>
      <div><dt>Bônus inicial</dt><dd>{{money(c.signingBonusCents)}}</dd></div>
      <div v-if="fitWeights.length"><dt>Adequação à missão</dt><dd>{{missionFitScore(fitWeights,c.attributes)}}/100</dd></div>
     </dl>
    </section>
    <PersonnelDossierProfile :labels="labels" :attributes="c.attributes" :traits="traitNames(c.traits)" :specialization="c.specialization">
     <p v-if="fitWeights.length">A adequação usa os atributos da missão e serve para comparar perfis. O resultado também depende da equipe e das condições da operação.</p>
    </PersonnelDossierProfile>
    <PendingOrderNotice :orders="hireOrders(c.id)" :disabled="locked" @remove="run('/orders/'+$event+'/cancel',{})" />
    <div class="dossier-actions action-row">
     <button type="button" class="primary" :disabled="locked||!!c.scheduledOrderId||game.cashCents<c.signingBonusCents||data.employed>=data.capacity" @click="navigationNews.markRead(game.id,'operators.recruitment:'+c.id);run('/recruitment/hire',{candidateId:c.id})">{{c.scheduledOrderId?'Contratação agendada':'Agendar contratação'}}</button>
     <button type="button" class="secondary compare-toggle" :disabled="comparison.length>=2&&!comparisonIds.includes(c.id)" :aria-pressed="comparisonIds.includes(c.id)" :aria-label="(comparisonIds.includes(c.id)?'Remover da comparação: ':'Comparar ')+c.name" @click="navigationNews.markRead(game.id,'operators.recruitment:'+c.id);compareCandidate(c.id)">{{comparisonIds.includes(c.id)?'Selecionado':'Comparar'}}</button>
    </div>
   </article>
  </div>
 </section>
</div>
</template>
<style scoped>
.personnel-overview{display:grid;gap:var(--space-2);padding:var(--space-3);margin-block:var(--space-2);min-width:0}
.personnel-overview-facts{display:flex;flex-wrap:wrap;gap:var(--space-2);margin:0}
.personnel-overview-facts>div{flex:1 1 120px;min-width:0;background:var(--command-raised);padding:var(--space-2);overflow-wrap:anywhere}
.personnel-overview-facts dt{color:var(--color-text-muted);font-size:var(--text-caption)}
.personnel-overview-facts dd{margin:0;font:700 var(--text-value)/1.1 var(--ui-numeric-font);font-variant-numeric:tabular-nums}
.personnel-payroll-alert{color:var(--command-danger);font-size:var(--text-caption);margin:0;border-inline-start:2px solid var(--command-danger);padding-inline-start:var(--space-2)}
.comparison-toolbar{display:flex;justify-content:flex-end;margin-bottom:var(--space-2)}
.candidate-comparison :deep(.comparison-row){border-color:var(--command-line)}
.candidate-comparison :deep(.comparison-heading){color:var(--color-text)}
.candidate-comparison :deep(.comparison-row small){color:var(--color-text-muted)}
.recruitment-toolbar,.recruitment-meta{display:flex;align-items:center;gap:var(--space-2)}
.recruitment-toolbar input{min-width:0;flex:1;min-height:46px;padding:8px 12px;border:1px solid var(--command-line);border-radius:0;background:var(--command-surface);color:inherit}
.recruitment-toolbar .secondary{padding-inline:10px}
.personnel-toolbar{margin-bottom:var(--space-2)}
.personnel-directory{display:grid;gap:var(--space-3);margin-top:var(--space-4)}
.personnel-directory>h2{margin-bottom:0}
.personnel-directory>.recruitment-meta{margin:0}
.directory-heading{display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap}
.directory-heading h2{color:var(--color-text)}
.directory-empty{color:var(--color-text-muted)}
.directory-heading:has(>button){justify-content:space-between}
.recruitment-meta{justify-content:space-between;margin:var(--space-1) 0 var(--space-2);color:var(--command-info)}
.recruitment-meta .secondary{margin-left:auto}
.roster-state{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-2)}
.roster-state>span:not(.state-badge){font-size:var(--text-caption)}
.operator-sheet{display:grid;gap:var(--space-3)}
.dossier-list{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-2);width:min(100%,760px);margin-inline:auto}
.operator-dossier{
 --dossier-rule:#b3a389;
 --dossier-muted:#5d5142;
 min-width:0;
 gap:var(--space-1);
 padding:clamp(8px,2.25vw,18px);
 border:clamp(4px,1.35vw,8px) solid #ae8a55;
 background:linear-gradient(130deg,#fbf4e3,#ecdfc5);
 color:#29251d;
}
.operator-dossier p,.operator-dossier :deep(.dossier-block :is(p,h4)){margin:0;color:inherit}
.operator-dossier:focus-visible{outline:2px solid #43582f;outline-offset:-8px}
.operator-dossier :deep(.scheduled-orders){margin:0}
.dossier-actions{margin-block-start:auto}
.dossier-actions button{min-height:44px}
.dossier-actions .primary{background:#3d4d31;border-color:#3d4d31;color:#fff8e9}
.dossier-actions .primary:hover{background:#2e3b25}
.dossier-actions .secondary{background:#e9dcbf;border-color:#9a8567;color:#34291c}
.dossier-actions .secondary:hover{background:#dfceaa}
.dossier-actions button:focus-visible{outline-color:#3d4d31}
.dossier-identity{border-bottom:1px solid var(--dossier-rule);padding-block:4px var(--space-2)}
.dossier-identity :deep(.operator-identity){position:relative;align-items:center;gap:var(--space-3)}
.operator-dossier[data-operator-level="1"]{--dossier-rank-ink:#4c5864}
.operator-dossier[data-operator-level="2"]{--dossier-rank-ink:#14538c}
.operator-dossier[data-operator-level="3"]{--dossier-rank-ink:#602f8e}
.operator-dossier[data-operator-level="4"]{--dossier-rank-ink:#805000}
.dossier-identity :deep(.operator-portrait){width:64px;height:76px;border:4px solid var(--dossier-rank-ink);box-shadow:1px 2px 5px #342b1955;transform:rotate(-2deg)}
.dossier-identity :deep(.operator-identity)::before{content:'';position:absolute;top:calc(50% - 43px);left:45px;width:7px;height:18px;border:2px solid #68716d;border-radius:8px;transform:rotate(12deg);z-index:1;pointer-events:none}
.dossier-identity :deep(.operator-identity p),.dossier-identity :deep(.operator-callsign),.dossier-identity :deep(.callsign-prefix),.dossier-identity :deep(.rank-progress){color:var(--dossier-muted)}
.dossier-identity :deep(.rank-badge){color:var(--dossier-rank-ink)}
.operator-dossier .roster-state>span:not(.state-badge){color:var(--dossier-muted)}
.operator-dossier .roster-state :deep(.state-badge){padding:3px 7px}
.operator-dossier .roster-state :deep(.state-badge.ready){background:transparent;color:#3e5631;border:2px solid currentColor;text-transform:uppercase}
.operator-dossier :deep(.dossier-block){display:grid;gap:var(--space-1);min-width:0}
.operator-dossier :deep(.dossier-block h4){font-size:var(--text-subtitle)}
.operator-dossier :deep(.dossier-fields){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;border-top:1px solid var(--dossier-rule)}
.operator-dossier :deep(.dossier-fields>div){padding:3px var(--space-2);border-bottom:1px solid var(--dossier-rule);overflow-wrap:anywhere}
.operator-dossier :deep(.dossier-fields :is(dt,dd)){line-height:1.25}
.operator-dossier :deep(.dossier-fields>div:nth-child(odd)){border-right:1px solid var(--dossier-rule)}
.operator-dossier :deep(.dossier-fields dt),.dossier-history span{color:var(--dossier-muted);font-size:var(--text-caption)}
.operator-dossier :deep(.dossier-fields dd){margin:0;font-weight:650;font-variant-numeric:tabular-nums}
.operator-dossier .dossier-salary{grid-template-columns:minmax(0,1fr)}
.operator-dossier .dossier-salary>div:nth-child(odd){border-inline-end:0}
.operator-dossier :deep(.dossier-attributes dd){font-size:var(--text-subtitle);font-weight:750}
.operator-dossier :deep(.dossier-highlight){background:#e1e9d2;box-shadow:inset 3px 0 #365523}
.operator-dossier :deep(.dossier-highlight :is(dt,dd)){color:#274018;font-weight:750}
.dossier-arrears{color:#8a3425;font-weight:650}
.roster-dossier{position:relative;overflow:clip;touch-action:pan-y pinch-zoom}
.dossier-front,.dossier-back{transition:translate 180ms ease,visibility 0s}
.dossier-front{display:flex;flex:1;flex-direction:column;gap:inherit;min-width:0}
.dossier-back{
 position:absolute;
 inset:0;
 padding:inherit;
 translate:100% 0;
 visibility:hidden;
 transition-delay:0s,180ms;
}
.is-history-open .dossier-front{translate:-100% 0;visibility:hidden;transition-delay:0s,180ms}
.is-history-open .dossier-back{translate:0 0;visibility:visible;transition-delay:0s}
.dossier-history-page{
 position:sticky;
 inset-block-start:var(--space-2);
 display:flex;
 flex-direction:column;
 gap:var(--space-2);
 max-block-size:min(100%,65dvh);
}
.dossier-history-heading{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);padding-block-end:var(--space-2);border-block-end:1px solid var(--dossier-rule)}
.dossier-history-heading>div:first-child{min-width:0;overflow-wrap:anywhere}
.dossier-history-heading h4{margin:0;font-size:var(--text-subtitle)}
.dossier-history-heading p{overflow-wrap:anywhere}
.dossier-history-heading .dossier-actions{margin:0;flex-shrink:0}
.dossier-history-scroll{min-height:0;overflow:auto;overscroll-behavior-y:contain;touch-action:pan-y pinch-zoom}
@media(max-width:759px){
 .dossier-history-page{max-block-size:min(100%,calc(100cqh - 3 * var(--space-2)))}
}
@media(max-width:360px){
 .dossier-history-heading{flex-wrap:wrap}
 .dossier-history-heading .dossier-actions{margin-inline-start:auto}
 .dossier-mission{grid-template-columns:minmax(0,1fr)}
 .dossier-mission>button{grid-column:1;grid-row:auto}
}
@media(max-height:420px) and (max-width:999px){
 .dossier-history-page{max-block-size:none}
 .dossier-back{overflow:auto;overscroll-behavior-y:contain}
}
@media(prefers-reduced-motion:reduce){
 .dossier-front,.dossier-back,.is-history-open .dossier-front,.is-history-open .dossier-back{transition:none}
}
.dossier-mission{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px var(--space-2);border-block:1px solid var(--dossier-rule);padding-block:var(--space-2)}
.dossier-mission>span,.reservation-detail{font-size:var(--text-caption);color:var(--dossier-muted)}
.dossier-mission>span,.dossier-mission>strong{grid-column:1;overflow-wrap:anywhere}
.dossier-mission>button{grid-column:2;grid-row:1/3}
.dossier-actions .secondary,.dossier-mission .secondary,.dossier-history-page .secondary{background:#e9dcbf;border-color:#9a8567;color:#34291c}
.dossier-history-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.dossier-history-tabs button{min-width:0;white-space:normal;overflow-wrap:anywhere;min-height:var(--control-compact-size);padding:6px 2px;font-size:var(--text-caption)}
.dossier-history-tabs .primary{background:#3d4d31;border-color:#3d4d31;color:#fff8e9}
.familiarity-line{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--space-2)}
.familiarity-line strong:first-child{min-width:0;overflow-wrap:anywhere}
.familiarity-line strong:last-child{white-space:nowrap;font-variant-numeric:tabular-nums}
.dossier-history meter{width:100%;height:12px;accent-color:#3d4d31}
.dossier-history .history-companions ul{list-style:none;margin:0;padding-left:var(--space-2)}
.dossier-history .history-companions li{border:0;font-size:var(--text-caption);padding-block:2px}
.dossier-history .secondary{justify-self:start;min-height:var(--control-compact-size);margin-top:4px}
.dossier-history{list-style:none;margin:0;padding:0;border-top:1px solid var(--dossier-rule)}
.dossier-history li{display:grid;color:inherit;overflow-wrap:anywhere;border-bottom:1px solid var(--dossier-rule);padding:var(--space-1) 0}
</style>
