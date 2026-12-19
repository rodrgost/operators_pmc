<script setup lang="ts">
import type {MobilizationRow} from '../utils/commandMobilization'
defineProps<{rows:MobilizationRow[];disabled?:boolean}>()
const emit=defineEmits<{navigate:[tab:string,section:string]}>()
</script>
<template>
 <section class="mobilization" aria-labelledby="mobilization-title">
  <h2 id="mobilization-title">Capacidade de mobilização</h2>
  <div class="mobilization-list">
   <button v-for="row in rows" :key="row.id" type="button" class="mobilization-row visual-panel visual-focus" :disabled="disabled" @click="emit('navigate',row.tab,row.section)">
    <span class="mobilization-category"><GameIcon :name="row.icon" /><strong>{{row.title}}</strong></span>
    <span class="mobilization-content">
     <CapacityBar v-if="row.total" label="Mobilizáveis" :value="row.clear+row.caution" :maximum="row.total" :tone="row.clear+row.caution===0?'danger':row.caution?'warning':'normal'" />
     <span v-else class="mobilization-other">{{row.id==='operators'?'Nenhum operador contratado':'Nenhum recurso adquirido'}}</span>
     <span v-if="row.total" class="mobilization-breakdown"><span>{{row.clear}} {{row.clearLabel}}</span><span v-if="row.caution" class="mobilization-caution">{{row.caution}} com ressalvas</span></span>
     <span v-if="row.blocked||row.occupied||row.reserved" class="mobilization-other"><span v-if="row.blocked">{{row.blocked}} sem condições</span><span v-if="row.occupied">{{row.occupied}} em operação</span><span v-if="row.reserved">{{row.reserved}} com envio agendado</span></span>
     <span v-if="row.pendingHires" class="mobilization-other">{{row.pendingHires}} {{row.pendingHires===1?'contratação agendada':'contratações agendadas'}}<template v-if="row.pendingHiresReserved"> · {{row.pendingHiresReserved}} com envio agendado</template></span>
    </span>
   </button>
  </div>
  <details v-if="rows.some(row=>row.reasons.length)" class="mobilization-details">
   <summary>Motivos das restrições e ressalvas</summary>
   <p v-for="row in rows.filter(row=>row.reasons.length)" :key="row.id"><strong>{{row.title}}:</strong> {{row.reasons.join(' · ')}}</p>
   <small>Os motivos podem se referir ao mesmo recurso. Confira os requisitos ao preparar a missão.</small>
  </details>
 </section>
</template>
<style scoped>
.mobilization{margin:var(--space-3) var(--command-content-inset,16px) var(--space-4);min-width:0}
.mobilization h2{font-size:var(--text-section);line-height:var(--line-heading);margin:0 0 var(--space-2)}
.mobilization-list{display:grid;gap:var(--space-2)}
.mobilization-row{display:grid;grid-template-columns:5rem minmax(0,1fr);gap:var(--space-3);width:100%;text-align:left;font:inherit;color:inherit;padding:var(--space-3);min-height:var(--control-touch-size);align-items:center;white-space:normal}
.mobilization-category{display:grid;gap:var(--space-1);align-content:center;justify-items:start;color:var(--color-text);overflow-wrap:anywhere}
.mobilization-category .game-icon{width:1.5rem;height:1.5rem;color:var(--command-accent)}
.mobilization-category strong{font-size:var(--text-body);font-weight:var(--weight-emphasis)}
.mobilization-content{display:grid;gap:var(--space-1);min-width:0;font-size:var(--text-body);overflow-wrap:anywhere}
.mobilization-breakdown,.mobilization-other{display:flex;flex-wrap:wrap;gap:var(--space-1) var(--space-2);font-size:var(--text-caption)}
.mobilization-breakdown{color:var(--color-text)}
.mobilization-caution{color:var(--command-warning)}
.mobilization-other,.mobilization-details small{color:var(--color-text-muted)}
.mobilization-details{margin-top:var(--space-2);border-block-start:1px solid var(--command-line);font-size:var(--text-caption)}
.mobilization-details summary{cursor:pointer;min-height:var(--control-compact-size);padding:var(--space-2) 0;color:var(--command-accent)}
.mobilization-details p{margin:0 0 var(--space-2);overflow-wrap:anywhere}
@media(max-width:340px){.mobilization-row{grid-template-columns:4rem minmax(0,1fr);gap:var(--space-2);padding:var(--space-2)}}
</style>
