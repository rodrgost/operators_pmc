<script setup lang="ts">
import logisticsRules from '../../../packages/rules/logistics.json' with {type:'json'}
import operationRules from '../../../packages/rules/operations.json' with {type:'json'}
import {missionTypeNames} from '../utils/gameLabels'

const props=defineProps<{category:string;quality:number;weight:number}>()
const rule=computed(()=>logisticsRules.categories.find(category=>category.id===props.category))
const details=computed(()=>{
 const kit=rule.value
 if(!kit)return null

 const {quality}=props
 const stages=kit.stages.map(index=>operationRules.stages[index]).join(' e ')
 const types:readonly string[]=kit.capacityBonus>0?kit.types:operationRules.templates.map(template=>template.type)
 const missions=operationRules.templates.every(template=>types.includes(template.type))
  ?'Todas as missões'
  :types.map(type=>missionTypeNames[type]??type).join(', ')

 if(kit.injuryReduction)return {
  summary:'Reduz o dano de complicações', stages, missions,
  effect:'Redução base de '+new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1}).format(kit.injuryReduction*quality)+' no dano',
 }
 if(kit.fatigueReduction)return {
  summary:'Aumenta a carga e pode reduzir a fadiga', stages, missions,
  effect:'Até +'+quality*logisticsRules.logisticsLoadBonus+' no limite de carga e redução base de '+kit.fatigueReduction*quality+' na fadiga',
 }
 return {
  summary:'Melhora a capacidade da equipe', stages, missions,
  effect:'+'+kit.capacityBonus*quality+' de capacidade base na etapa',
 }
})
</script>

<template>
 <details v-if="details" class="card-details">
  <summary>{{details.summary}} · peso {{weight}}</summary>
  <p><strong>{{details.effect}}</strong></p>
  <p>{{details.missions}} · {{details.stages}}</p>
  <p v-if="rule?.fatigueReduction">O limite de carga vale para toda a missão. As etapas acima indicam quando a fadiga pode diminuir.</p>
  <p>Valores base para um kit em condição plena e com suprimentos completos.</p>
 </details>
</template>
