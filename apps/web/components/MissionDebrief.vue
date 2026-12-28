<script setup lang="ts">
import {debriefClosing,debriefCrew,debriefHighlight,debriefReason,debriefTone,type DebriefReport} from '../utils/missionDebrief'
const props=defineProps<{gameId:string;mission:any;ledger:any[];operators:any[];remaining:number}>()
const emit=defineEmits<{next:[];report:[id:string]}>()
const fullReports=ref<DebriefReport[]|null>(null)
const loading=ref(true)
const reports=computed<DebriefReport[]>(()=>fullReports.value??props.mission.recentReports??[])
const closing=computed(()=>debriefClosing(reports.value))
const tone=computed(()=>closing.value?debriefTone(closing.value):'warning')
const cash=computed(()=>missionCashImpact(props.mission.id,props.ledger))
// Reason, injuries and highlight need every stage, not only the recent ones.
const reason=computed(()=>fullReports.value?debriefReason(fullReports.value):'')
const highlight=computed(()=>fullReports.value&&closing.value?.outcome==='completed'?debriefHighlight(fullReports.value):null)
const crew=computed(()=>debriefCrew(reports.value).map(operator=>({
 ...operator,profile:props.operators.find(person=>person.id===operator.operatorId),
})))
const highlighted=computed(()=>crew.value.find(operator=>operator.name===highlight.value?.name))
const money=(cents:number,signed=false)=>new Intl.NumberFormat('pt-BR',{
 style:'currency',currency:'USD',maximumFractionDigits:0,signDisplay:signed?'exceptZero':'auto',
}).format(cents/100)
const reputationBefore=computed(()=>(closing.value?.reputationAfter??0)-(closing.value?.reputationDelta??0))

onMounted(async()=>{
 try{
  fullReports.value=await $fetch<DebriefReport[]>('/api/v1/games/'+props.gameId+'/missions/'+props.mission.id+'/reports?limit=100')
 }catch{
  // The closing figures are already loaded; the full report stays available in the history.
 }finally{loading.value=false}
})
</script>

<template>
 <FocusDialog title="Fim da missão" class="mission-debrief" @close="emit('next')">
  <header class="debrief-hero" :class="'debrief-'+tone">
   <MissionThumbnail :region-id="mission.regionId" :type="mission.contractType" />
   <div class="debrief-verdict">
    <h3>{{closing?.title??'Missão encerrada'}}</h3>
    <p>{{mission.contractTitle}}</p>
   </div>
  </header>

  <dl v-if="closing" class="debrief-figures">
   <div>
    <dt>Pagamento</dt>
    <dd>{{money(closing.totalPaidCents??mission.paidCents)}}</dd>
    <dd v-if="cash" class="debrief-detail" :class="{credit:cash.netCents>0,debit:cash.netCents<0}">{{money(cash.netCents,true)}} no caixa, após a mobilização</dd>
   </div>
   <div v-if="closing.reputationAfter!==undefined">
    <dt>Reputação</dt>
    <dd>{{reputationBefore}} <span aria-hidden="true">→</span><span class="sr-only"> para </span> {{closing.reputationAfter}}</dd>
    <dd class="debrief-detail" :class="{credit:closing.reputationDelta!>0,debit:closing.reputationDelta!<0}">{{closing.reputationDelta!>0?'+':''}}{{closing.reputationDelta}} nesta missão</dd>
   </div>
  </dl>

  <section v-if="highlight&&highlighted" class="debrief-highlight">
   <OperatorPortrait v-if="highlighted.profile" :name="highlighted.name" :specialization="highlighted.profile.specialization" :gender="highlighted.profile.gender" :portrait-variant="highlighted.profile.portraitVariant" />
   <div>
    <span class="eyebrow">Destaque da missão</span>
    <strong>{{highlight.name}}</strong>
    <p>Melhor da equipe em {{highlight.best}} de {{highlight.checks}} avaliações de habilidade.</p>
   </div>
  </section>

  <section v-if="crew.length" class="debrief-crew">
   <h4>Equipe</h4>
   <ul>
    <li v-for="operator in crew" :key="operator.operatorId">
     <OperatorPortrait v-if="operator.profile" :name="operator.name" :specialization="operator.profile.specialization" :gender="operator.profile.gender" :portrait-variant="operator.profile.portraitVariant" />
     <div>
      <strong>{{operator.name}}</strong>
      <span v-if="operator.promoted" class="debrief-promotion">Subiu para o nível {{operator.level}}</span>
      <OperatorRank v-if="operator.level" :level="operator.level" :xp="operator.xp" :show-badge="false" show-xp />
      <span v-if="operator.injury" class="debit">{{operator.injury}} · saúde {{operator.health}}</span>
     </div>
     <strong v-if="operator.xpGained!==undefined" class="debrief-xp">+{{operator.xpGained}} XP</strong>
    </li>
   </ul>
  </section>

  <p v-if="loading" role="status" class="debrief-reason">Carregando o relatório…</p>
  <p v-else-if="reason" class="debrief-reason">{{reason}}</p>

  <template #footer>
   <div class="debrief-actions">
    <button type="button" class="secondary" @click="emit('report',mission.id)">Ver relatório</button>
    <button type="button" class="primary" @click="emit('next')">{{remaining?'Próximo resultado ('+remaining+')':'Continuar'}}</button>
   </div>
  </template>
 </FocusDialog>
