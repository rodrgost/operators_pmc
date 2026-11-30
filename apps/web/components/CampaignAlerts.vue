<script setup lang="ts">
defineProps<{alerts:{id:string;title:string;description:string;severity:string}[]}>()
</script>

<template>
 <section v-if="alerts.length" class="panel area-alerts" aria-label="Avisos da área">
  <article v-for="alert in alerts" :key="alert.id" class="area-alert" :class="alert.severity">
   <GameIcon name="alert" />
   <div><h2>{{alert.title}}</h2><p>{{alert.description}}</p></div>
  </article>
 </section>
</template>

<style scoped>
.area-alerts{display:grid;gap:var(--space-3);margin-bottom:var(--space-3)}
.area-alert{display:flex;align-items:flex-start;gap:var(--space-2)}
.area-alert>.game-icon{color:var(--command-warning)}
.area-alert h2{font-size:var(--text-subtitle)}
.area-alert p{margin:0}
</style>
