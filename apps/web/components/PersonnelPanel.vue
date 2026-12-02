<script setup lang="ts">
import {maximumOperatorLevel} from '../utils/operatorRank'
import type {RosterAction} from '../utils/rosterRecommendation'
const {feedbackTarget,captureAction}=useActionFeedback()
const props=defineProps<{game:any;destination?:{section:string}|null}>()
const dateAt=(turn:number|null|undefined,includeYear=false)=>formatCampaignTurn(props.game,turn,includeYear)
const navigationNews=useNavigationNews()
const missionContext=useState<any>('mission-preparation',()=>null)
const emit=defineEmits(['changed','processing'])
const data=ref<any>({operators:[],candidates:[],squads:[],familiarity:[]}),busy=ref(false),error=ref(''),notice=ref(''),selected=ref<any>(null),history=ref<any[]>([])
const pendingStore=useState<Record<string,any>>('personnel-commands',()=>({}))
const pending=computed({get:()=>pendingStore.value[props.game.id]??null,set:(value:any)=>{pendingStore.value={...pendingStore.value,[props.game.id]:value}}})
const comparisonOpen=ref(false)
const specialty=ref(''),candidateSort=ref('salary'),search=ref(''),comparisonIds=ref<string[]>([])
const candidates=computed(()=>candidateList(data.value.candidates,specialty.value,candidateSort.value,search.value))
const routes=useState<Record<string,string>>('campaign-sections',()=>({}))
const activeScope=useState('campaign-active-scope',()=> 'overview')
const personnelSections=[['squads','Equipes'],['roster','Efetivo'],['recruitment','Candidatos']]
const personnelSection=ref('roster')
const onlyCandidates=computed(()=>personnelSection.value==='recruitment')
const showingSquads=computed(()=>personnelSection.value==='squads')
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
function strongestAttributeKeys(operator:any){
 return new Set(Object.keys(labels)
  .filter(key=>typeof operator.attributes?.[key]==='number')
  .sort((first,second)=>operator.attributes[second]-operator.attributes[first])
  .slice(0,2))
}
function squadView(s:any){return squadStatus(s,data.value.operators)}
const suggestionIndex=ref(0)
function suggestSquadName(){const names=(data.value.squadNameSuggestions??[]).filter((n:string)=>!data.value.squads.some((s:any)=>s.name===n));if(names.length)squadName.value=names[suggestionIndex.value++%names.length]}
const editing=ref(false),editorId=ref(''),squadName=ref(''),squadSpec=ref('general'),members=ref<string[]>([]),leader=ref(''),deputy=ref(''),posture=ref('balanced'),priority=ref('team_safety'),risk=ref('medium'),withdrawal=ref('normal')
const money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n/100)
const labels:any={combat:'Combate',stealth:'Furtividade',technical:'Técnica',perception:'Percepção',endurance:'Resistência',leadership:'Liderança'}
const traits:any={disciplined:'disciplinado',cautious:'cauteloso',impulsive:'impulsivo',resilient:'resiliente',loyal:'leal',ambitious:'ambicioso'}
const specs:any={general:'Geral',recon:'Reconhecimento',assault:'Assalto',medic:'Médico',technical:'Técnico',leader:'Liderança'}
const states:any={available:'Disponível',training:'Em treinamento',rest:'Descansando',recovery:'Em recuperação',mission:'Em missão',contract_pending:'Renovação pendente',recovery_needed:'Precisa de recuperação',exhausted:'Exausto'}
const base=()=>'/api/v1/games/'+props.game.id
const locked=computed(()=>busy.value||!!pending.value)
const formation=computed(()=>data.value.plannedPersonnel??data.value)
const available=computed(()=>formation.value.operators.filter((o:any)=>o.employment))
const rosterGroups=computed(()=>{
 const operatorsById=new Map<string,any>(data.value.operators.map((operator:any)=>[operator.id,operator]))
 const groups:{key:string;name:string;squad:any|null;total:number;operators:any[]}[]=[]
 for(const squad of data.value.squads){
  const operators=[]
  for(const id of squad.memberIds){
   const operator=operatorsById.get(id)
   if(!operator)continue
   operators.push(operator)
   operatorsById.delete(id)
  }
  groups.push({key:squad.id,name:squad.name,squad,total:squad.memberIds.length,operators})
 }
 if(operatorsById.size)groups.push({key:'unassigned',name:'Sem equipe',squad:null,total:operatorsById.size,operators:[...operatorsById.values()]})
 if(!specialty.value&&!search.value.trim())return groups
 return groups.map(group=>({...group,operators:group.operators.filter(operator=>matchesPersonnel(operator,specialty.value,search.value))})).filter(group=>group.operators.length)
})
const visibleRosterGroups=computed(()=>showingSquads.value?rosterGroups.value.filter(group=>group.squad):rosterGroups.value)
const operatorFileGroups=computed(()=>rosterGroups.value.filter(group=>group.operators.length))
const operatorFiles=computed(()=>operatorFileGroups.value.flatMap(group=>group.operators))
const operatorFileIndex=computed(()=>operatorFiles.value.findIndex(operator=>operator.id===selected.value?.id))
const assignedTeams=computed(()=>{
 const teams=new Map<string,string>()
 for(const squad of formation.value.squads){
  if(squad.id===editorId.value)continue
  for(const id of squad.memberIds)teams.set(id,squad.name)
 }
 return teams
})
const scheduled=(target:string)=>(data.value.pendingOrders??[]).filter((o:any)=>o.target===target)
type OperatorView=RosterAction|'profile'|'cancel'|'dismiss'|'reactivate'
const operatorView=ref<OperatorView>('profile')
const operatorPage=ref<'summary'|'history'>('summary')
const operatorFilesOpen=ref(false)
const operatorFilesButton=ref<HTMLButtonElement|null>(null)
const operatorContentKey=computed(()=>selected.value?.id+':'+(
 operatorView.value!=='profile'?operatorView.value:operatorFilesOpen.value?'files':operatorPage.value
))
const historyStatus=ref<'loading'|'ready'|'error'>('ready')
function availabilityLabel(operator:any){
 if(operator.employment)return states[operator.availability]||'Indisponível'
 return operator.lastEmployment?.status==='dismissed'?'Dispensado':'Vínculo encerrado'
}
const actionLabels:Record<OperatorView,string>={profile:'Ficha do operador',reactivate:'Reativar vínculo',dismiss:'Dispensar operador',recovery:'Tratar',rest:'Descansar',cancel:'Gerenciar atividade'}
const activityLabels:Record<string,string>={rest:'Descanso',recovery:'Tratamento',training:'Treino'}
function recoveryDuration(operator:any){
 const minimum=operator.injurySeverity==='serious'?data.value.facilityRules?.seriousRecoveryTurns??0:0
 return Math.max(operator.recoveryTurns,minimum)
}
const rosterActions=computed(()=>new Map<string,RosterAction|null>(data.value.operators.map((operator:any)=>[
 operator.id,rosterRecommendation(operator,scheduled(operator.id).length>0),
])))
const operatorOptions=computed<OperatorView[]>(()=>{
 const operator=selected.value
 if(!operator)return []
 const options:OperatorView[]=[]
 if(!operator.employment&&operator.lastEmployment?.status==='expired')options.push('reactivate')
 if(operator.employment){
  options.push('dismiss')
  if(operator.health<100)options.push('recovery')
  if(operator.fatigue>0)options.push('rest')
 }
 if(operator.reservation&&operator.reservation.kind!=='mission')options.push('cancel')
 return options
})
function operatorStatus(operator:any){
 const action=rosterActions.value.get(operator.id)
 if(operator.reservation?.kind&&operator.reservation.kind!=='mission')return 'Conclusão prevista · '+dateAt(operator.reservation.end_turn)
 if(!operator.employment)return ''
 if(operator.baseActivity==='team_training')return 'Treino em equipe'
 if(operator.baseActivity==='rest')return 'Descanso automático'
 if(action==='recovery'||action==='rest')return 'Duração prevista · '+formatCampaignDuration(action==='rest'?operator.restTurns:recoveryDuration(operator))
 return ''
}
const canUndo=(operator:any)=>operator.reservation?.start_turn===data.value.currentTurn&&!!operator.reservation
function isJointTraining(operator:any){
 return operator.reservation?.kind==='training'&&data.value.operators.some((other:any)=>other.id!==operator.id&&other.reservation?.source_id===operator.reservation.source_id)
}
function undoTrainingMember(squad:any){
 return data.value.operators.find((o:any)=>squad.memberIds.includes(o.id)&&canUndo(o)&&isJointTraining(o)&&!scheduled(o.id).length)?.id
}
const hireOrders=(candidateId:string)=>(data.value.pendingOrders??[]).filter((o:any)=>o.kind==='hire'&&o.command.candidateId===candidateId)
const operatorName=(id:string)=>formation.value.operators.find((o:any)=>o.id===id)?.name||'Não designado'
const leadershipLabel=(id:string)=>{const op=formation.value.operators.find((o:any)=>o.id===id);return `${operatorName(id)} · Liderança ${op?.attributes?.leadership??'—'}`}
async function refresh(){try{data.value=await $fetch(base()+'/personnel');return true}catch(e:any){error.value=e.data?.message||'Não foi possível carregar os operadores.';return false}}
let historyRequest=0
function openOperatorCard(event:MouseEvent,operator:any){
 (event.currentTarget as HTMLButtonElement).focus({preventScroll:true})
 void details(operator)
}
async function details(op:any,view:OperatorView='profile'){
 const request=++historyRequest
 selected.value=op
 operatorFilesOpen.value=false
 operatorView.value=view
 history.value=[]
 error.value=''
 if(view!=='profile')return
 operatorPage.value='summary'
 historyStatus.value='loading'
 try{
  const entries=await $fetch<any[]>(base()+'/operators/'+op.id+'/history')
  if(request===historyRequest&&selected.value?.id===op.id){
   history.value=entries
   historyStatus.value='ready'
  }
 }catch{
  if(request===historyRequest&&selected.value?.id===op.id)historyStatus.value='error'
 }
}
function closeOperatorDialog(){
 if(!operatorFilesOpen.value){selected.value=null;return}
 operatorFilesOpen.value=false
 operatorFilesButton.value?.focus({preventScroll:true})
}
function chooseOperatorFile(operator:any){
 void details(operator)
 operatorFilesButton.value?.focus({preventScroll:true})
}
function moveOperatorFile(step:number){
 const index=operatorFileIndex.value
 if(index<0)return
 const operator=operatorFiles.value[index+step]
 if(operator)void details(operator)
}
type SwipeStart={
 id:number;x:number;y:number;source:'touch'|'pointer'
 scroller:HTMLElement;scrollTop:number;atTop:boolean;atBottom:boolean
}
let swipeStart:SwipeStart|null=null
function startOperatorSwipe(target:EventTarget|null,id:number,x:number,y:number,source:SwipeStart['source']){
 swipeStart=null
 if(!selected.value||operatorView.value!=='profile'||operatorFilesOpen.value||busy.value)return
 if(!(target instanceof Element)||target.closest('button,a,input,select,textarea,summary,label,[contenteditable]'))return
 const scroller=target.closest<HTMLElement>('.focus-dialog-content')
 if(!scroller)return
 const scrollTop=scroller.scrollTop
 swipeStart={
  id,x,y,source,scroller,scrollTop,
  atTop:scrollTop<=2,atBottom:scroller.scrollHeight-scroller.clientHeight-scrollTop<=2,
 }
 return scroller
}
function cancelOperatorSwipe(){swipeStart=null}
function finishOperatorSwipe(id:number,x:number,y:number,source:SwipeStart['source']){
 const start=swipeStart
 if(!start||start.id!==id||start.source!==source)return
 cancelOperatorSwipe()
 if(!selected.value||operatorView.value!=='profile'||operatorFilesOpen.value||busy.value)return
 const dx=x-start.x,dy=y-start.y
 if(Math.abs(dx)>=44&&Math.abs(dx)>1.25*Math.abs(dy)){
  operatorPage.value=dx<0?'history':'summary'
 }else if(Math.abs(dy)>=52&&Math.abs(dy)>1.25*Math.abs(dx)){
  // A gesture that started away from the edge scrolls this sheet before changing files.
  if(dy<0&&start.atBottom)moveOperatorFile(1)
  if(dy>0&&start.atTop)moveOperatorFile(-1)
 }
}
function startOperatorTouch(event:TouchEvent){
 if(event.touches.length!==1){cancelOperatorSwipe();return}
 const touch=event.touches[0]!
 startOperatorSwipe(event.target,touch.identifier,touch.clientX,touch.clientY,'touch')
}
function finishOperatorTouch(event:TouchEvent){
 if(event.touches.length||swipeStart?.source!=='touch')return
 const touch=Array.from(event.changedTouches).find(item=>item.identifier===swipeStart?.id)
 if(touch)finishOperatorSwipe(touch.identifier,touch.clientX,touch.clientY,'touch')
}
function startOperatorDrag(event:PointerEvent){
 if(event.pointerType==='touch'||!event.isPrimary||event.button!==0)return
 const scroller=startOperatorSwipe(event.target,event.pointerId,event.clientX,event.clientY,'pointer')
 if(!scroller)return
 event.preventDefault()
 scroller.setPointerCapture(event.pointerId)
}
function moveOperatorDrag(event:PointerEvent){
 const start=swipeStart
 if(start?.source!=='pointer'||start.id!==event.pointerId)return
 const dx=event.clientX-start.x,dy=event.clientY-start.y
 if(Math.abs(dy)>1.25*Math.abs(dx)){
  start.scroller.scrollTop=start.scrollTop-dy
 }
}
function finishOperatorDrag(event:PointerEvent){
 finishOperatorSwipe(event.pointerId,event.clientX,event.clientY,'pointer')
}
function cancelOperatorDrag(event:PointerEvent){
 if(swipeStart?.source==='pointer'&&swipeStart.id===event.pointerId)cancelOperatorSwipe()
}
function commandNotice(response:any){
 if(response.cancelledOrderId)return 'Ordem removida. A ação não será confirmada.'
 if(response.queued)return ''
 if(response.action==='activity_cancel'){
  if(!response.activityUndone)return 'Atividade interrompida. Os ganhos obtidos foram preservados.'
  return response.refundedCents?'Atividade desfeita. Estorno de '+money(response.refundedCents)+'.':'Atividade desfeita.'
 }
 if(['activity','squad_training'].includes(response.action))return 'Atividade iniciada. Conclusão prevista para '+dateAt(response.dueTurn)+'.'
 if(response.action==='renew')return 'Vínculo reativado por prazo indeterminado.'
 if(response.action==='dismiss')return 'Operador dispensado. A vaga foi liberada.'
 if(response.action==='squad_delete')return 'Equipe desfeita. Os operadores continuam na companhia.'
 return 'Equipe salva. A organização é imediata e não avança o relógio.'
}
async function run(path:string,body:any,method='POST'){
 if(busy.value)return
 const command=pending.value||{path,body:{...body,requestId:crypto.randomUUID(),expectedVersion:data.value.stateVersion},method}
 pending.value=command;busy.value=true;emit('processing',true);error.value='';notice.value='';let done=false
 try{
  const response=await $fetch<any>(base()+command.path,{method:command.method as any,body:command.body})
  if(!await refresh())return;pending.value=null;editing.value=false;selected.value=null;notice.value=commandNotice(response);done=true
 }catch(e:any){
  if(e.status>=400&&e.status<500){pending.value=null;await refresh()}
  error.value=e.data?.message||'Falha de conexão. Repetir usará o mesmo comando, sem duplicar efeitos.'
 }finally{busy.value=false;emit('processing',!!pending.value)}
 if(done)emit('changed')
}
function edit(s?:any){editorId.value=s?.id||'';squadName.value=s?.name||'';squadSpec.value=s?.specialization||'general';members.value=[...(s?.memberIds||[])];leader.value=s?.leaderId||'';deputy.value=s?.deputyId||'';posture.value=s?.directives.posture||'balanced';priority.value=s?.directives.priority||'team_safety';risk.value=s?.directives.riskTolerance||'medium';withdrawal.value=s?.directives.withdrawalPolicy||'normal';editing.value=true}
function save(){return run('/squads'+(editorId.value?'/'+editorId.value:''),{name:squadName.value,specialization:squadSpec.value,memberIds:members.value,leaderId:members.value.includes(leader.value)?leader.value:null,deputyId:members.value.includes(deputy.value)?deputy.value:null,directives:{posture:posture.value,priority:priority.value,riskTolerance:risk.value,withdrawalPolicy:withdrawal.value}},editorId.value?'PATCH':'POST')}
watch(()=>[props.game.id,props.game.stateVersion],async()=>{selected.value=null;await refresh();comparisonIds.value=comparisonIds.value.filter(id=>data.value.candidates.some((candidate:any)=>candidate.id===id));if(!comparisonIds.value.length)comparisonOpen.value=false})
onMounted(async()=>{emit('processing',!!pending.value);await refresh()})