</template>

<style scoped>
.debrief-hero{--debrief-color:var(--status-attention-text);position:relative;height:auto;padding:0;display:grid;align-items:end;min-height:clamp(120px,24dvh,200px);border-bottom:3px solid var(--debrief-color);overflow:hidden}
.debrief-success{--debrief-color:var(--status-ready-text)}
.debrief-danger{--debrief-color:var(--status-danger-text)}
.debrief-hero>.mission-thumbnail{position:absolute;inset:0}
.debrief-verdict{position:relative;width:100%;padding:var(--space-8) var(--space-3) var(--space-2);background:linear-gradient(transparent,rgb(10 14 12 / 88%) 55%)}
.debrief-verdict h3{margin:0;color:var(--debrief-color);font-size:var(--text-title);line-height:var(--line-heading)}
.debrief-verdict p{margin:0;overflow-wrap:anywhere}
.debrief-figures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);margin:var(--space-3) 0}
.debrief-figures>div{padding:var(--space-2) var(--space-3);background:var(--command-raised)}
.debrief-figures dt,.debrief-detail{color:var(--color-text-muted);font-size:var(--text-caption)}
.debrief-figures dd{margin:0;font:700 var(--text-value)/1.2 var(--ui-numeric-font)}
.debrief-figures .debrief-detail{font:400 var(--text-caption)/var(--line-heading) var(--ui-font)}
.debrief-figures .credit{color:var(--command-accent)}
.debrief-figures .debit,.debrief-crew .debit{color:var(--command-danger)}
.debrief-highlight{display:flex;align-items:center;gap:var(--space-3);margin-bottom:var(--space-3);padding:var(--space-3);border:1px solid var(--color-highlight)}
.debrief-highlight .eyebrow{display:block;color:var(--color-highlight)}
.debrief-highlight strong{font-size:var(--text-subtitle)}
.debrief-highlight p{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}
.debrief-crew h4{margin:0 0 var(--space-1);font-size:var(--text-subtitle)}
.debrief-crew ul{list-style:none;margin:0;padding:0}
.debrief-crew li{display:flex;align-items:center;gap:var(--space-3);padding:var(--space-2) 0;border-top:1px solid var(--command-line)}
.debrief-crew li>div:not(.operator-portrait){display:grid;flex:1;min-width:0;gap:2px;font-size:var(--text-caption);overflow-wrap:anywhere}
.debrief-crew li>div>strong{font-size:var(--text-body)}
.debrief-crew :deep(.operator-portrait){width:44px;height:50px;flex:none}
.debrief-highlight :deep(.operator-portrait){width:64px;height:72px;flex:none}
.debrief-promotion{color:var(--color-highlight);font-weight:700}
.debrief-xp{color:var(--command-accent);white-space:nowrap}
.debrief-reason{margin:var(--space-3) 0 0;color:var(--color-text-muted)}
.debrief-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2)}
.debrief-actions button{min-height:var(--control-touch-size);white-space:normal}
@media(prefers-reduced-motion:no-preference){
 .debrief-verdict h3{animation:debrief-verdict .35s ease-out both}
 .debrief-figures,.debrief-highlight,.debrief-crew{animation:debrief-rise .35s ease-out .15s both}
 .debrief-highlight{animation-delay:0s}
}
@keyframes debrief-verdict{from{opacity:0;transform:scale(1.15)}}
@keyframes debrief-rise{from{opacity:0;transform:translateY(12px)}}
</style>
