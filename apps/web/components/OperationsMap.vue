<script setup lang="ts">
import {mapCountries,politicalMap,mapBoundsToPixels,mapPointToPixels} from '../utils/operationsMap'
import type {CommandMapCounts} from '../utils/commandMapSummary'
import {situationLabel,type CountrySituation} from '../utils/countrySituation'

const props=defineProps<{countries:{id:string;name:string}[];selectedCountryId?:string;disabled?:boolean;counts?:Record<string,CommandMapCounts>;situations?:Record<string,CountrySituation|undefined>;expanded?:boolean}>()
const emit=defineEmits<{select:[countryId:string];'update:expanded':[expanded:boolean]}>()
const titleId=useId(),helpId=useId()
const viewport=ref<HTMLElement|null>(null),expandButton=ref<HTMLButtonElement|null>(null)
const camera=useOperationsMapViewport(viewport,{disabled:()=>!!props.disabled,selectedCountryId:()=>props.selectedCountryId,select:selectCountry})
const viewBox=`0 0 ${politicalMap.width} ${politicalMap.height}`
const mappedCountries=computed(()=>{
 const names=new Map(props.countries.map(({id,name})=>[id,name]))
 return mapCountries.filter(({id})=>names.has(id)).map(country=>({...country,name:names.get(country.id),areas:country.hitAreas.map(mapBoundsToPixels),anchor:mapPointToPixels(country.markerAnchor)}))
})
function selectCountry(id:string){
 if(props.disabled||!props.countries.some(country=>country.id===id))return
 camera.focusCountry(id);emit('select',id)
}
function globalView(){if(!props.disabled){camera.globalView();emit('select','')}}
function accessibleClick(event:MouseEvent,id:string){if(event.detail===0)selectCountry(id)}
function countLabel(id:string){
 const counts=props.counts?.[id]
 return counts?`${counts.available} contratos disponíveis, ${counts.operations} operações, ${counts.preparations} preparações`:''
}
function hasCounters(id:string){const counts=props.counts?.[id];return !!counts&&!!(counts.available||counts.operations)}
const situationWidth:Record<CountrySituation,number>={conflict:64,tension:82}
/** The label goes under the counters; near the west coast it opens to the right to stay on the map. */
function situationTag(id:string,anchorX:number){
 const situation=props.situations?.[id]
 if(!situation)return
 const width=situationWidth[situation]
 return {situation,label:situationLabel[situation],width,x:anchorX<politicalMap.width*.15?-20:-width/2,y:hasCounters(id)?14:-10}
}
function setExpanded(expanded:boolean){
 camera.cancel();emit('update:expanded',expanded)
 nextTick(()=>expandButton.value?.focus({preventScroll:true}))
}
function keyboard(event:KeyboardEvent){
 if(props.disabled)return
 if(event.key==='+'||event.key==='='){event.preventDefault();camera.zoomBy(1.4)}
 else if(event.key==='-'){event.preventDefault();camera.zoomBy(1/1.4)}
 else if(event.key==='Home'){event.preventDefault();globalView()}
 else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){
  event.preventDefault();camera.panBy(event.key==='ArrowLeft'?40:event.key==='ArrowRight'?-40:0,event.key==='ArrowUp'?40:event.key==='ArrowDown'?-40:0)
 }
}
</script>

