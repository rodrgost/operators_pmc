<script setup lang="ts">
import { computed } from 'vue'
import { meterRatio, type CapacityMetric } from '../utils/headquartersPresentation'

const props = withDefaults(defineProps<CapacityMetric>(), { tone: 'normal' })
const ratio = computed(() => meterRatio(props.value, props.maximum))
</script>

<template>
  <span class="hq-capacity" :class="'tone-'+tone">
    <span class="hq-capacity-label"><span>{{ label }}</span><strong>{{ value }}/{{ maximum }}</strong></span>
    <span class="hq-capacity-track" aria-hidden="true"><span :style="{ width: ratio*100+'%' }" /></span>
  </span>
</template>

<style scoped>
.hq-capacity{display:grid;gap:var(--space-1);min-width:0;--meter-color:var(--command-accent)}
.hq-capacity.tone-warning{--meter-color:var(--command-warning)}
.hq-capacity.tone-danger{--meter-color:var(--command-danger)}
.hq-capacity-label{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:var(--space-1);font-size:var(--text-caption);color:var(--color-text-muted)}
.hq-capacity-label>span{min-width:0;overflow-wrap:anywhere}
.hq-capacity-label strong{color:var(--color-text);font-variant-numeric:tabular-nums}
.hq-capacity-track{height:5px;background:var(--command-line);overflow:hidden}
.hq-capacity-track>span{display:block;height:100%;background:var(--meter-color)}
</style>
