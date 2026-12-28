<script setup lang="ts">
import {nextAdvance} from '../utils/turnSelection'
import {offerMilestone,offerAdvanceNote,nothingUnderway,type OfferMilestone} from '../utils/offerMilestone'
import {turnReview} from '../utils/turnReview'
import {campaignDay,campaignDayOffset,campaignDuration,campaignTimeAt,daysToSameDayNextMonth} from '../../../packages/rules/campaign-time'
import {formatCampaignInterval,formatCampaignTurn} from '../utils/campaignTime'
import {rules} from '../../../packages/rules'
import type {AgendaItem} from '../utils/agendaItem'
const props=defineProps<{game:any;command:any;operations?:any;busy:boolean;locked:boolean;turns:number;stop:boolean;pending:boolean;result:any;hasInterruptedDecision?:boolean;error:string}>()
const emit=defineEmits(['advance','resume','cancel','open-item','open-decision','update:turns','update:stop'])
const agendaOpen=defineModel<boolean>('agendaOpen')
const agendaView=ref<'list'|'week'>('list')
const showFinancialEvents=ref(false)
const agendaPreferenceKey='operators-agenda-show-financial-events'
const money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD'}).format(n/100)
const orders=computed(()=>props.command?.pendingOrders??[])
const agenda=computed<AgendaItem[]>(()=>{
 const items:AgendaItem[]=props.command?.agenda??[]
 return showFinancialEvents.value?items:items.filter(item=>item.tab!=='finance')
})
onMounted(()=>{
 try{showFinancialEvents.value=localStorage.getItem(agendaPreferenceKey)==='true'}catch{}
})
function setShowFinancialEvents(show:boolean){
 showFinancialEvents.value=show
 try{localStorage.setItem(agendaPreferenceKey,String(show))}catch{}
}
const deadlines=computed(()=>agenda.value.filter(item=>item.requiresAction))
const agendaNeedsAttention=computed(()=>Boolean(orders.value.length||deadlines.value.length||props.command?.planningError))
const upcoming=computed(()=>agenda.value.filter(item=>!item.requiresAction))
const offers=computed(()=>offerMilestone(props.game.currentTurn,props.operations))
const suggestion=computed(()=>nextAdvance(props.game.currentTurn,offers.value?{...props.command,agenda:[...(props.command?.agenda??[]),offers.value]}:props.command))
// Waiting is a fallback while nothing is underway: choosing a contract or a team comes first.
const secondaryAdvance=computed(()=>!!offers.value&&nothingUnderway(props.operations)&&!orders.value.length
 &&['contracts','finance'].includes(suggestion.value.item?.tab??'')&&!props.pending&&props.result?.status!=='failed')
