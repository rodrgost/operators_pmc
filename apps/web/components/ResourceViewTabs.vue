<script setup lang="ts">
defineProps<{
 view:'owned'|'catalog'
 ownedLabel:string
 catalogLabel:string
 ownedCount:number
 catalogCount:number
 ownedId:string
 catalogId:string
 label:string
}>()
const emit=defineEmits<{ 'update:view':[value:'owned'|'catalog'] }>()
</script>
<template>
 <div class="hq-resource-tabs" role="group" :aria-label="label">
  <button type="button" class="secondary" :class="{active:view==='owned'}"
   :aria-pressed="view==='owned'" :aria-controls="ownedId" @click="emit('update:view','owned')">
   {{ownedLabel}} <span>{{ownedCount}}</span>
  </button>
  <button type="button" class="secondary" :class="{active:view==='catalog'}"
   :aria-pressed="view==='catalog'" :aria-controls="catalogId" @click="emit('update:view','catalog')">
   {{catalogLabel}} <span>{{catalogCount}}</span>
  </button>
 </div>
</template>
<style scoped>
.hq-resource-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);margin-bottom:var(--space-3)}
.hq-resource-tabs button{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:var(--space-1) var(--space-2);min-width:0;min-height:var(--control-touch-size);padding:var(--space-2);font-size:var(--text-body);line-height:1.3;white-space:normal}
.hq-resource-tabs button.active{background:var(--command-accent);border-color:var(--command-accent);color:var(--color-background)}
.hq-resource-tabs button span{font-size:var(--text-caption);font-variant-numeric:tabular-nums}
</style>
