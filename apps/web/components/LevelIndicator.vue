<script setup lang="ts">
import { computed } from 'vue'
import { levelSegments } from '../utils/headquartersPresentation'

const props = withDefaults(defineProps<{ level: number; maximum?: number }>(), { maximum: 5 })
const segments = computed(() => levelSegments(props.level, props.maximum))
</script>

<template>
  <span class="hq-level">
    <span class="hq-level-label">Nível <strong>{{ level }}/{{ maximum }}</strong></span>
    <span class="hq-level-segments" aria-hidden="true">
      <span v-for="(filled, index) in segments" :key="index" :class="{ filled }" />
    </span>
  </span>
</template>

<style scoped>
.hq-level{display:grid;gap:var(--space-1);min-width:0}
.hq-level-label{color:var(--color-text-muted);font-size:var(--text-caption)}
.hq-level-label strong{color:var(--color-text);font-variant-numeric:tabular-nums}
.hq-level-segments{display:flex;gap:var(--space-1)}
.hq-level-segments>span{flex:1;min-width:0;height:var(--indicator-thin);background:var(--command-line)}
.hq-level-segments>span.filled{background:var(--command-accent)}
</style>
