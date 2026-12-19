<script setup lang="ts">
import type {CommandOperation} from '../utils/commandOperations'
const props=defineProps<{operation:CommandOperation;currentTurn:number;disabled:boolean}>()
defineEmits<{open:[]}>()
const remaining=computed(()=>Math.max(0,(props.operation.timing?.turn??props.currentTurn)-props.currentTurn))
</script>

<template>
 <button class="command-operation-card command-plate" :data-tone="operation.tone" type="button" :disabled="disabled" @click="$emit('open')">
  <MissionThumbnail class="command-operation-thumb" :region-id="operation.regionId" :type="operation.type" />
  <span class="command-operation-info">
   <strong>{{operation.title}}</strong>
   <span class="command-operation-meta">
    <span v-if="operation.formation||operation.region" class="command-operation-context">{{[operation.formation,operation.region].filter(Boolean).join(' · ')}} · </span>
    <span class="command-operation-status">{{operation.status}}</span>
   </span>
   <span v-if="operation.deputy" class="command-formation-members">Substituto: {{operation.deputy}}</span>
   <span v-if="operation.members?.length" class="command-formation-members">{{operation.members.join(', ')}}</span>
   <span v-if="operation.timing" class="command-operation-time">
    <GameIcon name="clock" />
    {{remaining?operation.timing.label+' '+formatCampaignDuration(remaining):operation.timing.label.replace(/ em$/,'')+' agora'}}
   </span>
  </span>
  <span class="command-operation-arrow" aria-hidden="true">›</span>
 </button>
</template>

<style scoped>
.command-formation-members{display:block;color:var(--muted,#bac5cf);font-size:var(--text-caption);overflow-wrap:anywhere}
</style>
