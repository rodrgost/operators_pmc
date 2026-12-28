<script setup lang="ts">
import MetricBar from './MetricBar.vue'

withDefaults(defineProps<{
  label?: string
  value: number
  tone?: 'normal' | 'warning' | 'danger'
}>(), { label: 'Condição', tone: 'normal' })
</script>

<template>
  <MetricBar class="hq-condition" :label="label" :value="value" :maximum="100" :display-value="new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(value)+'%'" :tone="tone" size="standard" />
</template>