const offerNote=computed(()=>{
 const {item,turns}=suggestion.value
 return item?.id==='contract-offers'&&turns===props.turns?offerAdvanceNote(item as OfferMilestone):''
})
const review=computed(()=>turnReview(props.game.currentTurn,props.turns,props.command))
const forecast=computed(()=>review.value.forecast)
const totalExpensesCents=computed(()=>forecast.value?(props.command?.plannedExpensesCents??0)+forecast.value.obligationsCents:null)
const today=computed(()=>new Date(props.game.date))
const timeAt=(turn:number)=>campaignTimeAt(props.game.date,props.game.currentTurn,turn,props.game.dailyFromTurn)
const dateAt=(turn:number)=>formatCampaignTurn(props.game,turn)
function eventTiming(item:AgendaItem,absolute=false){
 if(!absolute)return item.requiresAction?'Prazo':''
 const date=dateAt(item.dueTurn)
 if(item.requiresAction)return 'Até '+date
 if(item.id.startsWith('mission-')||item.id.startsWith('activity-'))return 'Previsto para '+date
 return date
}
const agendaDays=computed(()=>{
 const days=new Map<number,{title:string;items:AgendaItem[]}>()
 for(const item of [...upcoming.value].sort((a,b)=>a.dueTurn-b.dueTurn)){
  const date=timeAt(item.dueTurn)
  const offset=campaignDayOffset(date,today.value)
  let day=days.get(offset)
  if(!day){
   const title=offset===0?'Hoje':offset===1?'Amanhã':Number.isFinite(offset)?campaignDay(date):'Data indisponível'
   day={title,items:[]}
   days.set(offset,day)
  }
  day.items.push(item)
 }
 return [...days.values()]
})
const blocked=computed(()=>props.busy||props.locked||(!props.pending&&props.result?.status!=='failed'&&!!props.command?.planningError))
function requestAdvance(){
 if(blocked.value)return
 if(props.result?.status==='failed'){emit('resume');return}
 agendaOpen.value=false
 emit('advance')
}
function openItem(item:AgendaItem){agendaOpen.value=false;emit('open-item',item)}
const monthTurns=computed(()=>daysToSameDayNextMonth(today.value))
const fixedDurations=computed(()=>[1,rules.turnsPerWeek,monthTurns.value])
const turnOptions=computed(()=>[...new Set([...fixedDurations.value,suggestion.value.turns,props.turns])].sort((a,b)=>a-b))
function setTurns(event:Event){emit('update:turns',Number((event.target as HTMLSelectElement).value))}
function turnLabel(turns:number){
 if(turns===suggestion.value.turns&&suggestion.value.item)return campaignDuration(turns)+' · próximo compromisso'
 if(turns===monthTurns.value)return '1 mês · '+campaignDuration(turns)
 return campaignDuration(turns)
}
const advanceReason=computed(()=>{
 const next=suggestion.value
 if(next.turns!==props.turns||!next.item?.title)return ''
 if(next.item.kind==='hire')return 'Confirmar contratação · '+next.item.title.replace(/^Contratar\s+/,'')
 if(!showFinancialEvents.value&&next.item.tab==='finance')return ''
 if(next.beforeDeadline)return 'Você terá '+campaignDuration(1)+' para agir · '+next.item.title
 if(next.item.requiresAction)return 'Prazo para agir · '+next.item.title
 return 'Próximo compromisso · '+next.item.title
})
const advanceReasonIcon=computed(()=>{
 const item=suggestion.value.item
 return item?.tab==='finance'&&!showFinancialEvents.value?undefined:item?.labelIcon
})
watch(()=>[props.game.id,props.game.currentTurn,props.game.stateVersion,suggestion.value.turns],()=>{
 if(!props.pending&&!props.busy)emit('update:turns',suggestion.value.turns)
},{immediate:true})
watch(()=>props.busy,busy=>{if(!busy&&!props.pending)emit('update:turns',suggestion.value.turns)})
</script>
<template>
<section class="turn-dock" aria-label="Planejamento e avanço do tempo">
 <div class="turn-dock-inner">
  <div v-if="!busy&&!pending&&!error&&result?.reason==='critical_decision'&&hasInterruptedDecision" class="dock-interruption">
   <p role="status">Avanço interrompido por uma decisão.</p>
   <button type="button" class="secondary action-block" :disabled="busy||locked" @click="emit('open-decision')">Ver decisão</button>
  </div>
  <p v-else-if="!busy&&!pending&&!error&&result?.status==='interrupted'" class="dock-result" role="status">Avanço interrompido após {{formatCampaignInterval(game,result.currentTurn-result.processedTurns,result.currentTurn)}}.</p>
  <p v-if="error||command?.planningError" class="dock-error" role="alert">{{error||command.planningError}}</p>
  <p v-else-if="!busy&&!pending&&result?.status==='failed'" class="dock-error" role="alert">O avanço falhou. Retome o lote para continuar.</p>
  <div class="dock-row action-row">
   <button type="button" class="secondary dock-agenda" aria-haspopup="dialog" :aria-expanded="agendaOpen" @click="agendaOpen=true">
    Agenda <NavigationBadge v-if="agendaNeedsAttention" status="attention" class="dock-agenda-indicator" />
   </button>
   <button type="button" :class="[secondaryAdvance?'secondary':'primary','dock-advance']" :disabled="blocked" @click="requestAdvance">
    <span>{{busy?'Processando…':locked?'Ordem pendente':result?.status==='failed'?'Retomar lote':pending?'Consultar avanço':'Avançar '+campaignDuration(turns)}}</span>
    <small v-if="!busy&&!locked&&!pending&&result?.status!=='failed'">Até {{dateAt(game.currentTurn+turns)}}<template v-if="offerNote"> · {{offerNote}}</template></small>
   </button>
  </div>
 </div>
 <FocusDialog v-if="agendaOpen" title="Agenda" :error="error" @close="agendaOpen=false">
  <div class="agenda-screen">
   <section v-if="deadlines.length" class="order-group requires-action">
    <h3>Requer ação · {{deadlines.length}}</h3>
    <button v-for="item in deadlines" :key="item.id" class="agenda-link" :disabled="busy||locked" @click="openItem(item)">
     <span><GameLabel v-bind="item.labelIcon" :label="item.title" /></span><strong>{{eventTiming(item,true)}}</strong>
    </button>
   </section>
   <section v-if="orders.length" class="order-group">
    <h3>Ações agendadas · {{orders.length}}</h3>
    <article v-for="order in orders" :key="order.id" class="queued-order">
     <div>
      <strong><GameLabel v-bind="order.labelIcon" :label="order.title" /></strong>
      <small>{{order.costCents>0?money(order.costCents)+' ao avançar o tempo':order.costCents<0?money(-order.costCents)+' de saldo líquido previsto':'Sem custo imediato'}}</small>
      <small v-if="order.previewText">{{order.previewText}}</small>
     </div>
     <button class="secondary action-block" :disabled="busy||locked||pending" :aria-label="'Remover ordem: '+order.title" @click="emit('cancel',order.id)">Remover</button>
    </article>
   </section>
   <section class="agenda-settings" aria-label="Avanço do tempo">
  <label class="personnel-label">Período
   <select :value="turns" :disabled="busy||locked||pending||result?.status==='failed'" @change="setTurns">
    <option v-for="n in turnOptions" :key="n" :value="n">{{turnLabel(n)}}</option>
   </select>
  </label>
    <p v-if="advanceReason&&!pending&&result?.status!=='failed'" class="agenda-help"><GameLabel v-bind="advanceReasonIcon" :label="advanceReason" /></p>
    <label class="check"><input type="checkbox" :checked="stop" :disabled="busy||locked||pending" @change="emit('update:stop',($event.target as HTMLInputElement).checked)"> Interromper em ocorrência importante de missão</label>
   </section>
   <section class="review-overview" aria-label="Previsão do avanço">
    <p v-if="totalExpensesCents!==null">Gastos previstos · <strong>{{money(totalExpensesCents)}}</strong></p>
    <p v-if="forecast" :class="{'review-warning':forecast.cashAfterObligationsCents<0}">Saldo previsto ao final · <strong>{{money(forecast.cashAfterObligationsCents)}}</strong></p>
    <p class="form-hint">As ações podem ser removidas antes de avançar. Após o avanço, não é possível desfazê-las.</p>
    <p v-if="forecast" class="form-hint">A previsão exclui receitas futuras de missões e serviços automáticos do Depósito e da Garagem.</p>
   </section>
   <section class="order-group">
    <div class="agenda-heading">
     <h3>Próximos compromissos</h3>
     <div class="agenda-views action-row" role="group" aria-label="Visualização da agenda">
      <button type="button" class="secondary" :aria-pressed="agendaView==='list'" @click="agendaView='list'">Lista</button>
      <button type="button" class="secondary" :aria-pressed="agendaView==='week'" @click="agendaView='week'">Semana</button>
     </div>
    </div>
    <label class="check agenda-finance"><input type="checkbox" :checked="showFinancialEvents" @change="setShowFinancialEvents(($event.target as HTMLInputElement).checked)"> Exibir eventos financeiros</label>
    <AgendaWeek v-if="agendaView==='week'" :game="game" :items="agenda" v-slot="{items}">
     <button v-for="item in items" :key="item.id" class="agenda-link" :disabled="busy||locked" @click="openItem(item)">
      <span><GameLabel v-bind="item.labelIcon" :label="item.title" /></span><strong v-if="item.requiresAction" class="review-warning">{{eventTiming(item)}}</strong>
     </button>
    </AgendaWeek>
    <template v-else>
     <p v-if="!upcoming.length" class="agenda-empty">Nenhum outro compromisso visível.</p>
     <div v-for="day in agendaDays" :key="day.title" class="agenda-day">
      <h4>{{day.title}}</h4>
      <button v-for="item in day.items" :key="item.id" class="agenda-link" :disabled="busy||locked" @click="openItem(item)">
       <span><GameLabel v-bind="item.labelIcon" :label="item.title" /></span>
      </button>
     </div>
    </template>
   </section>
  </div>
 </FocusDialog>

