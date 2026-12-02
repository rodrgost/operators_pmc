<script setup lang="ts">
import {mapCountries,politicalMap} from '../utils/operationsMap'

const props=defineProps<{countries:{id:string;name:string}[];selectedCountryId?:string;disabled?:boolean}>()
const emit=defineEmits<{select:[countryId:string]}>()
const titleId=useId()
const viewBox=`0 0 ${politicalMap.width} ${politicalMap.height}`
function selectCountry(id:string){if(!props.disabled)emit('select',id)}
const mappedCountries=computed(()=>{
 const names=new Map(props.countries.map(({id,name})=>[id,name]))
 return mapCountries.filter(({id})=>names.has(id)).map(country=>({...country,name:names.get(country.id)}))
})
</script>

<template>
 <figure class="operations-map" :aria-labelledby="titleId">
  <figcaption class="map-caption">
   <h2 :id="titleId">Mapa de operações</h2>
   <a :href="politicalMap.src" target="_blank" rel="noopener" aria-label="Ampliar mapa">
    <GameIcon name="expand" />
    <span>Ampliar mapa</span>
   </a>
  </figcaption>
  <div class="map-artwork">
   <img :src="politicalMap.src" :width="politicalMap.width" :height="politicalMap.height" alt="Mapa político de Asterra">
   <svg class="map-interaction" :viewBox="viewBox" role="group" aria-label="Selecionar país no mapa">
    <g v-for="country in mappedCountries" :key="country.id" class="map-country" role="button" :tabindex="disabled?-1:0"
     :aria-label="country.name" :aria-pressed="selectedCountryId===country.id" :aria-disabled="disabled||undefined"
     @click="selectCountry(country.id)" @keydown.enter.prevent="selectCountry(country.id)"
     @keydown.space.prevent @keyup.space.prevent="selectCountry(country.id)">
     <path :d="country.territory" class="country-territory" aria-hidden="true" />
     <rect :x="country.x-94" :y="country.y-60" width="188" height="120" fill="transparent" aria-hidden="true" />
     <rect :x="country.x-country.labelWidth/2" :y="country.y-23" :width="country.labelWidth" height="46" class="country-indicator" aria-hidden="true" />
     <text :x="country.x" :y="country.y" class="country-label" aria-hidden="true">{{country.label}}</text>
    </g>
   </svg>
  </div>
 </figure>
</template>

<style scoped>
.operations-map{
 position:relative;
 container-type:inline-size;
 min-width:0;
 margin:0;
 border:1px solid var(--command-line);
 background:#052130;
}
.map-caption{
 position:absolute;
 inset:0 0 auto;
 z-index:1;
 display:flex;
 align-items:flex-start;
 justify-content:space-between;
 pointer-events:none;
}
.map-caption h2{
 margin:0;
 padding:8px 28px 8px var(--space-3);
 background:#3d4437f2;
 color:#fff9ed;
 clip-path:polygon(0 0,100% 0,calc(100% - 20px) 100%,0 100%);
 font-size:var(--text-section);
 line-height:1.2;
}
.map-caption a{
 display:inline-flex;
 align-items:center;
 justify-content:center;
 gap:6px;
 min-width:48px;
 min-height:48px;
 padding:0 var(--space-2);
 background:#061923e8;
 color:var(--command-accent);
 font-size:var(--text-body);
 pointer-events:auto;
}
.map-caption a:focus-visible{outline-offset:-3px}
.map-caption .game-icon{width:18px;height:18px}
.map-artwork{position:relative}
.map-artwork img{display:block;width:100%;height:auto}
.map-interaction{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.map-country{cursor:pointer;outline:none;pointer-events:auto}
.map-country[aria-disabled=true]{cursor:not-allowed}
.country-territory{fill:transparent}
.country-indicator{fill:transparent;stroke:transparent;stroke-width:2;vector-effect:non-scaling-stroke;pointer-events:none}
.map-country[aria-pressed=true] .country-indicator{stroke:#fff2c7}
.map-country:focus-visible .country-indicator{stroke:#fff9e8;stroke-dasharray:3 3}
@media(hover:hover){.map-country:hover .country-territory{fill:#f5f0d52b}}
.country-label{display:none;pointer-events:none;fill:#fff9ed;text-anchor:middle;dominant-baseline:central;font-weight:700}
@container (max-width:600px){
 .map-caption h2{padding-block:5px;font-size:var(--text-body)}
 .map-caption a span{display:none}
}
@media(max-width:600px){
 .country-indicator{fill:#051f2d;stroke-width:1;transform-box:fill-box;transform-origin:center;transform:scale(1.45,1.35)}
 .country-label{display:block;font-size:46px}
}
</style>
