<script setup lang="ts">
import {firstMissionGuide,type PreparationStep} from '../utils/firstMission'
const props=defineProps<{command:any;employed?:number;concise?:boolean;disabled?:boolean}>()
const emit=defineEmits<{navigate:[destination:string,section?:string];'open-contract':[id:string];'review-orders':[]}>()
const guide=computed(()=>firstMissionGuide(props.command,props.employed))
const sections:Record<string,string>={recruit:'recruitment',kits:'catalog',mission:''}
function openNext(){const next=guide.value?.next;if(!next)return;if('review' in next&&next.review)emit('review-orders');else if('contractId' in next&&next.contractId)emit('open-contract',next.contractId);else emit('navigate',next.tab,next.section)}
function open(step:PreparationStep){emit('navigate',step.tab,sections[step.id]||'')}
</script>
<template>
 <section v-if="guide" :class="['first-mission',{concise}]" aria-label="Roteiro da primeira missão">
  <template v-if="concise">
   <div class="guide-heading"><h2>Primeira missão</h2><span class="tag">{{guide.completed}}/{{guide.total}}</span></div>
   <button class="primary action-block" :disabled="disabled" @click="openNext">{{guide.next.action}}</button>
   <details class="guide-steps">
    <summary>{{guide.next.title}}</summary>
    <p>{{guide.next.description}}</p>
    <ol><li v-for="step in guide.steps" :key="step.id"><button :disabled="disabled" :aria-current="step.id===guide.next.id?'step':undefined" @click="open(step)"><span aria-hidden="true">{{step.done?'✓':'○'}}</span><span>{{step.title}}<small>{{step.done?'Concluído':step.id===guide.next.id?'Próximo passo':'A preparar'}}</small></span></button></li></ol>
   </details>
  </template>
  <template v-else>
   <div class="guide-heading"><div><span class="eyebrow">SEU PRIMEIRO OBJETIVO</span><h2>Sua primeira missão</h2></div><span class="tag">{{guide.completed}} de {{guide.total}}</span></div>
   <progress :value="guide.completed" :max="guide.total" aria-label="Etapas concluídas da preparação" />
   <div class="guide-next"><span class="eyebrow">PRÓXIMO PASSO</span><h3>{{guide.next.title}}</h3><p>{{guide.next.description}}</p><button class="primary action-block" :disabled="disabled" @click="openNext">{{guide.next.action}} →</button></div>
   <details class="guide-steps"><summary>Ver etapas da preparação</summary><ol><li v-for="step in guide.steps" :key="step.id"><button :disabled="disabled" :aria-current="step.id===guide.next.id?'step':undefined" @click="open(step)"><span aria-hidden="true">{{step.done?'✓':'○'}}</span><span>{{step.title}}<small>{{step.done?'Concluído':step.id===guide.next.id?'Próximo passo':'A preparar'}}</small></span><span aria-hidden="true">→</span></button></li></ol></details>
  </template>
 </section>
</template>
<style scoped>
.concise{padding:var(--space-3);margin:0}
.concise .guide-heading h2{margin:0;font-size:var(--text-subtitle)}
.concise>.primary{margin-top:var(--space-2)}
.concise .guide-steps{margin-top:var(--space-2)}
.concise .guide-steps summary{padding-top:10px}
</style>