</section>
</template>

<style scoped>
.turn-dock{padding-top:6px;padding-bottom:6px}
.dock-row{display:flex;align-items:stretch;justify-content:space-between;gap:var(--space-2)}
.dock-row .primary{min-width:0;min-height:48px;padding:8px 12px}
.dock-advance{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.dock-advance small{font-size:var(--text-caption);font-weight:400}
.dock-result{margin:0 0 4px;color:var(--command-accent);font-size:var(--text-caption)}
.dock-agenda{position:relative;display:flex;align-items:center;justify-content:center;white-space:nowrap}
.dock-agenda-indicator{position:absolute;inset:3px 3px auto auto;pointer-events:none}
.agenda-screen{display:grid;gap:var(--space-4)}
.agenda-screen .order-group{margin:0}
.agenda-screen .order-group h3{font-size:var(--text-subtitle)}
.agenda-screen .agenda-link,.agenda-views .secondary{min-height:44px}
.agenda-screen .requires-action .agenda-link strong,.review-deadlines .agenda-link strong{color:var(--command-warning)}
.agenda-settings,.review-detail{border-bottom:1px solid var(--command-line);padding:var(--space-2) 0}
.agenda-settings summary,.review-detail summary{display:list-item;min-height:44px;padding:10px 0;cursor:pointer}
.agenda-settings .personnel-label{margin-bottom:var(--space-2)}
.agenda-review{margin-bottom:var(--space-2)}
.agenda-finance{margin-top:var(--space-2)}
.review-detail .form-hint{margin-bottom:var(--space-2)}
.review-overview p+p{margin-top:var(--space-1)}
.agenda-heading {
 display: flex;
 align-items: center;
 justify-content: space-between;
 flex-wrap: wrap;
 gap: .35rem .75rem;
}
.agenda-views {
 display: flex;
 gap: .25rem;
}
.agenda-views .secondary {
 padding: .35rem .55rem;
 font-size: var(--text-caption);
}
.agenda-views [aria-pressed="true"] {
 background: var(--command-raised);
 border-color: var(--command-info);
}
@media(max-width:640px){.agenda-views{width:100%}}
.dock-interruption {
 display: flex;
 flex-wrap: wrap;
 align-items: center;
 justify-content: space-between;
 gap: .5rem;
}
.dock-interruption p {
 margin: 0;
}
.agenda-day h4 {
 margin: .65rem 0 .2rem;
 font-size: var(--text-caption);
}
.agenda-link > strong.review-warning {
 color: #e9ac64;
}
@media (max-width:999px) {
 .dock-row .primary{font-size:var(--text-body)}
 .dock-agenda{padding-inline:12px}
}
</style>
