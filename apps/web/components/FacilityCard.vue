<script setup lang="ts">
import ResourceArtwork from './ResourceArtwork.vue'
import LevelIndicator from './LevelIndicator.vue'
import CapacityBar from './CapacityBar.vue'
import type { CapacityMetric } from '../utils/headquartersPresentation'

withDefaults(defineProps<{
  id: string
  name: string
  level: number
  maximumLevel?: number
  artwork?: string
  icon?: string
  metrics?: CapacityMetric[]
  secondary?: string
  facts?: { label: string; value: string }[]
  status?: string
  disabled?: boolean
}>(), { maximumLevel: 5, icon: 'headquarters', metrics: () => [], facts: () => [], disabled: false })
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <button :id="id" type="button" class="hq-facility-card" data-action-card :disabled="disabled" @click="emit('open')">
    <span class="hq-facility-visual">
      <ResourceArtwork :src="artwork" :icon="icon" :locked="level===0" />
      <span class="hq-facility-name">{{ name }}</span>
    </span>
    <span class="hq-facility-body">
      <LevelIndicator :level="level" :maximum="maximumLevel" />
      <span v-if="level===0" class="hq-facility-note">Ainda não instalada</span>
      <template v-else>
        <CapacityBar v-for="metric in metrics" :key="metric.label" v-bind="metric" />
        <span v-for="fact in facts" :key="fact.label" class="hq-facility-fact">
          <span>{{ fact.label }}</span><strong>{{ fact.value }}</strong>
        </span>
        <span v-if="secondary" class="hq-facility-note">{{ secondary }}</span>
      </template>
      <span v-if="status" class="hq-facility-status">{{ status }}</span>
    </span>
  </button>
</template>

<style scoped>
.hq-facility-card{display:flex;flex-direction:column;min-width:0;width:100%;min-height:var(--control-touch-size);padding:0;overflow:hidden;text-align:left;border:1px solid var(--command-line);border-radius:var(--radius-panel);background:var(--command-surface);color:var(--color-text);font:inherit;white-space:normal;cursor:pointer}
.hq-facility-card:not(:disabled):hover{border-color:var(--command-accent)}
.hq-facility-card:focus-visible{outline:2px solid var(--command-accent);outline-offset:2px}
.hq-facility-card:disabled{opacity:.6;cursor:not-allowed}
.hq-facility-visual{position:relative;display:block;width:100%;isolation:isolate}
.hq-facility-visual::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 15%,color-mix(in srgb,var(--command-bg) 75%,transparent) 72%,var(--command-bg) 100%);pointer-events:none}
.hq-facility-name{position:absolute;z-index:1;bottom:var(--space-2);left:var(--space-2);right:var(--space-2);font-size:var(--text-subtitle);font-weight:var(--weight-emphasis);line-height:var(--line-heading);overflow-wrap:anywhere;text-shadow:0 1px 3px var(--command-bg)}
.hq-facility-body{display:flex;flex:1;flex-direction:column;width:100%;box-sizing:border-box;gap:var(--space-2);padding:var(--space-2);min-width:0}
.hq-facility-note,.hq-facility-status{font-size:var(--text-caption);line-height:1.35;overflow-wrap:anywhere}
.hq-facility-note{color:var(--color-text-muted)}
.hq-facility-fact{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:0 var(--space-2);font-size:var(--text-caption);line-height:1.3;color:var(--color-text-muted);overflow-wrap:anywhere}
.hq-facility-fact strong{color:var(--color-text);font-weight:var(--weight-emphasis);font-variant-numeric:tabular-nums}
.hq-facility-status{margin-top:auto;padding-top:var(--space-1);border-top:1px solid var(--command-line);color:var(--command-warning)}
</style>
