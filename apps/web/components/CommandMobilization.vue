<script setup lang="ts">
import type {MobilizationRow} from '../utils/commandMobilization'
defineProps<{rows:MobilizationRow[];disabled?:boolean}>()
const emit=defineEmits<{navigate:[tab:string,section:string]}>()
</script>
<template>
 <section class="mobilization" aria-labelledby="mobilization-title">
  <h2 id="mobilization-title">Capacidade de mobilização</h2>
  <p class="mobilization-help">Condições atuais. Confira os requisitos ao preparar a missão.</p>
  <button v-for="row in rows" :key="row.id" type="button" class="mobilization-row" :disabled="disabled" @click="emit('navigate',row.tab,row.section)">
   <span class="mobilization-category"><GameIcon :name="row.icon" /><strong>{{row.title}}</strong><small>Total: {{row.total}}</small></span>
   <span class="mobilization-content">
    <strong v-if="row.total" class="mobilization-count" :class="{'mobilization-count--empty':!row.clear}">{{row.clear}} {{row.clearLabel}}</strong>
    <strong v-else class="mobilization-count mobilization-count--empty mobilization-count--none">{{row.id==='operators'?'Nenhum operador contratado':'Nenhum recurso adquirido'}}</strong>
    <span v-if="row.caution" class="mobilization-caution">{{row.caution}} {{row.caution===1?'mobilizável com ressalvas':'mobilizáveis com ressalvas'}}</span>
    <span v-if="row.blocked||row.occupied||row.reserved" class="mobilization-other"><span v-if="row.blocked">{{row.blocked}} sem condições</span><span v-if="row.occupied">{{row.occupied}} em operação</span><span v-if="row.reserved">{{row.reserved}} com envio agendado</span></span>
    <span v-if="row.pendingHires" class="mobilization-other">{{row.pendingHires}} {{row.pendingHires===1?'contratação agendada':'contratações agendadas'}}<template v-if="row.pendingHiresReserved"> · {{row.pendingHiresReserved}} com envio agendado</template></span>
    <span v-if="row.reasons.length" class="mobilization-reasons">{{row.reasons.join(' · ')}}</span>
   </span>
   <span class="mobilization-open">Ver</span>
  </button>
  <p v-if="rows.some(row=>row.reasons.length)" class="mobilization-help">Os motivos podem se referir ao mesmo recurso.</p>
 </section>
</template>
<style scoped>
.mobilization{margin:.5rem var(--command-content-inset,16px) .75rem}
.mobilization h2{font-size:var(--text-subtitle);line-height:1.3;margin:.9rem 0 .25rem}
.mobilization-help{font-size:var(--text-caption);line-height:1.5;opacity:.75;margin:.25rem 0 .65rem}
.mobilization-row{display:grid;grid-template-columns:5.5rem minmax(0,1fr) auto;gap:.75rem;width:100%;text-align:left;font:inherit;background:transparent;color:inherit;border:0;border-radius:0;padding:.9rem 0;min-height:5.5rem;align-items:center;box-shadow:none}
.mobilization-row + .mobilization-row{border-top:1px solid var(--command-line,#4a5047)}
.mobilization-category{display:grid;gap:.1rem;align-content:center;color:var(--muted,#bdc0a4)}
.mobilization-category .game-icon{width:1.65rem;height:1.65rem;margin-bottom:.15rem}
.mobilization-category strong{font-size:var(--text-body);font-weight:600}
.mobilization-category small{font-size:var(--text-caption);line-height:1.5}
.mobilization-content{display:grid;gap:.3rem;min-width:0;font-size:var(--text-body);line-height:1.5;overflow-wrap:anywhere}
.mobilization-count{color:#b4d58b;font-size:var(--text-body);font-weight:600}
.mobilization-count--empty{color:inherit}
.mobilization-count--none{font-weight:400}
.mobilization-caution,.mobilization-reasons{color:#e4bf73}
.mobilization-other{display:flex;flex-wrap:wrap;gap:.15rem .6rem;color:#bac5cf}
.mobilization-reasons{font-size:var(--text-caption);line-height:1.5}
.mobilization-open{font-size:var(--text-body);color:var(--muted,#bdc0a4)}
.mobilization-row:focus-visible{outline:2px solid #e4bf73;outline-offset:2px}
@media(max-width:360px){.mobilization-row{grid-template-columns:4.7rem minmax(0,1fr);gap:.5rem}.mobilization-open{display:none}}
</style>
