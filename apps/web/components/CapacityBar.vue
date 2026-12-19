<script setup lang="ts">
import MetricBar from './MetricBar.vue'
import type { CapacityMetric } from '../utils/headquartersPresentation'

withDefaults(defineProps<CapacityMetric>(), { tone: 'normal' })
</script>

<template>
  <MetricBar class="hq-capacity" :label="label" :value="value" :maximum="maximum" :display-value="value+'/'+maximum" :tone="tone" />
</template>
