<script setup lang="ts">
defineProps<{id:string;status?:string;statusLabel?:string}>()
</script>

<template>
 <article :id="id" class="panel resource-card" data-action-card tabindex="-1">
  <div class="resource-card-header" :class="{'has-artwork':$slots.artwork}">
   <div v-if="$slots.artwork" class="resource-card-artwork"><slot name="artwork" /></div>
   <div class="resource-card-identity">
    <slot name="identity" />
    <StateBadge v-if="status&&statusLabel" :status="status" :label="statusLabel" />
   </div>
  </div>
  <div v-if="$slots.indicators" class="resource-card-indicators"><slot name="indicators" /></div>
  <dl v-if="$slots.metrics" class="resource-card-metrics"><slot name="metrics" /></dl>
  <div v-if="$slots.details" class="resource-card-details"><slot name="details" /></div>
  <div v-if="$slots.actions" class="resource-card-actions"><slot name="actions" /></div>
 </article>
</template>

<style scoped>
.resource-card{min-width:0;display:flex;flex-direction:column;gap:var(--space-3);padding:var(--space-3)}
.resource-card:focus-visible{outline:2px solid var(--command-accent);outline-offset:2px}
.resource-card-header{display:grid;min-width:0;gap:var(--space-2)}
.resource-card-header.has-artwork{grid-template-columns:minmax(0,clamp(64px,24%,110px)) minmax(0,1fr);align-items:center}
.resource-card-artwork{min-width:0;border:1px solid var(--command-line)}
.resource-card-identity{display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-1);min-width:0;overflow-wrap:anywhere}
.resource-card-identity :deep(h3){margin:0;font-size:var(--text-subtitle);line-height:var(--line-heading);overflow-wrap:anywhere}
.resource-card-identity :deep(.state-badge){padding:var(--space-1) var(--space-2);white-space:normal}
.resource-card-indicators{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,7.5rem),1fr));gap:var(--space-3);min-width:0}
.resource-card-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);margin:0}
.resource-card-metrics :deep(div){min-width:0;padding:var(--space-2);background:var(--command-raised)}
.resource-card-metrics :deep(dt){color:var(--color-text-muted);font-size:var(--text-caption);line-height:1.3;overflow-wrap:anywhere}
.resource-card-metrics :deep(dd){margin:var(--space-1) 0 0;color:var(--color-text);font-weight:var(--weight-emphasis);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.resource-card-details{color:var(--color-text-muted);font-size:var(--text-caption);line-height:1.4;overflow-wrap:anywhere}
.resource-card-details :deep(p){margin:0;font-size:inherit}
.resource-card-details :deep(p+p){margin-top:var(--space-1)}
.resource-card-details :deep(ul){margin:var(--space-2) 0 0;padding-left:var(--space-4)}
.resource-card-actions{display:flex;flex-direction:column;gap:var(--space-2);margin-top:auto}
.resource-card-details:empty,.resource-card-actions:empty{display:none}
.resource-card-actions :deep(button.action-block){width:100%;min-height:var(--control-touch-size);white-space:normal}
@media(max-width:320px){.resource-card-metrics{grid-template-columns:minmax(0,1fr)}}
</style>
