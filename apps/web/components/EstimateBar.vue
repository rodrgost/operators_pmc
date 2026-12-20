<script setup lang="ts">
const props=defineProps<{label:string;min:number;max:number;inverse?:boolean;compact?:boolean}>()
const low=computed(()=>Math.max(0,Math.min(100,props.min)))
const high=computed(()=>Math.max(low.value,Math.min(100,props.max)))
</script>
<template><div class="estimate-bar" :class="{inverse,compact}">
 <div class="estimate-heading"><span>{{label}}</span><strong>{{min}}–{{max}} <small>/ 100</small></strong></div>
 <div class="estimate-track" role="img" :aria-label="`${label}: faixa estimada de ${min} a ${max}, em uma escala de 0 a 100`"><span class="estimate-range" :style="{left:low+'%',width:Math.max(1,high-low)+'%'}"></span></div>
 <div v-if="!compact" class="estimate-scale" aria-hidden="true"><span>0 · baixo</span><span>50</span><span>100 · alto</span></div>
 <small v-if="!compact" class="estimate-direction">{{inverse?'Quanto menor, mais favorável':'Quanto maior, mais favorável'}}</small>
</div></template>
<style scoped>
.estimate-bar{min-width:0}.estimate-heading{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:var(--space-3);font-size:var(--text-body)}.estimate-heading strong{font-size:var(--text-value);line-height:1.25;font-variant-numeric:tabular-nums}.estimate-heading small{font-size:var(--text-caption);color:#a9b0b6;font-weight:400}.estimate-track{height:16px;position:relative;border-radius:0;background:linear-gradient(90deg,#734c40,#81734e,#516a55);border:1px solid #68716d}.inverse .estimate-track{background:linear-gradient(90deg,#516a55,#81734e,#734c40)}.estimate-range{position:absolute;top:-4px;bottom:-4px;border:2px solid #d7e9bc;border-radius:0;background:repeating-linear-gradient(135deg,#d7e9bc99 0px,#d7e9bc99 3px,#17241fbb 3px,#17241fbb 6px);box-sizing:border-box}.estimate-scale{display:flex;justify-content:space-between;font-size:var(--text-caption);color:#afb8b5;margin-top:var(--space-2)}.estimate-direction{display:block;font-size:var(--text-caption);color:#bec9c1;margin-top:var(--space-2)}
.compact .estimate-heading{font-size:var(--text-caption);gap:var(--space-1);margin-bottom:var(--space-2)}
.compact .estimate-heading strong{font-size:var(--text-body);white-space:nowrap}
.compact .estimate-track{height:8px}
.compact .estimate-range{top:-2px;bottom:-2px;border-width:1px}
</style>
