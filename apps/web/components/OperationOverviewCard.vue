<script setup lang="ts">
import MissionThumbnail from './MissionThumbnail.vue'
import MetricBar from './MetricBar.vue'
import StateBadge from './StateBadge.vue'

defineProps<{
 title:string
 missionType?:string|null
 regionId?:string|null
 status:string
 statusLabel:string
 timingLabel?:string
 timingValue?:string
 completedStages:number
 totalStages:number
 operatorCount:number
 kitCount?:number
 vehicleCount?:number
 archived?:boolean
 ended?:boolean
}>()
defineEmits<{open:[]}>()
</script>

<template>
 <article class="operation-overview visual-panel visual-focus" :class="{'operation-archive':archived}" data-action-card tabindex="-1">
  <header class="operation-overview-header">
   <MissionThumbnail :region-id="regionId" :type="missionType" />
   <div class="operation-overview-identity">
    <StateBadge :status="status" :label="statusLabel" />
    <h3>{{title}}<slot name="news" /></h3>
   </div>
  </header>
  <div class="operation-overview-body">
   <div v-if="timingLabel&&timingValue" class="operation-overview-timing">
    <span>{{timingLabel}}</span><strong>{{timingValue}}</strong>
   </div>
   <MetricBar label="Etapas concluídas" :value="completedStages" :maximum="totalStages"
    :display-value="completedStages+'/'+totalStages" :tone="status==='failed'?'danger':status==='awaiting_decision'?'warning':'normal'" />
   <dl class="operation-overview-resources">
    <div><dt>Operadores</dt><dd>{{operatorCount}}</dd></div>
    <div v-if="kitCount!==undefined"><dt>Kits</dt><dd>{{kitCount}}</dd></div>
    <div v-if="vehicleCount!==undefined"><dt>Veículos próprios</dt><dd>{{vehicleCount}}</dd></div>
   </dl>
   <slot name="urgent" />
   <button type="button" class="primary action-block" @click="$emit('open')">{{ended?'Consultar resultado':'Consultar operação'}}</button>
  </div>
  <slot name="dialog" />
 </article>
</template>

<style scoped>
.operation-overview{min-width:0;overflow:hidden}
.operation-overview-header{position:relative;display:grid;isolation:isolate;min-width:0}
.operation-overview-header>.mission-thumbnail{grid-area:1/1;aspect-ratio:16/7;min-height:110px;max-height:210px}
.operation-overview-header::after{content:"";grid-area:1/1;z-index:1;pointer-events:none;background:linear-gradient(180deg,transparent 5%,color-mix(in srgb,var(--command-bg) 76%,transparent) 64%,var(--command-bg))}
.operation-overview-identity{grid-area:1/1;align-self:end;z-index:2;padding:var(--space-3);min-width:0;display:grid;gap:var(--space-1);justify-items:start;overflow-wrap:anywhere}
.operation-overview-identity h3{margin:0;font-size:var(--text-section);line-height:var(--line-heading);color:var(--color-text);text-shadow:0 1px 3px var(--command-bg)}
.operation-overview-identity :deep(.state-badge){padding:var(--space-1) var(--space-2);white-space:normal}
.operation-overview-body{display:grid;gap:var(--space-3);min-width:0;padding:var(--space-3)}
.operation-overview-timing{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:var(--space-1) var(--space-2);overflow-wrap:anywhere}
.operation-overview-timing span,.operation-overview-resources dt{color:var(--color-text-muted);font-size:var(--text-caption)}
.operation-overview-timing strong{font-weight:var(--weight-emphasis)}
.operation-overview-resources{display:flex;flex-wrap:wrap;gap:var(--space-2);margin:0}
.operation-overview-resources>div{flex:1 1 80px;background:var(--command-raised);padding:var(--space-2);min-width:0;overflow-wrap:anywhere}
.operation-overview-resources dd{margin:0;font:700 var(--text-value)/1.1 var(--ui-numeric-font);font-variant-numeric:tabular-nums}
.operation-overview-body>button{min-height:var(--control-touch-size);white-space:normal}
.operation-archive .operation-overview-header{grid-template-columns:minmax(64px,27%) minmax(0,1fr);align-items:center;border-bottom:1px solid var(--command-line)}
.operation-archive .operation-overview-header>.mission-thumbnail{grid-area:auto;aspect-ratio:4/3;align-self:stretch;min-height:0;max-height:none}
.operation-archive .operation-overview-header::after{display:none}
.operation-archive .operation-overview-identity{grid-area:auto;align-self:center}
.operation-archive .operation-overview-identity h3{font-size:var(--text-subtitle);text-shadow:none}
</style>