</script>
<template>
<div class="personnel" :aria-busy="busy" @click.capture="captureAction($event)">
 <SectionNav v-model="personnelSection" :game-id="game.id" scope="operators" :items="personnelSections" label="Seções de equipes" :disabled="locked" />
 <ActionFeedback :target="feedbackTarget" section="operators" :turn="game.currentTurn" v-model:error="error" v-model:notice="notice" />
 <div v-if="pending&&!busy" class="panel"><p>Há um comando aguardando confirmação. Repetir consulta a mesma solicitação.</p><button class="primary action-block" @click="run(pending.path,pending.body,pending.method)">Repetir comando</button></div>
 <p v-if="data.arrearsCents" class="debit">Em atraso: {{money(data.arrearsCents)}}</p>
 <div v-if="data.capacity!=null" class="personnel-summary"><span>{{data.employed}} / {{data.capacity}} vínculos ativos</span><span>{{money(data.monthlySalaryCents)}} / mês</span></div>
 <details v-if="!showingSquads" class="card-list-options">
  <summary>Busca e filtros <small v-if="search.trim()||specialty">Filtros ativos</small></summary>
 <div class="recruitment-toolbar personnel-toolbar">
  <input v-model="search" type="search" :aria-label="onlyCandidates?'Buscar candidatos':'Buscar operadores'" placeholder="Nome ou codinome">
 </div>
 <div class="company-filters">
  <label class="personnel-label">Especialidade<select v-model="specialty"><option value="">Todas</option><option v-for="(label,key) in specs" :key="key" :value="key">{{label}}</option></select></label>
  <label v-if="onlyCandidates" class="personnel-label">Ordenar candidatos<select v-model="candidateSort"><option value="salary">Menor salário</option><option value="bonus">Menor bônus</option><option value="level">Maior nível</option><option value="leadership">Maior liderança</option></select></label>
  <button v-if="specialty||search.trim()" type="button" class="secondary action-block" @click="search='';specialty=''">Limpar busca e filtros</button>
 </div>
 </details>
 <section v-if="!onlyCandidates" class="personnel-directory" :class="{'team-desk':showingSquads}" aria-labelledby="personnel-roster">
  <div class="directory-heading">
   <h2 id="personnel-roster">{{showingSquads?'Equipes permanentes':'Efetivo'}}</h2>
   <button v-if="showingSquads" type="button" class="secondary" :disabled="locked" @click="edit()">Nova equipe</button>
  </div>
  <PendingOrderNotice v-if="showingSquads" :orders="(data.pendingOrders??[]).filter((order:any)=>order.kind==='squad_create')" :disabled="locked" @remove="run('/orders/'+$event+'/cancel',{})" />
  <p v-if="!visibleRosterGroups.length" class="directory-empty">{{showingSquads?'Nenhuma equipe permanente formada.':search.trim()||specialty?'Nenhum operador corresponde aos filtros.':'Nenhum operador contratado.'}}</p>
  <section v-for="group in visibleRosterGroups" :key="group.key" class="roster-group" :aria-labelledby="'roster-group-'+group.key">
   <div v-if="!showingSquads" class="roster-group-heading roster-group-static">
    <h3 :id="'roster-group-'+group.key" class="roster-group-name">{{group.name}}</h3>
    <span class="roster-group-status">{{group.total}} {{group.total===1?'operador':'operadores'}}</span>
   </div>
   <template v-for="s in showingSquads&&group.squad?[group.squad]:[]" :key="s.id">
    <article class="panel operator-card squad-controls squad-folder" data-action-card :id="'personnel-s-'+s.id">
     <header class="roster-group-heading squad-folder-heading">
      <h3 :id="'roster-group-'+group.key" class="roster-group-name squad-folder-tab">{{group.name}}</h3>
      <span class="roster-group-status">
       <span>{{group.total}} {{group.total===1?'operador':'operadores'}}</span>
       <StateBadge :status="s.ready?'ready':'unready'" :label="s.ready?'Pronta':'Pendente'" />
      </span>
     </header>
     <div class="squad-controls-body">
      <dl class="personnel-attributes">
       <div><dt>Disponíveis</dt><dd>{{squadView(s).available}} / {{squadView(s).total}}</dd></div>
       <div><dt>Familiaridade</dt><dd>{{s.familiarity}} / 100</dd></div>
      </dl>
      <dl class="squad-leadership">
       <div><dt>Líder</dt><dd>{{operatorName(s.leaderId)}}</dd></div>
       <div><dt>Substituto</dt><dd>{{operatorName(s.deputyId)}}</dd></div>
       <div><dt>Líder apto</dt><dd>{{operatorName(s.effectiveLeaderId)}}</dd></div>
      </dl>
      <p v-if="group.operators.length" class="squad-composition"><strong>Composição</strong> · {{group.operators.map(operator=>operator.name).join(', ')}}</p>
      <ul v-if="squadView(s).issues.length" class="squad-issues"><li v-for="issue in squadView(s).issues" :key="issue">{{issue}}</li></ul>
      <div class="personnel-actions personnel-card-actions">
       <button type="button" class="primary" :disabled="locked" @click="edit(s)">Editar formação</button>
       <button v-if="undoTrainingMember(s)" type="button" class="secondary" :disabled="locked" @click="run('/operators/'+undoTrainingMember(s)+'/activities/cancel',{})">Desfazer treino conjunto</button>
       <button type="button" class="secondary" :disabled="locked" @click="run('/squads/'+s.id,{},'DELETE')">Desfazer equipe</button>
      </div>
      <PendingOrderNotice :orders="scheduled(s.id)" :disabled="locked" @remove="run('/orders/'+$event+'/cancel',{})" />
     </div>
    </article>
   </template>
   <div v-if="!showingSquads" class="personnel-grid compact-roster">
    <article v-for="o in group.operators" :key="o.id" data-action-card :id="'personnel-o-'+o.id" class="panel operator-card roster-card" :data-operator-level="Math.min(o.level,maximumOperatorLevel)">
     <button type="button" class="roster-card-open" :aria-label="'Abrir ficha de '+o.name" aria-haspopup="dialog" @click="openOperatorCard($event,o)" />
     <OperatorCardIdentity :person="o" :specialty="specs[o.specialization]" show-xp />
     <div class="roster-state">
      <StateBadge :status="o.availability" :label="availabilityLabel(o)" />
      <span v-if="o.shakenTurns>0">Abalado · {{formatCampaignDuration(o.shakenTurns)}}</span>
      <span v-if="scheduled(o.id).length">Ordem agendada</span>
     </div>
     <div class="roster-facts">
      <dl class="roster-vitals">
       <div><dt>Saúde</dt><dd>{{o.health}}/100<span v-if="o.injurySeverity"> · {{o.injurySeverity==='serious'?'Ferimento grave':'Ferimento leve'}}</span></dd></div>
       <div><dt>Fadiga</dt><dd>{{o.fatigue}}/100</dd></div>
       <div v-if="o.fatigue>0&&!o.reservation&&o.employment"><dt>Descanso completo</dt><dd>{{formatCampaignDuration(o.restTurns)}}</dd></div>
      </dl>
     </div>
     <p v-if="o.arrearsCents" class="debit">Salário em atraso · {{money(o.arrearsCents)}}</p>
     <p v-if="operatorStatus(o)" class="roster-timing">{{operatorStatus(o)}}</p>
     <div class="personnel-card-profile">
     <h4>Atributos e perfil</h4>
     <dl v-for="highlights in [strongestAttributeKeys(o)]" :key="o.id" class="personnel-attributes">
      <div v-for="(label,key) in labels" :key="key" :class="{'attribute-highlight':highlights.has(String(key))}">
       <dt>{{label}}</dt><dd>{{o.attributes?.[key] ?? '—'}}</dd>
      </div>
     </dl>
     <p v-if="o.traits?.length">Traços · {{o.traits.map((t:string)=>traits[t]||t).join(', ')}}</p>
    </div>
     <div v-if="rosterActions.get(o.id)" class="roster-actions personnel-card-actions action-row">
      <template v-for="action in [rosterActions.get(o.id)]" :key="action??'none'">
       <button v-if="action" type="button" class="primary" :disabled="locked" @click="details(o,action)">{{actionLabels[action]}}</button>
      </template>
     </div>

    </article>
   </div>
  </section>
 </section>
 <FocusDialog v-if="selected&&personnelSection==='roster'" :class="{'operator-gesture-active':operatorView==='profile'&&!operatorFilesOpen}"
  :title="operatorFilesOpen?'Lista de arquivos':actionLabels[operatorView]" :busy="busy" :error="error"
  :full-screen="operatorView==='profile'" :content-key="operatorContentKey" @close="closeOperatorDialog"
  @click.capture="feedbackTarget='#personnel-o-'+selected.id"
  @touchstart.passive="startOperatorTouch" @touchend.passive="finishOperatorTouch" @touchcancel.passive="cancelOperatorSwipe"
  @pointerdown="startOperatorDrag" @pointermove="moveOperatorDrag" @pointerup="finishOperatorDrag"
  @pointercancel="cancelOperatorDrag" @lostpointercapture="cancelOperatorDrag">
  <template v-if="operatorView==='profile'" #navigation>
   <nav class="dossier-navigation" aria-label="Navegação da ficha">
    <div class="dossier-file-controls">
     <button type="button" class="secondary" aria-label="Operador anterior" :disabled="operatorFileIndex<=0||busy||operatorFilesOpen" @click="moveOperatorFile(-1)">↑</button>
     <span class="dossier-file-position" role="status">{{operatorFileIndex+1}} / {{operatorFiles.length}}</span>
     <button type="button" class="secondary" aria-label="Próximo operador" :disabled="operatorFileIndex<0||operatorFileIndex>=operatorFiles.length-1||busy||operatorFilesOpen" @click="moveOperatorFile(1)">↓</button>
     <button ref="operatorFilesButton" type="button" class="secondary dossier-index-button"
      :aria-expanded="operatorFilesOpen" @click="operatorFilesOpen=!operatorFilesOpen">{{operatorFilesOpen?'Voltar à ficha':'Lista de arquivos'}}</button>
    </div>
    <div v-if="!operatorFilesOpen" class="dossier-page-controls">
     <button type="button" class="secondary" :aria-pressed="operatorPage==='summary'" @click="operatorPage='summary'">Ficha</button>
     <button type="button" class="secondary" :aria-pressed="operatorPage==='history'" @click="operatorPage='history'">Detalhes e histórico</button>
    </div>
   </nav>
  </template>
  <div v-if="operatorFilesOpen" class="operator-sheet operator-dossier">
   <section v-for="group in operatorFileGroups" :key="group.key" class="dossier-block">
    <h3>{{group.name}}</h3>
    <ul class="dossier-file-list">
     <li v-for="operator in group.operators" :key="operator.id">
      <button type="button" class="dossier-file-entry" :aria-current="operator.id===selected.id?'true':undefined" @click="chooseOperatorFile(operator)">
       <strong>{{operator.callsign?'“'+operator.callsign+'” ':''}}{{operator.name}}</strong>
       <span>{{specs[operator.specialization]}} · {{availabilityLabel(operator)}}</span>
      </button>
     </li>
    </ul>
   </section>
  </div>
  <section v-else class="operator-sheet" :class="{'operator-dossier':operatorView==='profile'}">
   <div :class="{'dossier-identity':operatorView==='profile'}">
    <OperatorCardIdentity :person="selected" :specialty="specs[selected.specialization]" show-xp />
   </div>
   <template v-if="operatorView==='profile'">
    <template v-if="operatorPage==='summary'">
     <div class="roster-state">
      <StateBadge :status="selected.availability" :label="availabilityLabel(selected)" />
      <span v-if="selected.shakenTurns>0">Abalado · {{formatCampaignDuration(selected.shakenTurns)}}</span>
      <span v-if="scheduled(selected.id).length">Ordem agendada</span>
     </div>
     <section class="dossier-block">
      <h3>Condição atual</h3>
      <dl class="dossier-fields">
       <div><dt>Saúde</dt><dd>{{selected.health}}/100<span v-if="selected.injurySeverity"> · {{selected.injurySeverity==='serious'?'Ferimento grave':'Ferimento leve'}}</span></dd></div>
       <div><dt>Fadiga</dt><dd>{{selected.fatigue}}/100</dd></div>
       <div><dt>Moral</dt><dd>{{selected.morale}}/100</dd></div>
       <div><dt>Lealdade</dt><dd>{{selected.loyalty}}/100</dd></div>
       <div v-if="selected.fatigue>0&&!selected.reservation&&selected.employment"><dt>Descanso completo</dt><dd>{{formatCampaignDuration(selected.restTurns)}}</dd></div>
      </dl>
     </section>
     <p v-if="selected.arrearsCents" class="dossier-arrears">Salário em atraso · {{money(selected.arrearsCents)}}</p>
     <p v-if="operatorStatus(selected)" class="roster-timing">{{operatorStatus(selected)}}</p>
     <PendingOrderNotice :orders="scheduled(selected.id)" :disabled="locked" @remove="run('/orders/'+$event+'/cancel',{})" />
     <div v-if="operatorOptions.length" class="action-row">
      <button v-for="option in operatorOptions" :key="option" type="button" class="secondary" :disabled="locked" @click="details(selected,option)">{{actionLabels[option]}}</button>
     </div>
    </template>
    <template v-else>
     <section class="dossier-block">
      <h3>Vínculo</h3>
      <template v-if="selected.employment">
       <dl class="dossier-fields">
        <div><dt>Salário mensal</dt><dd>{{money(selected.employment.salary_cents)}}</dd></div>
        <div><dt>Próximo salário</dt><dd>{{dateAt(selected.employment.next_pay_turn)}}</dd></div>
       </dl>
       <p>Vínculo por prazo indeterminado</p>
      </template>
      <p v-else>{{availabilityLabel(selected)}}</p>
      <p v-if="selected.reservation&&selected.reservation.kind!=='mission'">{{activityLabels[selected.reservation.kind]}} · conclusão prevista para {{dateAt(selected.reservation.end_turn)}}</p>
     </section>
     <section class="dossier-block">
      <h3>Atributos e perfil</h3>
      <dl v-for="highlights in [strongestAttributeKeys(selected)]" :key="selected.id" class="dossier-fields">
       <div v-for="(label,key) in labels" :key="key" :class="{'dossier-highlight':highlights.has(String(key))}">
        <dt>{{label}}</dt><dd>{{selected.attributes?.[key] ?? '—'}}</dd>
       </div>
      </dl>
      <p v-if="selected.traits?.length">Traços · {{selected.traits.map((t:string)=>traits[t]||t).join(', ')}}</p>
     </section>
     <section class="dossier-block">
      <h3>Histórico</h3>
      <p v-if="historyStatus==='loading'" role="status">Carregando histórico…</p>
      <p v-else-if="historyStatus==='error'" role="alert">Não foi possível carregar o histórico.</p>
      <p v-else-if="!history.length">Nenhum registro.</p>
      <ol v-else class="dossier-history">
       <li v-for="(event,i) in history" :key="i"><span>{{dateAt(event.turn,true)}}</span><strong>{{event.title}}</strong></li>
      </ol>
     </section>
    </template>
   </template>
   <template v-else>
    <template v-if="operatorView==='dismiss'">
     <p>Dispensar {{selected.name}} agora? Isso libera a vaga e remove o operador da equipe. O histórico e os salários em atraso são preservados.</p>
     <p v-if="selected.reservation||scheduled(selected.id).length">Conclua a missão ou encerre as atividades e ordens agendadas antes de dispensar.</p>
    </template>
    <template v-else-if="operatorView==='reactivate'">
     <p>Reativar {{selected.name}} por prazo indeterminado, sem novo bônus de contratação?</p>
     <p v-if="selected.arrearsCents" class="debit">Quite {{money(selected.arrearsCents)}} em salários antes de reativar.</p>
     <p v-else-if="data.employed>=data.capacity">Limite de vínculos atingido.</p>
    </template>
    <template v-else-if="operatorView==='rest'||operatorView==='recovery'">
     <p v-if="operatorView==='rest'">Fadiga {{selected.fatigue}}/100 · duração {{formatCampaignDuration(selected.restTurns)}} · sem custo.</p>
     <p v-else>Saúde {{selected.health}}/100 · duração {{formatCampaignDuration(recoveryDuration(selected))}} · {{data.facilityRules?.treatmentCostCents?money(data.facilityRules.treatmentCostCents):'sem custo'}}.</p>
     <p v-if="operatorView==='recovery'&&selected.injurySeverity==='serious'&&data.facilityRules">Tratamento mínimo de {{formatCampaignDuration(data.facilityRules.seriousRecoveryTurns)}}.</p>
     <p v-if="selected.reservation||scheduled(selected.id).length">Há uma atividade, missão ou ordem em aberto para este operador.</p>
     <p v-else>Conclusão estimada em {{dateAt(data.currentTurn+(operatorView==='rest'?selected.restTurns:recoveryDuration(selected)))}}.</p>
    </template>
    <template v-else-if="operatorView==='cancel'&&selected.reservation">
     <p>{{activityLabels[selected.reservation.kind]}} · conclusão prevista para {{dateAt(selected.reservation.end_turn)}}.</p>
     <p v-if="!canUndo(selected)&&(selected.minimumTreatmentEndTurn??0)>data.currentTurn">Tratamento mínimo até {{dateAt(selected.minimumTreatmentEndTurn)}}.</p>
     <p v-else-if="!canUndo(selected)">A interrupção preserva os ganhos obtidos, sem reembolso.</p>
    </template>
   </template>
  </section>
  <template v-if="operatorView!=='profile'" #footer>
   <div class="action-row">
    <button v-if="operatorView==='dismiss'" type="button" class="primary" :disabled="locked||!!selected.reservation||!!scheduled(selected.id).length" @click="run('/operators/'+selected.id+'/dismiss',{})">Confirmar dispensa</button>
    <button v-else-if="operatorView==='reactivate'" type="button" class="primary" :disabled="locked||!!selected.arrearsCents||data.employed>=data.capacity" @click="run('/operators/'+selected.id+'/renew-contract',{})">Confirmar reativação</button>
    <button v-else-if="operatorView==='rest'||operatorView==='recovery'" type="button" class="primary" :disabled="locked||!!selected.reservation||!!scheduled(selected.id).length" @click="run('/operators/'+selected.id+'/activities',{type:operatorView})">{{operatorView==='rest'?'Confirmar descanso':'Confirmar tratamento'}}</button>
    <button v-else-if="operatorView==='cancel'&&selected.reservation" type="button" class="primary" :disabled="locked||!!scheduled(selected.id).length||(!canUndo(selected)&&(selected.minimumTreatmentEndTurn??0)>data.currentTurn)" @click="run('/operators/'+selected.id+'/activities/cancel',{})">{{canUndo(selected)?(isJointTraining(selected)?'Desfazer treino conjunto':'Desfazer atividade'):'Interromper atividade'}}</button>
    <button type="button" class="secondary" :disabled="busy" @click="details(selected)">Voltar à ficha</button>
   </div>
  </template>
 </FocusDialog>
 <section v-if="onlyCandidates" class="personnel-directory" aria-labelledby="personnel-candidates">
  <div class="recruitment-meta directory-heading">
   <h2 id="personnel-candidates">Candidatos · {{candidates.length}}</h2>
   <small v-if="data.nextMarketTurn!=null">Ofertas até {{dateAt(data.nextMarketTurn)}}</small>
   <button v-if="comparison.length" type="button" class="secondary action-block" @click="comparisonOpen=true">Comparar ({{comparison.length}})</button>
  </div>
  <FocusDialog v-if="comparisonOpen&&comparison.length" title="Comparar operadores" @close="comparisonOpen=false"><section class="panel candidate-comparison" aria-label="Comparação de operadores"><div class="panel-heading"><h3>Comparar operadores</h3><button class="secondary" @click="comparisonIds=[];comparisonOpen=false">Limpar</button></div><p v-if="comparison.length===1">Selecione mais um candidato para comparar lado a lado.</p><div class="comparison-row comparison-heading"><span>Perfil</span><strong v-for="c in comparison" :key="c.id">{{c.name}}<small>{{specs[c.specialization]}} · nível {{c.level}}</small></strong></div><div class="comparison-row"><span>Salário / mês</span><strong v-for="c in comparison" :key="c.id">{{money(c.salaryCents)}}</strong></div><div class="comparison-row"><span>Bônus inicial</span><strong v-for="c in comparison" :key="c.id">{{money(c.signingBonusCents)}}</strong></div><div v-for="(label,key) in labels" :key="key" class="comparison-row"><span>{{label}}</span><strong v-for="c in comparison" :key="c.id">{{c.attributes[key]}}</strong></div></section></FocusDialog>
  <p v-if="data.candidates.length&&!candidates.length" class="empty">Nenhum candidato encontrado. <button type="button" class="secondary action-block" @click="search='';specialty=''">Limpar filtros</button></p>
  <p v-if="!data.candidates.length" class="empty">O mercado renova no próximo fechamento mensal.</p>
  <div class="personnel-grid compact-candidates">
   <article v-for="c in candidates" :key="c.id" data-action-card :id="'personnel-c-'+c.id" class="panel operator-card" :data-operator-level="Math.min(c.level,maximumOperatorLevel)">
    <OperatorCardIdentity :person="c" :specialty="specs[c.specialization]"><CardNews :game-id="game.id" :news-key="'operators.recruitment:'+c.id" :label="c.name" /></OperatorCardIdentity>
    <div class="candidate-facts">
     <span><small>Salário mensal</small><strong>{{money(c.salaryCents)}}</strong></span>
     <span><small>Bônus inicial</small><strong>{{money(c.signingBonusCents)}}</strong></span>
     <span v-if="fitWeights.length"><small>Adequação à missão</small><strong>{{missionFitScore(fitWeights,c.attributes)}}/100</strong></span>
    </div>
    <div class="personnel-card-profile">
     <h4>Atributos e perfil</h4>
     <dl v-for="highlights in [strongestAttributeKeys(c)]" :key="c.id" class="personnel-attributes">
      <div v-for="(label,key) in labels" :key="key" :class="{'attribute-highlight':highlights.has(String(key))}">
       <dt>{{label}}</dt><dd>{{c.attributes?.[key] ?? '—'}}</dd>
      </div>
     </dl>
     <p v-if="c.traits?.length">Traços · {{c.traits.map((t:string)=>traits[t]||t).join(', ')}}</p>
     <p v-if="fitWeights.length">A adequação usa os atributos da missão e serve para comparar perfis. O resultado também depende da equipe e das condições da operação.</p>
    </div>
    <div class="candidate-actions personnel-card-actions action-row">
     <button type="button" class="primary" :disabled="locked||!!c.scheduledOrderId||game.cashCents<c.signingBonusCents||data.employed>=data.capacity" @click="navigationNews.markRead(game.id,'operators.recruitment:'+c.id);run('/recruitment/hire',{candidateId:c.id})">{{c.scheduledOrderId?'Contratação agendada':'Agendar contratação'}}</button>
     <button type="button" class="secondary compare-toggle" :disabled="comparison.length>=2&&!comparisonIds.includes(c.id)" :aria-pressed="comparisonIds.includes(c.id)" :aria-label="(comparisonIds.includes(c.id)?'Remover da comparação: ':'Comparar ')+c.name" @click="navigationNews.markRead(game.id,'operators.recruitment:'+c.id);compareCandidate(c.id)">{{comparisonIds.includes(c.id)?'Selecionado':'Comparar'}}</button>
    </div>
    <p v-if="!c.scheduledOrderId&&(data.employed>=data.capacity||game.cashCents<c.signingBonusCents)" class="form-hint">{{data.employed>=data.capacity?'Limite de vínculos atingido.':'Caixa insuficiente para o bônus.'}}</p>
    <PendingOrderNotice :orders="hireOrders(c.id)" :disabled="locked" @remove="run('/orders/'+$event+'/cancel',{})" />
   </article>
  </div>
 </section>
  <FocusDialog v-if="editing" :title="editorId?'Editar formação':'Criar equipe'" :busy="busy" :error="error" @close="editing=false"><form data-action-card id="personnel-squad-editor" class="squad-form" @submit.prevent="save">
   <div class="squad-name-field" :class="{'with-suggestion':data.squadNameSuggestions?.length}">
    <label for="squad-name">Nome</label>
    <input id="squad-name" v-model="squadName" required minlength="2" maxlength="60" :disabled="locked" list="squad-name-options">
    <datalist id="squad-name-options"><option v-for="suggestion in data.squadNameSuggestions||[]" :key="suggestion" :value="suggestion" /></datalist>
    <button v-if="data.squadNameSuggestions?.length" type="button" class="secondary" :disabled="locked" @click="suggestSquadName">Sugerir nome</button>
   </div>
   <fieldset :disabled="locked">
    <legend>Membros · {{members.length}} / 6</legend>
    <label v-for="o in available" :key="o.id" class="member-check">
     <input v-model="members" type="checkbox" :value="o.id" :disabled="!members.includes(o.id)&&(members.length>=6||assignedTeams.has(o.id))">
     <span class="squad-member-label">
      {{o.name}} · {{specs[o.specialization] ?? 'Especialidade não informada'}} ·
      {{assignedTeams.has(o.id)?'Já consta em '+assignedTeams.get(o.id):(data.operators.some((actual:any)=>actual.id===o.id)?states[o.availability]:'Contratação planejada')}}
     </span>
    </label>
    <p v-if="!available.length">Contrate operadores para formar uma equipe.</p>
   </fieldset>
   <label class="personnel-label">Líder titular<select v-model="leader" :disabled="locked"><option value="">Não designado</option><option v-for="id in members" :key="id" :value="id">{{leadershipLabel(id)}}</option></select></label>
   <details class="advanced-options"><summary>Diretrizes avançadas</summary><label class="personnel-label">Especialização (opcional)<select v-model="squadSpec" :disabled="locked"><option v-for="(label,key) in specs" :key="key" :value="key">{{label}}</option></select></label><label class="personnel-label">Substituto (opcional)<select v-model="deputy" :disabled="locked"><option value="">Não designado</option><option v-for="id in members.filter(id=>id!==leader)" :key="id" :value="id">{{leadershipLabel(id)}}</option></select></label><label class="personnel-label">Postura<select v-model="posture" :disabled="locked"><option value="cautious">Cautelosa</option><option value="balanced">Equilibrada</option><option value="aggressive">Agressiva</option></select></label><label class="personnel-label">Prioridade<select v-model="priority" :disabled="locked"><option value="objective">Objetivo</option><option value="team_safety">Segurança da equipe</option><option value="deadline">Prazo</option></select></label><label class="personnel-label">Tolerância a risco<select v-model="risk" :disabled="locked"><option value="low">Baixa</option><option value="medium">Média</option><option value="high">Alta</option></select></label><label class="personnel-label">Política de retirada<select v-model="withdrawal" :disabled="locked"><option value="conservative">Conservadora</option><option value="normal">Normal</option><option value="persistent">Persistente</option></select></label></details>
   <p v-if="members.length<2||!members.includes(leader)" class="form-hint">Para ficar pronta, a equipe precisa de pelo menos dois membros e um líder.</p>
   <p v-else-if="members.some(id=>!data.operators.some((operator:any)=>operator.id===id))" class="form-hint">A equipe será confirmada junto com as contratações no próximo avanço.</p>
  </form>
  <template #footer>
   <div class="squad-editor-actions action-row">
    <button type="button" class="secondary" :disabled="locked" @click="editing=false">Cancelar</button>
    <button type="submit" form="personnel-squad-editor" class="primary" :disabled="locked">{{members.length>=2&&members.includes(leader)?'Salvar equipe':'Salvar rascunho'}}</button>
   </div>
  </template>
 </FocusDialog>
