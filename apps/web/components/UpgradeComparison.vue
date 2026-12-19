<script setup lang="ts">
import { comparisonRatios, type UpgradeMetric } from '../utils/headquartersPresentation'

defineProps<{ metrics: UpgradeMetric[] }>()
function barWidth(metric: UpgradeMetric, index: 0 | 1) {
  return comparisonRatios(metric.currentValue ?? 0, metric.nextValue ?? 0)[index]*100+'%'
}
</script>

<template>
  <dl class="hq-upgrade-comparison">
    <div v-for="metric in metrics" :key="metric.label" class="hq-comparison-row">
      <dt>{{ metric.label }}</dt>
      <dd>
        <span class="hq-comparison-value">
          <span class="hq-comparison-label">Atual</span><strong>{{ metric.current }}</strong>
          <span v-if="metric.currentValue!==undefined && metric.nextValue!==undefined" class="hq-comparison-track" aria-hidden="true"><span :style="{ width: barWidth(metric, 0) }" /></span>
        </span>
        <span class="hq-comparison-arrow" aria-hidden="true">→</span>
        <span class="hq-comparison-value next">
          <span class="hq-comparison-label">Próximo</span><strong>{{ metric.next }}</strong>
          <span v-if="metric.currentValue!==undefined && metric.nextValue!==undefined" class="hq-comparison-track" aria-hidden="true"><span :style="{ width: barWidth(metric, 1) }" /></span>
        </span>
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.hq-upgrade-comparison{display:grid;gap:var(--space-3);margin:0;min-width:0}
.hq-comparison-row{display:grid;gap:var(--space-1);padding-bottom:var(--space-2);border-bottom:1px solid var(--command-line)}
.hq-comparison-row dt{font-size:var(--text-body);color:var(--color-text-muted)}
.hq-comparison-row dd{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:var(--space-2);margin:0}
.hq-comparison-value{display:grid;min-width:0;gap:var(--space-1);color:var(--color-text);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.hq-comparison-label{font-size:var(--text-caption);color:var(--color-text-muted)}
.hq-comparison-arrow,.hq-comparison-value.next strong{color:var(--command-accent)}
.hq-comparison-track{display:block;height:5px;background:var(--command-line);overflow:hidden}
.hq-comparison-track>span{display:block;height:100%;background:var(--color-text-muted)}
.hq-comparison-value.next .hq-comparison-track>span{background:var(--command-accent)}
</style>
