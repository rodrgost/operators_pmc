<script setup lang="ts">
import ResourceArtwork from './ResourceArtwork.vue'
import LevelIndicator from './LevelIndicator.vue'

withDefaults(defineProps<{
  name: string
  level: number
  maximumLevel?: number
  artwork?: string
  icon?: string
  status?: string
  headingId?: string
}>(), { maximumLevel: 5, icon: 'headquarters' })
</script>

<template>
  <header class="hq-facility-header">
    <ResourceArtwork :src="artwork" :icon="icon" :locked="level===0" eager />
    <div class="hq-header-content">
      <h2 :id="headingId" tabindex="-1">{{ name }}</h2>
      <LevelIndicator :level="level" :maximum="maximumLevel" />
      <p v-if="level===0">Ainda não instalada</p>
      <p v-if="status" class="hq-header-status">{{ status }}</p>
    </div>
  </header>
</template>

<style scoped>
.hq-facility-header{position:relative;min-width:0;isolation:isolate;background:var(--command-surface);border-radius:var(--radius-panel);overflow:hidden}
.hq-facility-header>.hq-artwork{aspect-ratio:16/7}
.hq-header-content{position:relative;display:grid;gap:var(--space-2);padding:var(--space-3);margin-top:-2rem;background:linear-gradient(180deg,transparent,var(--command-surface) 2rem)}
.hq-header-content h2{font-size:var(--text-title);line-height:var(--line-heading);margin:0;overflow-wrap:anywhere;color:var(--color-text)}
.hq-header-content p{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}
.hq-header-content .hq-header-status{color:var(--command-warning)}
</style>
