<script setup lang="ts">
import {maximumOperatorLevel,operatorXpTargets} from '../utils/operatorRank'

const props=withDefaults(defineProps<{level:number;xp?:number;showXp?:boolean;showBadge?:boolean}>(),{showBadge:true})
const ranks=['Recruta','Experiente','Veterano','Elite']
const number=new Intl.NumberFormat('pt-BR')
const rankLevel=computed(()=>Math.min(props.level,maximumOperatorLevel))
const rank=computed(()=>ranks[rankLevel.value-1])
const target=computed(()=>operatorXpTargets[rankLevel.value-1])
</script>

<template>
 <span class="operator-rank" :data-operator-level="rankLevel">
  <span v-if="showBadge" class="rank-badge">Nível {{rankLevel}} · {{rank}}</span>
  <span v-if="showXp" class="rank-progress">
   <template v-if="target">
    <span>XP {{number.format(xp??0)}} / {{number.format(target)}}</span>
    <progress :value="xp??0" :max="target" aria-label="Progresso de XP" />
   </template>
   <span v-else>Nível máximo</span>
  </span>
 </span>
</template>

<style scoped>
.operator-rank{display:inline-flex;align-items:center;flex-wrap:wrap;gap:.25rem .55rem;font-size:var(--text-caption)}
.rank-badge{color:var(--operator-rank-color);border:1px solid currentColor;border-radius:0;padding:.08rem .35rem;font-weight:650}
.rank-progress{display:inline-flex;align-items:center;flex-wrap:wrap;gap:.3rem;color:#b6c9d1;font-variant-numeric:tabular-nums}
.rank-progress progress{width:3rem;height:.4rem;accent-color:var(--operator-rank-color)}
</style>
