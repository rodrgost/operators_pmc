<script setup lang="ts">
import {specialtyProfile} from '../utils/specialtyProfile'
const props=defineProps<{
 labels:Record<string,string>
 attributes?:Record<string,number>
 traits?:string
 specialization?:string
}>()
const highlights=computed(()=>{
 const attributes=props.attributes??{}
 return Object.keys(props.labels)
  .filter(key=>typeof attributes[key]==='number')
  .sort((first,second)=>(attributes[second]??0)-(attributes[first]??0))
  .slice(0,2)
})
const otherAttributes=computed(()=>Object.keys(props.labels).filter(key=>!highlights.value.includes(key)))
const profile=computed(()=>specialtyProfile(props.specialization))
</script>

<template>
 <section class="dossier-block">
  <h4>Atributos e perfil</h4>
  <dl class="dossier-fields dossier-attributes">
   <div v-for="key in highlights" :key="key" class="dossier-highlight">
    <dt>{{labels[key]}}</dt><dd>{{attributes?.[key] ?? '—'}}</dd>
   </div>
  </dl>
  <details v-if="otherAttributes.length" class="attribute-details">
   <summary>Ver todos os atributos</summary>
   <dl class="dossier-fields dossier-attributes">
    <div v-for="key in otherAttributes" :key="key"><dt>{{labels[key]}}</dt><dd>{{attributes?.[key] ?? '—'}}</dd></div>
   </dl>
  </details>
  <section v-if="profile" class="specialty-profile" aria-label="Onde atua melhor">
   <h4>Onde atua melhor</h4>
   <div><strong>{{profile.missions}}</strong><p>{{profile.effect}}</p></div>
  </section>
  <p v-if="traits">Traços · {{traits}}</p>
  <slot />
 </section>
</template>
<style scoped>
.attribute-details summary{cursor:pointer;color:#3d4d31;font-weight:600;padding:4px 0}
.specialty-profile{border:1px solid #a58e67;margin:4px 0;min-width:0}
.specialty-profile h4{background:#3d4d31;color:#fff8e9!important;padding:3px 8px;text-transform:uppercase;font-size:var(--text-caption)!important}
.specialty-profile>div{padding:5px 8px;overflow-wrap:anywhere}
.specialty-profile p{margin:0}
</style>
