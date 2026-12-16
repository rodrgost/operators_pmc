<script setup lang="ts">
defineProps<{id:string;status:string;statusLabel:string}>()
</script>

<template>
 <article :id="id" class="panel resource-card" data-action-card tabindex="-1">
  <header class="resource-card-header">
   <slot name="identity" />
   <StateBadge :status="status" :label="statusLabel" />
  </header>
  <dl class="resource-card-metrics"><slot name="metrics" /></dl>
  <div v-if="$slots.details" class="resource-card-details"><slot name="details" /></div>
  <div class="resource-card-actions"><slot name="actions" /></div>
 </article>
</template>

<style scoped>
.resource-card{min-width:0;display:flex;flex-direction:column;gap:var(--space-3)}
.resource-card-header{display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-2);min-width:0}
.resource-card-header :deep(h3){margin:0;font-size:var(--text-subtitle);overflow-wrap:anywhere}
.resource-card-header :deep(.vehicle-header){width:100%;margin:0}
.resource-card-header :deep(.vehicle-identity h4){font-size:var(--text-subtitle)}
.resource-card-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);margin:0}
.resource-card-metrics :deep(div){min-width:0;padding:var(--space-2) var(--space-3);background:var(--command-raised)}
.resource-card-metrics :deep(dt){color:#b4c2c6;font-size:var(--text-caption);line-height:1.3}
.resource-card-metrics :deep(dd){margin:var(--space-1) 0 0;color:#edf2f3;font-weight:600;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.resource-card-details{color:#bccbd2;font-size:var(--text-body);line-height:1.4}
.resource-card-details :deep(p){margin:0}
.resource-card-details :deep(ul){margin:var(--space-2) 0 0;padding-left:var(--space-4)}
.resource-card-actions{display:flex;flex-direction:column;gap:var(--space-2)}
.resource-card-actions :deep(button.action-block){width:100%;min-height:48px}
@media(max-width:320px){.resource-card-metrics{grid-template-columns:minmax(0,1fr)}}
</style>
