import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { formatCampaignDuration } from '../apps/web/utils/campaignTime.ts'

const source=readFileSync('apps/web/components/LogisticsPanel.vue','utf8')
const script=source.split('<script setup lang="ts">')[1].split('</script>')[0]
const ids=['administration','operations','depot','intelligence','infirmary','garage']

function overview(){
 const props={game:{id:'g',stateVersion:0,cashCents:10000},section:'headquarters'}
 const focused:string[]=[]
 const snapshot={
  currentTurn:10, modules:ids.map(type=>({type,level:type==='intelligence'?0:1,capacity:6,
    monthlyCostCents:1000,speedPercent:['operations','intelligence'].includes(type)?null:20,speedRateBase:1,targetLevel:null,dueTurn:null})),
  facilityOccupancy:{administration:3,operations:2,infirmary:1}, load:4,
  intelligenceContacts:{remaining:5}, garage:{occupiedServiceSlots:2,fleet:[{},{}]},
  preparationCapacity:7, inventory:[{status:'maintenance',task:'refurbish'},{status:'available'}],
  catalog:[{id:'medical-1',weight:1}],
  pendingOrders:[{kind:'purchase',command:{catalogId:'medical-1',quantity:1}},{target:'garage',kind:'upgrade'},{scope:'logistics',kind:'resupply'}],
 }
 const ctx:any={
  defineProps:()=>props,defineEmits:()=> (event:string,value:string)=>{if(event==='update:section')props.section=value},
  useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),
  ref:(value:any)=>({value}),computed:(fn:any)=>typeof fn==='function'?{get value(){return fn()}}:{get value(){return fn.get()},set value(v){fn.set(v)}},
  useState:(_:string,init:any)=>({value:init()}),watch:()=>{},onMounted:()=>{},
  formatCampaignDuration,nextTick:async()=>{},
  document:{getElementById:(id:string)=>({focus:()=>focused.push(id)})},
 }
 runInNewContext(ts.transpileModule(script+';globalThis.h={data,facilityMap,facilityMetrics,facilityFacts,facilityStatus,detailMetrics,openFacility,closeFacility,returnToFacilities,facilityHeading,selectedFacility};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx)
 const h=ctx.h
 h.data.value=snapshot
 h.facilityHeading.value={focus:()=>focused.push('heading')}
 return {h,props,snapshot,focused}
}
describe('Visão geral da sede',()=>{
 it('mantém a ordem das seis instalações e usa os valores reais do snapshot',()=>{
  const {h}=overview()
  const modules=h.facilityMap.value
  expect(modules.map((item:any)=>item.type)).toEqual(ids)
  expect(modules.map((item:any)=>h.facilityMetrics(item)[0].value)).toEqual([3,2,5,5,1,2])
  expect(h.facilityMetrics(modules[2])).toEqual([
   {label:'Armazenagem',value:5,maximum:6},
   {label:'Vagas de serviço ocupadas',value:3,maximum:7},
  ])
  expect(h.facilityMetrics(modules[3])[0].label).toBe('Vagas de análise restantes')
  expect(h.detailMetrics(modules[2])[0]).toEqual({label:'Armazenagem comprometida',value:5,maximum:6})
  expect(h.facilityFacts(modules[5])).toContainEqual({label:'Veículos na frota',value:'2'})
  expect(h.facilityFacts(modules[0]).map((fact:any)=>fact.label)).toEqual(['Manutenção mensal','Descanso'])
 })
 it('distingue melhoria agendada, em andamento e ausência de ordem',()=>{
  const {h,snapshot}=overview()
  expect(h.facilityStatus(snapshot.modules[0])).toBeUndefined()
  expect(h.facilityStatus(snapshot.modules[5])).toBe('Melhoria agendada')
  Object.assign(snapshot.modules[5],{targetLevel:2,dueTurn:13})
  expect(h.facilityStatus(snapshot.modules[5])).toBe('Em melhoria · falta '+formatCampaignDuration(3))
 })
 it('mantém a navegação e o retorno ao card, inclusive instalação de nível zero',async()=>{
  const {h,props,focused}=overview()
  await h.openFacility('intelligence')
  expect(props.section).toBe('facilityintelligence')
  expect(h.selectedFacility.value).toBe('intelligence')
  await h.closeFacility()
  expect(props.section).toBe('headquarters')
  expect(focused).toEqual(['heading','logistics-m-intelligence'])
 })
 it('retorna aos dossiês da garagem e depósito sem rota intermediária',async()=>{
  for(const [route,target] of [['garage','garage'],['inventory','depot'],['catalog','depot']]){
   const {h,props,focused}=overview()
   props.section=route
   await h.returnToFacilities()
   expect(props.section).toBe('facility'+target)
   await h.closeFacility()
   expect(props.section).toBe('headquarters')
   expect(focused).toEqual(['heading','logistics-m-'+target])
  }
 })
 it('integra a arte WebP, estado bloqueado e ação de cada instalação',()=>{
  for(const id of ids){
   const file=readFileSync('apps/web/public/images/facilities/'+id+'.webp')
   expect(file.subarray(0,4).toString()).toBe('RIFF')
   expect(file.subarray(8,12).toString()).toBe('WEBP')
  }
  expect(source).toContain(':artwork="\'/images/facilities/\'+facility.type+\'.webp\'"')
  expect(source).toContain('@open="openFacility(facility.type)"')
  expect(source).toContain(':disabled="facility.type===\'garage\'&&locked"')
  const card=readFileSync('apps/web/components/FacilityCard.vue','utf8')
  expect(card).toContain(':locked="level===0"')
  expect(card).toContain('Ainda não instalada')
  expect(card).toContain('data-action-card')
 })
})
