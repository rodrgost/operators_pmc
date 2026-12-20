<script setup lang="ts">
import MetricBar from './MetricBar.vue'

withDefaults(defineProps<{
  label?: string
  value: number
  tone?: 'normal' | 'warning' | 'danger'
}>(), { label: 'Condição', tone: 'normal' })
</script>

<template>
  <MetricBar class="hq-condition" :label="label" :value="value" :maximum="100" :display-value="value+'%'" :tone="tone" size="standard" />
</template>
