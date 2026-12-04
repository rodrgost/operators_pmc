<script setup lang="ts">
defineProps<{
 catalogId:string
 name:string
 bodyStyle:string
 description:string
}>()
</script>

<template>
 <div class="vehicle-header">
  <div class="vehicle-identity">
   <img :src="'/images/vehicles/'+catalogId+'.webp'" alt="" width="112" height="60" loading="lazy" decoding="async">
   <div>
    <h4>{{name}}</h4>
    <p class="vehicle-body-style">{{bodyStyle}}</p>
   </div>
  </div>
  <p class="vehicle-description">{{description}}</p>
 </div>
</template>

<style scoped>
.vehicle-header{margin-bottom:var(--space-3)}
.vehicle-identity{display:grid;grid-template-columns:minmax(0, 34%) minmax(0, 1fr);align-items:center;gap:var(--space-3)}
.vehicle-identity img{display:block;width:100%;max-width:112px;height:auto;aspect-ratio:112/60;object-fit:contain}
.vehicle-identity h4,.vehicle-identity .vehicle-body-style{margin:0}
.vehicle-identity .vehicle-body-style{color:#abbac2;font-size:var(--text-caption)}
.vehicle-header .vehicle-description{margin:var(--space-2) 0 0;color:#bccbd2;font-size:var(--text-body);line-height:1.4}
</style>
