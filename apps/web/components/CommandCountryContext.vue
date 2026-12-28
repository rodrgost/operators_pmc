<script setup lang="ts">
import type {CommandMapCounts} from '../utils/commandMapSummary'
import {situationAdvice,type CountrySituation} from '../utils/countrySituation'
const props=defineProps<{name:string;counts:CommandMapCounts;situation?:CountrySituation;disabled?:boolean}>()
const emit=defineEmits<{close:[];contracts:[];dossier:[]}>()
let pointer:number|null=null,startX=0,startY=0
function down(event:PointerEvent){
 if(props.disabled||event.button!==0||(event.target as Element).closest('button'))return
 pointer=event.pointerId;startX=event.clientX;startY=event.clientY
 ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}
function up(event:PointerEvent){
 if(pointer!==event.pointerId)return
 pointer=null
 if(!props.disabled&&event.clientY-startY>45&&event.clientY-startY>Math.abs(event.clientX-startX)*1.2)emit('close')
}
</script>
<template>
 <section class="country-context" aria-label="Resumo do país" @keydown.esc.stop.prevent="!disabled&&emit('close')">
  <div class="country-context-heading" @pointerdown="down" @pointerup="up" @pointercancel="pointer=null" @lostpointercapture="pointer=null">
   <h2>{{name}}</h2><button type="button" class="country-context-close" aria-label="Fechar resumo do país" :disabled="disabled" @click="emit('close')">×</button>
  </div>
  <p v-if="situation" class="country-context-situation" :class="'country-context-situation--'+situation">{{situationAdvice[situation]}}</p>
  <p>{{counts.available}} {{counts.available===1?'contrato disponível':'contratos disponíveis'}} · {{counts.operations}} {{counts.operations===1?'operação em curso':'operações em curso'}}<template v-if="counts.preparations"> · {{counts.preparations}} em preparação</template></p>
  <div class="country-context-actions"><button type="button" :disabled="disabled" @click="emit('contracts')">Ver contratos</button><button type="button" :disabled="disabled" @click="emit('dossier')">Consultar país</button></div>
 </section>
</template>
<style scoped>
.country-context{padding:0 var(--command-content-inset,var(--space-4)) var(--space-1);border:0;border-bottom:1px solid var(--command-line);background:var(--command-surface);color:inherit}
.country-context-heading{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2);min-height:var(--control-touch-size);touch-action:none}
.country-context-heading h2{min-width:0;overflow-wrap:anywhere;margin:0;font-size:var(--text-subtitle);line-height:1.3}
.country-context button{min-height:var(--control-touch-size);padding:var(--space-2) 0;border:0;background:transparent;color:var(--command-accent);font:inherit;cursor:pointer}
.country-context .country-context-close{min-width:var(--control-touch-size);flex-shrink:0;font-size:1.5rem;color:inherit;margin-right:0}
.country-context p{margin:0;font-size:var(--text-body);line-height:1.5;color:var(--color-text-muted)}
.country-context p.country-context-situation{color:var(--command-warning)}
.country-context p.country-context-situation--conflict{color:var(--command-danger)}
.country-context-actions{display:flex;gap:var(--space-6);flex-wrap:wrap;font-size:var(--text-body)}
.country-context-actions button:first-child{font-weight:700}
.country-context button:disabled{opacity:.5;cursor:default}
</style>
