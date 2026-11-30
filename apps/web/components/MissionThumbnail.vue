<script setup lang="ts">
import {countries} from '../../../packages/rules/index'
import {missionTypeNames} from '../utils/gameLabels'

const props=defineProps<{regionId?:string|null;type?:string|null}>()
const source=computed(()=>{
 const country=countries.find(({id})=>props.regionId===id||props.regionId?.startsWith(id+'-'))
 return country&&props.type&&Object.hasOwn(missionTypeNames,props.type)
  ?'/images/missions/'+country.id+'/'+props.type+'.png'
  :null
})
const failedSource=ref<string|null>(null)
function imageFailed(event:Event){
 failedSource.value=(event.currentTarget as HTMLImageElement).getAttribute('src')
}
</script>

<template>
 <span class="mission-thumbnail" aria-hidden="true">
  <GameIcon :name="type?'mission-'+type:'missions'" />
  <img v-if="source&&failedSource!==source" :key="source" :src="source" alt="" loading="lazy" decoding="async" @error="imageFailed">
 </span>
</template>

<style scoped>
.mission-thumbnail{position:relative;display:grid;place-items:center;min-width:0;overflow:hidden;background:var(--command-raised)}
.mission-thumbnail .game-icon{width:28px;height:28px;color:var(--command-accent)}
.mission-thumbnail img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
</style>