<template>
 <figure class="operations-map" :class="{'operations-map--expanded':expanded}" :aria-labelledby="titleId" @keydown.esc.stop.prevent="expanded?setExpanded(false):globalView()">
  <figcaption :id="titleId" class="sr-only">Mapa de operações</figcaption>
  <div ref="viewport" class="map-viewport" :class="{'map-viewport--dragging':camera.dragging.value,'map-viewport--animated':camera.animated.value}"
   tabindex="0" role="group" aria-label="Mapa interativo" :aria-describedby="helpId" :aria-disabled="disabled||undefined"
   @keydown="keyboard" @pointerdown="camera.pointerDown" @pointermove="camera.pointerMove" @pointerup="camera.pointerUp"
   @pointercancel="camera.cancel" @lostpointercapture="camera.lostCapture" @wheel="camera.wheel">
   <div class="map-canvas" :style="{width:politicalMap.width+'px',height:politicalMap.height+'px',transform:camera.transform.value}">
    <img :src="politicalMap.src" :width="politicalMap.width" :height="politicalMap.height" alt="Mapa político de Asterra" draggable="false">
    <svg class="map-interaction" :viewBox="viewBox" role="group" aria-label="Países jogáveis">
     <g v-for="country in mappedCountries" :key="country.id" class="map-country" role="button" :tabindex="disabled?-1:0"
      :aria-label="[country.name,situations?.[country.id]&&situationLabel[situations[country.id]!],countLabel(country.id)].filter(Boolean).join(' · ')" :aria-pressed="selectedCountryId===country.id" :aria-disabled="disabled||undefined"
      @click="accessibleClick($event,country.id)" @keydown.enter.stop.prevent="selectCountry(country.id)"
      @keydown.space.stop.prevent @keyup.space.stop.prevent="selectCountry(country.id)">
      <rect v-for="(area,index) in country.areas" :key="index" v-bind="area" class="country-hit-area" aria-hidden="true" />
      <g v-if="counts?.[country.id]&&(counts[country.id].available||counts[country.id].operations)" class="country-marker"
       :transform="`translate(${country.anchor.x} ${country.anchor.y}) scale(${1/camera.camera.value.scale})`" aria-hidden="true">
       <g v-if="counts[country.id].available" :transform="counts[country.id].operations?'translate(-13 0)':undefined">
        <circle r="10" class="contract-count" /><text y="1">{{counts[country.id].available}}</text>
       </g>
       <g v-if="counts[country.id].operations" :transform="counts[country.id].available?'translate(13 0)':undefined">
        <circle r="10" class="operation-count" /><text y="1">{{counts[country.id].operations}}</text>
       </g>
      </g>
      <g v-for="tag in [situationTag(country.id,country.anchor.x)].filter(tag=>!!tag)" :key="tag.situation" class="country-situation" :class="'country-situation--'+tag.situation"
       :transform="`translate(${country.anchor.x} ${country.anchor.y}) scale(${1/camera.camera.value.scale})`" aria-hidden="true">
       <rect :x="tag.x" :y="tag.y" :width="tag.width" height="20" rx="3" /><text :x="tag.x+tag.width/2" :y="tag.y+11">{{tag.label}}</text>
      </g>
     </g>
    </svg>
   </div>
   <button ref="expandButton" type="button" class="map-float map-expand" :aria-label="expanded?'Reduzir mapa':'Expandir mapa'" :aria-expanded="!!expanded" :disabled="disabled" @click="setExpanded(!expanded)"><GameIcon name="expand" /></button>
   <button v-if="selectedCountryId||camera.zoom.value>1.01" type="button" class="map-float map-global" :disabled="disabled" @click="globalView">Visão global</button>
   <div v-if="expanded" class="map-zoom-controls">
    <button type="button" class="map-float" aria-label="Aproximar mapa" :disabled="disabled||camera.zoom.value>=7.999" @click="camera.zoomBy(1.4)">+</button>
    <button type="button" class="map-float" aria-label="Afastar mapa" :disabled="disabled||camera.zoom.value<=1.001" @click="camera.zoomBy(1/1.4)">−</button>
   </div>
  </div>
  <p :id="helpId" class="sr-only">Toque em um país para consultar o resumo. Arraste para mover e use pinça para aproximar. Contadores amarelos: contratos disponíveis; verdes: operações em curso. Etiquetas indicam países em conflito ou com tensão alta. Teclado: Enter para selecionar, mais e menos para zoom, setas para mover, Home para visão global e Escape para reduzir.</p>
  <span class="sr-only" role="status">{{selectedCountryId?countries.find(country=>country.id===selectedCountryId)?.name:'Visão global'}}</span>
 </figure>
</template>

<style scoped>
.operations-map{min-width:0;min-height:0;margin:0;background:#052130;overflow:hidden}
.map-viewport{position:relative;isolation:isolate;overflow:hidden;width:100%;aspect-ratio:4/3;max-height:56dvh;touch-action:none;user-select:none;cursor:grab;background:#052130}
.map-viewport--dragging{cursor:grabbing}
.map-viewport:focus-visible{outline:2px solid var(--command-info);outline-offset:-3px}
.map-canvas{position:absolute;top:0;left:0;transform-origin:0 0;will-change:transform}
.map-viewport--animated .map-canvas{transition:transform 180ms ease-out}
.map-canvas img{display:block;width:100%;height:100%;max-width:none;pointer-events:none}
.map-interaction{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.map-country{outline:none}
.country-hit-area{fill:transparent;pointer-events:all}
.map-country:focus-visible .country-hit-area{stroke:#fff9e8;stroke-width:2;stroke-dasharray:4 3;vector-effect:non-scaling-stroke}
.country-marker{pointer-events:none}
.contract-count{fill:#0a2531;stroke:#e0bd78;stroke-width:1.5}
.operation-count{fill:#0a2531;stroke:#63cab4;stroke-width:1.5}
.country-marker text{font-size:12px;font-weight:700;text-anchor:middle;dominant-baseline:central;fill:#fff9ed}
.country-situation{pointer-events:none}
.country-situation rect{fill:#0a2531;stroke:#e0bd78;stroke-width:1.5}
.country-situation--conflict rect{fill:#8f2a22;stroke:#ffb4a8}
.country-situation text{font-size:12px;font-weight:700;text-anchor:middle;dominant-baseline:central;fill:#fff9ed}
.map-float{display:inline-flex;align-items:center;justify-content:center;min-width:48px;min-height:48px;margin:0;padding:8px;border:0;border-radius:0;background:#061f2ce0;color:#f3f3f3;font:inherit;cursor:pointer}
.map-expand{position:absolute;right:8px;top:8px}
.map-expand .game-icon{width:18px;height:18px}
.map-global{position:absolute;bottom:8px;left:8px;font-size:var(--text-body)}
.map-zoom-controls{position:absolute;right:8px;bottom:8px;display:flex;gap:4px}
.map-zoom-controls button{font-size:1.5rem}
.operations-map--expanded{height:100%}
.operations-map--expanded .map-viewport{height:100%;aspect-ratio:auto;max-height:none}
button:disabled{opacity:.5;cursor:default}
@media(prefers-reduced-motion:reduce){.map-viewport--animated .map-canvas{transition:none}}
</style>
