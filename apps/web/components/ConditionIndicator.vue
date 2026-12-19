<script setup lang="ts">
import { computed } from 'vue'
import { meterRatio } from '../utils/headquartersPresentation'

const props = withDefaults(defineProps<{
  label?: string
  value: number
  tone?: 'normal' | 'warning' | 'danger'
}>(), { label: 'Condição', tone: 'normal' })
const ratio = computed(() => meterRatio(props.value, 100))
</script>

<template>
  <span class="hq-condition" :class="'tone-'+tone">
    <span class="hq-condition-label"><span>{{ label }}</span><strong>{{ value }}%</strong></span>
    <span class="hq-condition-track" aria-hidden="true"><span :style="{ width: ratio*100+'%' }" /></span>
  </span>
</template>

<style scoped>
.hq-condition{display:grid;gap:var(--space-1);min-width:0;--meter-color:var(--command-accent)}
.hq-condition.tone-warning{--meter-color:var(--command-warning)}
.hq-condition.tone-danger{--meter-color:var(--command-danger)}
.hq-condition-label{display:flex;flex-wrap:wrap;justify-content:space-between;gap:var(--space-1);color:var(--color-text-muted);font-size:var(--text-caption)}
.hq-condition-label strong{color:var(--color-text);font-variant-numeric:tabular-nums}
.hq-condition-track{height:6px;background:var(--command-line);overflow:hidden}
.hq-condition-track>span{display:block;height:100%;background:var(--meter-color)}
</style>
