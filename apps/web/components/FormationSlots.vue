<script setup lang="ts">
import type {FormationSeats,TeamStrength} from '../utils/formationTeam'

interface SlotOperator {id:string;name:string;specialization:string;gender?:string;portraitVariant?:number;attributes?:Record<string,number>}
const props=defineProps<{
 crew:SlotOperator[]
 seats:FormationSeats
 minimum:number
 leader:string
 deputy:string
 strengths:TeamStrength[]
 attributeNames:Record<string,string>
 familiarity:number
 disabled?:boolean
}>()
const emit=defineEmits<{lead:[id:string]}>()

// Optional seats share one tile, so a roomy transport doesn't push the roster off the screen.
const requiredSlots=computed(()=>Math.max(0,props.minimum-props.crew.length))
const optionalSlots=computed(()=>Math.max(0,props.seats.limit-Math.max(props.minimum,props.crew.length)))
const role=(id:string)=>id===props.leader?'Líder':id===props.deputy?'Substituto':''
const seatNote=computed(()=>{
 const {transport,reserved,seats,short}=props.seats
 if(!transport)return 'Nenhum transporte apto para esta missão. Consulte a Garagem na etapa Kits.'
 if(short)return `${transport} leva ${seats} ${seats===1?'operador':'operadores'} e o mínimo é ${props.minimum}. Consulte a Garagem na etapa Kits.`
 return transport+(reserved?` · ${reserved} ${reserved===1?'lugar reservado':'lugares reservados'}`:'')+` · mínimo ${props.minimum}`
})
const extremes=computed(()=>{
 if(!props.crew.length||props.strengths.length<2)return null
 const ranked=[...props.strengths].sort((a,b)=>b.value-a.value)
 const strongest=ranked[0]!,weakest=ranked.at(-1)!
 return strongest.value===weakest.value?null:{weakest:weakest.key}
})

// Effect of the last swap, so the player sees what each operator changed.
// Hidden until two operators are in, because each value blends the best two.
const changes=ref<Record<string,number>>({})
watch(()=>[props.strengths,props.crew.length] as const,([current,size],[previous,previousSize])=>{
 const before=new Map(previous.map(item=>[item.key,item.value]))
 if(current.every(item=>before.get(item.key)===item.value)&&current.length===previous.length)return
 changes.value=size>1&&previousSize>1
  ?Object.fromEntries(current.map(item=>[item.key,item.value-(before.get(item.key)??item.value)]))
  :{}
})
const signed=(value:number)=>value>0?'+'+value:'−'+Math.abs(value)
</script>

<template>
 <section class="formation-summary visual-panel" aria-label="Equipe da missão">
  <div class="formation-slots-heading">
   <strong role="status" :class="{warning:crew.length>seats.limit}">Equipe {{crew.length}}/{{seats.limit}}</strong>
   <small :class="{warning:seats.short}">{{seatNote}}</small>
  </div>
  <ul class="formation-slots">
   <li v-for="operator in crew" :key="operator.id">
    <button type="button" class="formation-slot" :class="{leader:operator.id===leader}" :disabled="disabled"
     :aria-pressed="operator.id===leader"
     :aria-label="operator.name+', liderança '+(operator.attributes?.leadership??'não informada')+(role(operator.id)?', '+role(operator.id).toLowerCase():'')+(operator.id===leader?'':'. Definir como líder')"
     @click="emit('lead',operator.id)">
     <OperatorPortrait :name="operator.name" :specialization="operator.specialization" :gender="operator.gender" :portrait-variant="operator.portraitVariant" />
     <span>{{operator.name.split(' ')[0]}}</span>
     <small>{{operator.id===leader?'Líder':operator.id===deputy?'Subst.':'Lid.'}} {{operator.attributes?.leadership??'—'}}</small>
    </button>
   </li>
   <li v-for="index in requiredSlots" :key="'falta-'+index" class="formation-slot-empty required">
    <span aria-hidden="true">+</span><small>Falta</small>
   </li>
   <li v-if="optionalSlots" key="vagas" class="formation-slot-empty">
    <span>+{{optionalSlots}}</span><small>{{optionalSlots===1?'vaga':'vagas'}}</small>
   </li>
  </ul>
  <dl class="formation-strengths">
   <div v-for="item in strengths" :key="item.key" :class="{weakest:extremes?.weakest===item.key}">
    <dt>{{attributeNames[item.key]??item.key}}</dt>
    <dd>{{crew.length?item.value:'—'}}<small v-if="changes[item.key]" :class="changes[item.key]!>0?'up':'down'"> {{signed(changes[item.key]!)}}</small></dd>
    <span class="formation-strength-track" aria-hidden="true"><i :style="{width:Math.min(100,item.value)+'%'}" /></span>
   </div>
  </dl>
  <p class="formation-slots-hint" :class="{warning:crew.length&&!leader}">
   <template v-if="!crew.length">Marque na lista quem vai na missão.</template>
   <template v-else-if="!leader">Toque num retrato para definir o líder.</template>
   <template v-else><template v-if="extremes">Mais fraco: {{attributeNames[extremes.weakest]}} · </template>Entrosamento {{familiarity}}/100</template>
  </p>
 </section>
</template>

<style scoped>
.formation-summary{display:grid;gap:var(--space-2);padding:var(--space-2);margin:var(--space-2) 0;background:var(--command-surface)}
.formation-slots-heading{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:0 var(--space-2)}
.formation-slots-heading small,.formation-slots-hint{margin:0;font-size:var(--text-caption);line-height:1.35;color:var(--color-text-muted)}
.formation-summary .warning{color:var(--command-warning)}
.formation-slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:4px;margin:0;padding:0;list-style:none}
.formation-slots>li{min-width:0}
.formation-slot{position:relative;display:grid;justify-items:center;gap:2px;width:100%;min-width:0;min-height:80px;padding:3px 1px;border:1px solid var(--command-line);border-radius:0;background:var(--command-raised);color:var(--color-text)}
.formation-slot.leader{border-color:var(--command-accent);box-shadow:inset 0 0 0 1px var(--command-accent)}
.formation-slot :deep(.operator-portrait){width:36px;height:42px}
.formation-slot>span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--text-caption);line-height:1.2;font-weight:400}
.formation-slot>small{font-size:var(--text-caption);line-height:1.1;color:var(--color-text-muted)}
.formation-slot.leader>small{color:var(--command-accent);font-weight:700}
.formation-slot-empty{display:grid;place-content:center;justify-items:center;min-height:80px;border:1px dashed var(--command-line);color:var(--color-text-muted)}
.formation-slot-empty.required{border-color:var(--command-warning);color:var(--command-warning)}
.formation-slot-empty small{font-size:var(--text-caption)}
.formation-strengths{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-2);margin:0}
.formation-strengths>div{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:0 6px;min-width:0;font-size:var(--text-caption);line-height:1.3}
.formation-strengths dt{grid-column:1/-1;overflow:hidden;text-overflow:ellipsis;color:var(--color-text-muted)}
.formation-strengths dd{margin:0;font-weight:700;font-variant-numeric:tabular-nums}
.formation-strengths .up{color:var(--command-accent)}
.formation-strengths .down{color:var(--command-danger)}
.formation-strength-track{height:4px;background:var(--command-line)}
.formation-strength-track i{display:block;height:100%;background:var(--command-accent)}
.formation-strengths .weakest i{background:var(--command-warning)}
@media(max-width:999px) and (min-height:500px){.formation-summary{position:sticky;top:0;z-index:4}}
</style>