</div>
</template>
<style scoped>
.recruitment-toolbar,.recruitment-meta,.candidate-actions{display:flex;align-items:center;gap:var(--space-2)}
.recruitment-toolbar input{min-width:0;flex:1;min-height:46px;padding:8px 12px;border:1px solid var(--command-line);border-radius:0;background:var(--command-surface);color:inherit}
.recruitment-toolbar .secondary,.candidate-actions .secondary{padding-inline:10px}
.personnel-toolbar{margin-bottom:var(--space-2)}
.personnel-directory{display:grid;gap:var(--space-3);margin-top:var(--space-4)}
.personnel-directory>h2{margin-bottom:0}
.personnel-directory>.recruitment-meta{margin:0}
.directory-heading{display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap}
.directory-heading h2{color:#edf2f3}
.directory-empty{color:#b6c9d1}
.team-desk{
 --folder-kraft:#ae8a55;
 --folder-paper:linear-gradient(130deg,#fbf4e3,#ecdfc5);
 --folder-ink:#29251d;
 --folder-muted:#5d5142;
 --folder-rule:#b3a389;
 width:min(100%,880px);
 margin-inline:auto;
 padding:clamp(6px,2vw,24px);
 border:1px solid #544438;
 border-radius:4px;
 background:
  repeating-linear-gradient(0deg,transparent 0 4px,#ffffff07 4px 5px),
  linear-gradient(126deg,#403125,#2c221c 65%,#382a21);
}
.team-desk .directory-heading{justify-content:space-between;padding:var(--space-1)}
.team-desk .directory-heading h2,.team-desk .directory-empty{color:#f4e9d4;margin:0}
.team-desk .directory-empty{padding:var(--space-2)}
.team-desk .roster-group+.roster-group{margin-top:0}
.team-desk .squad-folder{
 gap:0;
 margin:0;
 padding:0;
 border:0;
 border-radius:8px 8px 3px 3px;
 background:var(--folder-kraft);
 color:var(--folder-ink);
 box-shadow:0 5px 12px #160e0a70;
}
.squad-folder .squad-folder-heading{
 align-items:center;
 min-width:0;
 padding:var(--space-1) var(--space-2) 0 0;
 color:var(--folder-ink);
}
.squad-folder .squad-folder-tab{
 flex:1 1 40%;
 max-width:68%;
 padding:var(--space-2) var(--space-3);
 border-radius:7px 7px 0 0;
 background:#e1c396;
 color:inherit;
}
.squad-folder .roster-group-status{color:#2f2619;justify-content:flex-end}
.squad-folder :deep(.state-badge.ready){background:#e0e6cb;border-color:#50623a;color:#394a2a}
.squad-folder :deep(.state-badge.attention){background:#f4d4a5;border-color:#776037;color:#674716}
.squad-folder .squad-controls-body{
 display:grid;
 min-width:0;
 gap:var(--space-3);
 margin:0 clamp(4px,1vw,8px) clamp(4px,1vw,8px);
 padding:clamp(10px,3.5vw,26px);
 background:var(--folder-paper);
}
.squad-folder .personnel-attributes{grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2)}
.squad-folder .personnel-attributes>div{
 display:grid;
 gap:2px;
 min-width:0;
 border-color:var(--folder-rule);
}
.squad-folder .personnel-attributes dt,.squad-leadership dt{color:var(--folder-muted);font-size:var(--text-caption)}
.squad-folder .personnel-attributes dd{color:inherit;font-size:var(--text-subtitle)}
.squad-leadership{display:grid;gap:var(--space-1)}
.squad-leadership>div{display:grid;grid-template-columns:minmax(74px,28%) minmax(0,1fr);gap:var(--space-2)}
.squad-leadership dd{margin:0;font-weight:650;overflow-wrap:anywhere}
.squad-folder .squad-composition{margin:0;color:var(--folder-ink);padding-top:var(--space-2);border-top:1px solid var(--folder-rule);overflow-wrap:anywhere}
.squad-folder .squad-issues{
 margin:0;
 padding:var(--space-2) var(--space-2) var(--space-2) var(--space-5);
 border-inline-start:3px solid #9a672c;
 background:#efddbd;
}
.squad-folder .squad-issues li{color:#594021}
.squad-folder .personnel-actions{flex-wrap:wrap;margin:0;gap:var(--space-2)}
.squad-folder .personnel-actions button{min-height:44px;min-width:min(100%,140px)}
.squad-folder .personnel-actions .primary{background:#3d4d31;border-color:#3d4d31;color:#fff8e9}
.squad-folder .personnel-actions .primary:hover{background:#2e3b25}
.squad-folder .personnel-actions .secondary{background:#e9dcbf;border-color:#9a8567;color:#34291c}
.squad-folder .personnel-actions .secondary:hover{background:#dfceaa}
.squad-folder .personnel-actions button:focus-visible{outline-color:#3d4d31}
.squad-folder :deep(.scheduled-orders){min-width:0;margin:0}
@media(max-width:430px){
 .squad-folder .squad-folder-tab{flex-basis:100%;max-width:none}
 .squad-folder .roster-group-status{margin:0 0 var(--space-1) var(--space-2);justify-content:flex-start}
 .squad-folder .personnel-actions{display:grid;grid-template-columns:minmax(0,1fr)}
}
.recruitment-meta{justify-content:space-between;margin:var(--space-1) 0 var(--space-2);color:var(--command-info)}
.recruitment-meta .secondary{margin-left:auto}
.candidate-facts{display:grid;grid-template-columns:max-content minmax(0,1fr);align-items:center;gap:var(--space-1) var(--space-2)}
.candidate-facts>span{min-width:0}
.candidate-facts>span small{display:block;font-size:var(--text-caption);color:#b6c9d1}
.candidate-facts>span strong{font-size:var(--text-body)}
.candidate-actions{align-items:stretch;flex-wrap:wrap}
.candidate-actions .primary{padding-inline:10px}
@media(min-width:641px){.candidate-actions .primary{flex:1}}
.candidate-actions button{font-size:var(--text-caption)}
.personnel-directory .operator-card{gap:var(--space-2)}
.personnel-card-profile{display:grid;gap:var(--space-1);min-width:0}
.personnel-card-profile h4,.personnel-card-profile p,.roster-group-name,.personnel-card-profile dl,.squad-controls dl{margin:0}
.personnel-card-profile .personnel-attributes{grid-template-columns:repeat(2,minmax(0,1fr))}
.personnel-card-profile h4{font-size:var(--text-caption)}
.personnel-card-profile p{font-size:var(--text-caption);color:#b6c9d1}
.personnel-card-profile dt,.squad-controls dt{min-width:0;overflow-wrap:anywhere}
.personnel-card-profile .attribute-highlight dd{color:var(--command-accent)}
.personnel-card-actions{margin-top:var(--space-1);flex-wrap:wrap}
.squad-controls .roster-group-heading,.squad-controls .roster-group-status{flex-wrap:wrap}
.squad-controls .roster-group-status{flex-shrink:1;white-space:normal}
@media(max-width:600px){.personnel-directory .operator-card{padding:var(--space-3)}}
.roster-timing{font-size:var(--text-caption)}
.roster-facts,.roster-state,.roster-vitals{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-2)}
.roster-state>span:not(.state-badge){font-size:var(--text-caption);color:var(--command-info)}
.roster-vitals{gap:var(--space-3);margin:0}
.roster-vitals>div{display:flex;gap:5px;align-items:baseline}
.roster-vitals dt{font-size:var(--text-caption);color:#b6c9d1}
.roster-vitals dd{margin:0;font-weight:600}
.operator-sheet{display:grid;gap:var(--space-3)}
.roster-card{position:relative;isolation:isolate}
.roster-card-open{position:absolute;inset:0;z-index:1;width:100%;height:100%;padding:0;border:0;background:transparent;cursor:pointer}
.roster-card-open:hover{background:transparent}
.roster-card-open:focus-visible{outline-offset:-3px}
.roster-card:has(.roster-card-open:hover){border-color:var(--command-info)}
.roster-card .roster-actions button{position:relative;z-index:2}
.operator-gesture-active :deep(.focus-dialog-content){touch-action:pan-y pinch-zoom}
@media(pointer:fine){
 .operator-gesture-active :deep(.focus-dialog-content){cursor:grab}
}
.dossier-navigation{display:grid;gap:var(--space-1);padding:var(--space-2) var(--space-4);background:#101b20}
.dossier-file-controls,.dossier-page-controls{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-1)}
.dossier-file-controls button[aria-label]{min-width:44px;padding-inline:6px}
.dossier-file-position{min-width:40px;text-align:center;font-variant-numeric:tabular-nums}
.dossier-index-button{margin-inline-start:auto}
.dossier-page-controls button{flex:1}
.dossier-file-list{list-style:none;margin:0;padding:0;border-top:1px solid var(--dossier-rule)}
.dossier-file-entry{display:grid;width:100%;min-height:44px;padding:var(--space-2);text-align:start;background:transparent;color:inherit;border:0;border-bottom:1px solid var(--dossier-rule);overflow-wrap:anywhere}
.dossier-file-entry span{color:var(--dossier-muted);font-size:var(--text-caption)}
.dossier-file-entry:hover,.dossier-file-entry[aria-current=true]{background:#ded1b2}
.dossier-navigation button{min-height:44px}
.dossier-navigation button[aria-pressed=true]{background:#e9dcc1;border-color:#e9dcc1;color:#29251d}
.operator-dossier{
 --dossier-rule:#b3a389;
 --dossier-muted:#5d5142;
 max-width:760px;
 margin-inline:auto;
 padding:clamp(12px,4vw,28px);
 border:clamp(5px,1.8vw,10px) solid #ae8a55;
 background:linear-gradient(130deg,#fbf4e3,#ecdfc5);
 color:#29251d;
}
.operator-dossier p,.dossier-block h3{margin:0}
.dossier-identity{border-bottom:1px solid var(--dossier-rule);padding-block:6px var(--space-3)}
.dossier-identity :deep(.operator-identity){position:relative;align-items:center}
.dossier-identity :deep(.operator-portrait){width:76px;height:90px;border:5px solid #fbf4e3;box-shadow:1px 2px 5px #342b1955;transform:rotate(-2deg)}
.dossier-identity :deep(.operator-identity)::before{content:'';position:absolute;top:-6px;left:55px;width:7px;height:22px;border:2px solid #68716d;border-radius:8px;transform:rotate(12deg);z-index:1;pointer-events:none}
.dossier-identity :deep(.operator-callsign),.dossier-identity :deep(.callsign-prefix),.dossier-identity :deep(.rank-progress){color:var(--dossier-muted)}
.dossier-identity :deep(.rank-badge){color:#43582f}
.operator-dossier .roster-state>span:not(.state-badge){color:var(--dossier-muted)}
.operator-dossier .roster-state .state-badge.ready{background:transparent;color:#3e5631;border:2px solid currentColor;text-transform:uppercase}
.dossier-block{display:grid;gap:var(--space-1);min-width:0}
.dossier-block h3{font-size:var(--text-subtitle)}
.dossier-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;border-top:1px solid var(--dossier-rule)}
.dossier-fields>div{padding:var(--space-1) var(--space-2);border-bottom:1px solid var(--dossier-rule);overflow-wrap:anywhere}
.dossier-fields>div:nth-child(odd){border-right:1px solid var(--dossier-rule)}
.dossier-fields dt,.dossier-history span{color:var(--dossier-muted);font-size:var(--text-caption)}
.dossier-fields dd{margin:0;font-weight:650;font-variant-numeric:tabular-nums}
.dossier-highlight dd{color:#43582f}
.dossier-arrears{color:#8a3425;font-weight:650}
.dossier-history{list-style:none;margin:0;padding:0;border-top:1px solid var(--dossier-rule)}
.dossier-history li{display:grid;color:inherit;overflow-wrap:anywhere;border-bottom:1px solid var(--dossier-rule);padding:var(--space-1) 0}
.roster-group + .roster-group{margin-top:var(--space-3)}
.roster-group-heading{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2)}
.roster-group-name{min-width:0;color:#edf2f3;font-size:var(--text-section);font-weight:700;line-height:1.2;overflow-wrap:anywhere}
.roster-group-static{min-height:44px;margin-bottom:var(--space-2);padding-inline:var(--space-2)}
.roster-group-status{display:flex;align-items:center;gap:var(--space-2);flex-shrink:0;white-space:nowrap;font-size:var(--text-caption);color:#b6c9d1}
.roster-group-status .state-badge{padding:3px 7px}
.squad-form{gap:var(--space-3)}
.squad-name-field{display:grid;grid-template-columns:minmax(0,1fr);align-items:end;gap:var(--space-1) var(--space-2)}
.squad-name-field.with-suggestion{grid-template-columns:minmax(0,1fr) auto}
.squad-name-field label{grid-column:1/-1}
.squad-name-field input{margin:0}
.squad-name-field .secondary{min-height:48px;padding-inline:10px;font-size:var(--text-caption)}
.squad-form fieldset{min-width:0;margin:0;padding:var(--space-1) var(--space-3)}
.squad-form .member-check{padding-block:var(--space-1)}
.squad-member-label{min-width:0;overflow-wrap:anywhere}
.squad-form>.personnel-label,.squad-form>.advanced-options,.squad-form>.form-hint{margin:0}
.squad-form .advanced-options .personnel-label{margin:var(--space-2) 0}
.squad-editor-actions{display:flex;justify-content:flex-end;gap:var(--space-2)}
</style>
