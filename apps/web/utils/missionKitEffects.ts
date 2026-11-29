import {config,equipmentStageEffects,itemType,missionLoad,missionLoadCapacity} from '../../../packages/engine/logistics.ts'
import {operationStage} from '../../../packages/engine/operation-stages.ts'
import operations from '../../../packages/rules/operations.json' with {type:'json'}

interface MissionKit {
 id:string
 catalogId:string
 category:string
 condition:number
 supplies:number
}

const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2})
const percent=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1})

export function missionKitEffects(inventory:MissionKit[],ids:string[],type:string,specializations:ReadonlySet<string>){
 const kits=inventory.map(kit=>({...kit,catalog_id:kit.catalogId}))
 const selection=new Set(ids)
 const selected=kits.filter(kit=>selection.has(kit.id))
 const load=missionLoad(selected),limit=missionLoadCapacity(selected)
 const effects=Object.fromEntries(kits.map(kit=>{
  const lineup=selection.has(kit.id)?selected:[...selected,kit]
  const extraLoad=kit.category==='logistics'
   ?missionLoadCapacity(lineup)-missionLoadCapacity(lineup.filter(other=>other.id!==kit.id))
   :0
  const lines=extraLoad>0?['+'+extraLoad+' no limite de carga']:[]
  let reduced=false
  for(const [stage,fallback] of operations.stages.entries()){
   // Forecast one pass through each stage. Repeated attempts consume additional supplies.
   const stageKits=lineup.map(item=>({...item,condition:item.condition-stage*config.stageWear,supplies:item.supplies-stage*config.stageConsumption}))
   const effect=equipmentStageEffects(stageKits,stage,type,specializations).contributions.find(item=>item.kit.id===kit.id)
   if(!effect)continue
   const benefit:string[]=[]
   if(effect.capacity>0)benefit.push('+'+number.format(effect.capacity)+' de capacidade')
   if(effect.injuryReduction>0)benefit.push('−'+percent.format(effect.injuryReduction)+' de dano em complicações')
   if(effect.fatigueReduction>0)benefit.push('−'+effect.fatigueReduction+' de fadiga')
   if(benefit.length)lines.push((operationStage(type,stage)?.name??fallback)+' · '+benefit.join(' · '))
   reduced ||= effect.duplicate>0 && config.categories.some(rule=>rule.id===kit.category&&rule.stages.includes(stage)
    && (rule.types.some(compatible=>compatible===type)||rule.injuryReduction||rule.fatigueReduction))
  }
  if(kit.category==='logistics'&&lineup.some(other=>other.id!==kit.id&&other.category===kit.category)){
   const ranked=lineup.filter(other=>other.category===kit.category)
    .sort((a,b)=>itemType(b).quality-itemType(a).quality||a.id.localeCompare(b.id))
   reduced ||= ranked[0]?.id!==kit.id
  }
  return [kit.id,{lines,reduced}] as const
 }))
 return {load,limit,effects}
}
