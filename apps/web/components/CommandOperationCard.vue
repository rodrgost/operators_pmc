<script setup lang="ts">
import type {CommandOperation} from '../utils/commandOperations'
const props=defineProps<{operation:CommandOperation;currentTurn:number;disabled:boolean}>()
defineEmits<{open:[]}>()
const remaining=computed(()=>Math.max(0,(props.operation.timing?.turn??props.currentTurn)-props.currentTurn))
</script>

<template>
 <button class="command-compact-operation visual-panel visual-focus" :data-tone="operation.tone" type="button" :disabled="disabled" @click="$emit('open')">
  <MissionThumbnail class="command-compact-thumb" :region-id="operation.regionId" :type="operation.type" />
  <span class="command-compact-info">
   <strong class="command-compact-title">{{operation.title}}</strong>
   <StateBadge :status="operation.state??(operation.tone==='decision'?'awaiting_decision':operation.tone==='preparation'?'planned':'active')" :label="operation.status" />
   <span v-if="operation.formation||operation.region" class="command-compact-context">{{[operation.region,operation.formation].filter(Boolean).join(' · ')}}</span>
   <span v-if="operation.timing" class="command-compact-time">
    <GameIcon name="clock" />
    {{remaining?operation.timing.label+' '+formatCampaignDuration(remaining):operation.timing.label.replace(/ em$/,'')+' agora'}}
   </span>
  </span>
 </button>
</template>

<style scoped>
.command-compact-operation{display:grid;grid-template-columns:clamp(76px,29%,124px) minmax(0,1fr);align-items:stretch;gap:0;padding:0;min-height:var(--control-touch-size);width:100%;text-align:left;overflow:hidden;font:inherit;color:var(--color-text);white-space:normal}
.command-compact-operation[data-tone=decision]{border-inline-start:3px solid var(--command-warning)}
.command-compact-operation:not(:disabled):hover{border-color:var(--command-accent)}
.command-compact-thumb{align-self:stretch;min-height:80px}
.command-compact-info{display:grid;align-content:center;justify-items:start;gap:var(--space-1);min-width:0;padding:var(--space-2) var(--space-3);overflow-wrap:anywhere}
.command-compact-title{font-size:var(--text-subtitle);line-height:var(--line-heading)}
.command-compact-info :deep(.state-badge){padding:2px var(--space-1);font-size:var(--text-caption)}
.command-compact-context{font-size:var(--text-caption);color:var(--color-text-muted)}
.command-compact-time{display:flex;align-items:center;gap:var(--space-1);flex-wrap:wrap;font-size:var(--text-body);color:var(--color-text)}
.command-compact-time .game-icon{width:14px;height:14px}
[data-tone=decision] .command-compact-time{color:var(--command-warning)}
</style>
