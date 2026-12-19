<script setup lang="ts">
defineProps<{
 name:string
 bodyStyle:string
}>()
</script>
<template>
 <div class="vehicle-identity">
  <h3>{{name}}</h3>
  <p>{{bodyStyle}}</p>
 </div>
</template>
<style scoped>
.vehicle-identity{min-width:0}
.vehicle-identity h3,.vehicle-identity p{margin:0;overflow-wrap:anywhere}
.vehicle-identity p{color:var(--color-text-muted);font-size:var(--text-caption)}
</style>
