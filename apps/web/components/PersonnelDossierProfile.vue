<script setup lang="ts">
const props=defineProps<{
 labels:Record<string,string>
 attributes?:Record<string,number>
 traits?:string
}>()
const highlights=computed(()=>{
 const attributes=props.attributes??{}
 return new Set(Object.keys(props.labels)
  .filter(key=>typeof attributes[key]==='number')
  .sort((first,second)=>(attributes[second]??0)-(attributes[first]??0))
  .slice(0,2))
})
</script>

<template>
 <section class="dossier-block">
  <h4>Atributos e perfil</h4>
  <dl class="dossier-fields dossier-attributes">
   <div v-for="(label,key) in labels" :key="key" :class="{'dossier-highlight':highlights.has(key)}">
    <dt>{{label}}</dt><dd>{{attributes?.[key] ?? '—'}}</dd>
   </div>
  </dl>
  <p v-if="traits">Traços · {{traits}}</p>
  <slot />
 </section>
</template>
