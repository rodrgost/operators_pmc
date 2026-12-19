<script setup lang="ts">
import { computed } from 'vue'
import { meterRatio } from '../utils/headquartersPresentation'

const props = withDefaults(defineProps<{
  label: string
  value: number
  maximum: number
  displayValue: string
  tone?: 'normal' | 'warning' | 'danger'
  size?: 'thin' | 'standard'
  hideLabel?: boolean
}>(), { tone: 'normal', size: 'thin' })
const ratio = computed(() => meterRatio(props.value, props.maximum))
</script>

<template>
  <span class="visual-meter" :class="['tone-'+tone, 'meter-'+size, {'meter-label-hidden':hideLabel}]">
    <span class="visual-meter-label"><span :class="{'sr-only':hideLabel}">{{ label }}</span><strong>{{ displayValue }}</strong></span>
    <span class="visual-meter-track" aria-hidden="true"><span :style="{ width: ratio*100+'%' }" /></span>
  </span>
</template>

<style scoped>
.visual-meter{display:grid;gap:var(--space-1);min-width:0;--meter-color:var(--command-accent);--meter-height:var(--indicator-thin)}
.visual-meter.tone-warning{--meter-color:var(--command-warning)}
.visual-meter.tone-danger{--meter-color:var(--command-danger)}
.visual-meter.meter-standard{--meter-height:var(--indicator-standard)}
.visual-meter-label{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:var(--space-1);font-size:var(--text-caption);color:var(--color-text-muted)}
.visual-meter-label>span{min-width:0;overflow-wrap:anywhere}
.visual-meter-label strong{color:var(--color-text);font-variant-numeric:tabular-nums}
.meter-label-hidden .visual-meter-label{justify-content:flex-end}
.visual-meter-label>.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.visual-meter-track{height:var(--meter-height);background:var(--command-line);overflow:hidden}
.visual-meter-track>span{display:block;height:100%;background:var(--meter-color)}
</style>
