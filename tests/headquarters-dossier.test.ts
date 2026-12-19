import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { parse, compileScript } from 'vue/compiler-sfc'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ts from 'typescript'
import { formatCampaignDuration } from '../apps/web/utils/campaignTime.ts'

const source=readFileSync('apps/web/components/LogisticsPanel.vue','utf8')
const script=source.split('<script setup lang="ts">')[1].split('</script>')[0]
const types=['administration','operations','depot','intelligence','infirmary','garage']
function dossier(){
 const props={game:{id:'g',stateVersion:5,cashCents:10000},section:'headquarters'}
 const calls:any[]=[],focused:string[]=[]
 let failed=false, requestCount=0
 const snapshot={
  stateVersion:5,currentTurn:10,headquarters:{arrearsCents:0},
  modules:types.map(type=>({type,level:type==='intelligence'?0:1,capacity:type==='intelligence'?0:4,nextCapacity:8,
   monthlyCostCents:1000,nextMonthlyCostCents:2000,upgradeCostCents:5000,upgradeTurns:5,
   speedPercent:['operations','intelligence'].includes(type)?null:0,nextSpeedPercent:['operations','intelligence'].includes(type)?null:25,speedRateBase:2,
   targetLevel:null as number|null,dueTurn:null as number|null})),
  facilityOccupancy:{administration:3,operations:1,infirmary:2},load:2,
  intelligenceContacts:{remaining:0},garage:{level:1,occupiedServiceSlots:1,fleet:[],catalog:[{requiredGarageLevel:2,name:'Modelo A'},{requiredGarageLevel:3,name:'Modelo B'}]},
  preparationCapacity:1,nextPreparationCapacity:2,inventory:[],pendingOrders:[] as any[],
 }
 const ctx:any={
  defineProps:()=>props,defineEmits:()=> (event:string,value:string)=>{if(event==='update:section')props.section=value},
  useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),
  ref:(value:any)=>({value}),computed:(fn:any)=>typeof fn==='function'?{get value(){return fn()}}:{get value(){return fn.get()},set value(v){fn.set(v)}},
  useState:(_:string,init:any)=>({value:init()}),watch:()=>{},onMounted:()=>{},
  formatCampaignDuration,nextTick:async()=>{},
  document:{getElementById:(id:string)=>({focus:()=>focused.push(id)})},
  crypto:{randomUUID:()=>`request-${++requestCount}`},
  $fetch:async(url:string,options:any={})=>{
   if(options.method){
    calls.push({url,body:options.body})
    if(failed){failed=false;throw Error('lost response')}
    return {}
   }
   return snapshot
  }
 }
 runInNewContext(ts.transpileModule(script+';globalThis.h={data,upgradeMetrics,detailMetrics,upgradeTitle,canScheduleUpgrade,upgradeDisabled,upgradeInsufficientCash,upgradeOpen,facilityHeading,openFacility,closeFacility,scheduleUpgrade,cancelQueued,run,pending,nextGarageModels,remainingUpgradeTurns,upgradeProgress};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx)
 const h=ctx.h;h.data.value=snapshot;h.facilityHeading.value={focus:()=>focused.push('heading')}
 return {h,props,snapshot,calls,failNext:()=>{failed=true}}
}
describe('Dossiês das instalações',()=>{
 it('compara capacidades, velocidades e custos fornecidos pelo jogo para os seis módulos',()=>{
  const {h,snapshot}=dossier()
  for(const module of snapshot.modules){
   const metrics=h.upgradeMetrics(module)
   expect(metrics[0]).toMatchObject({current:module.capacity,next:8,currentValue:module.capacity,nextValue:8})
   if(module.speedPercent!==null)expect(metrics[1]).toMatchObject({currentValue:2,nextValue:2.5})
   expect(metrics.some((metric:any)=>metric.label==='Manutenção mensal')).toBe(module.type!=='garage')
  }
  expect(h.upgradeMetrics(snapshot.modules[2])).toContainEqual({label:'Vagas de serviço',current:1,next:2,currentValue:1,nextValue:2})
  expect(h.nextGarageModels.value).toEqual(['Modelo A'])
  expect(h.detailMetrics(snapshot.modules[3])[0]).toMatchObject({label:'Vagas de análise restantes',value:0,maximum:0})
 })
 it('não apresenta comparação para nível máximo e diferencia construção de melhoria',()=>{
  const {h,snapshot}=dossier()
  expect(h.upgradeTitle(snapshot.modules[3])).toBe('Instalação · nível 1')
  expect(h.upgradeTitle(snapshot.modules[0])).toBe('Melhoria para o nível 2')
  const max={...snapshot.modules[0],level:5,nextCapacity:null,nextSpeedPercent:null,nextMonthlyCostCents:null}
  expect(h.upgradeMetrics(max)).toEqual([])
 })
 it('abre sempre com a gaveta recolhida e reseta ao navegar entre instalações',async()=>{
  const {h}=dossier()
  await h.openFacility('administration')
  expect(h.upgradeOpen.value).toBe(false)
  h.upgradeOpen.value=true
  await h.closeFacility()
  expect(h.upgradeOpen.value).toBe(false)
  h.upgradeOpen.value=true
  await h.openFacility('depot')
  expect(h.upgradeOpen.value).toBe(false)
 })
 it('preserva a disponibilidade do comando, considerando saldo comprometido, atraso e ordem agendada',async()=>{
  const {h,snapshot,props}=dossier()
  await h.openFacility('intelligence')
  expect(h.canScheduleUpgrade.value).toBe(true)
  expect(h.upgradeDisabled.value).toBe(false)
  snapshot.pendingOrders=[{target:'other',kind:'purchase',costCents:6000}]
  expect(h.upgradeInsufficientCash.value).toBe(true)
  expect(h.upgradeDisabled.value).toBe(true)
  props.game.cashCents=20000
  snapshot.headquarters.arrearsCents=1
  expect(h.upgradeDisabled.value).toBe(true)
  snapshot.headquarters.arrearsCents=0
  snapshot.pendingOrders=[{target:'intelligence',kind:'upgrade',costCents:5000}]
  expect(h.canScheduleUpgrade.value).toBe(false)
  snapshot.pendingOrders=[]
  snapshot.modules[3].targetLevel=1;snapshot.modules[3].dueTurn=13
  expect(h.canScheduleUpgrade.value).toBe(false)
  expect(h.upgradeTitle(snapshot.modules[3])).toBe('Melhoria em andamento · nível 1')
  expect(h.remainingUpgradeTurns(snapshot.modules[3])).toBe(3)
  expect(h.upgradeProgress(snapshot.modules[3])).toBe(2)
  snapshot.modules[3].targetLevel=null
  Object.assign(snapshot.modules[3],{level:5,upgradeCostCents:null})
  expect(h.canScheduleUpgrade.value).toBe(false)
 })
 it('mantém o endpoint de melhoria, cancelamento e retry idempotente',async()=>{
  const {h,calls,failNext}=dossier()
  await h.openFacility('depot')
  failNext()
  await h.scheduleUpgrade('depot')
  expect(h.pending.value).not.toBeNull()
  expect(h.upgradeDisabled.value).toBe(true)
  await h.run()
  expect(calls[0]).toEqual(calls[1])
  expect(calls[0]).toMatchObject({url:'/api/v1/games/g/headquarters/modules/depot/upgrade',body:{expectedVersion:5,requestId:'request-1'}})
  expect(h.pending.value).toBeNull()
  await h.cancelQueued('order-id')
  expect(calls[2].url).toBe('/api/v1/games/g/orders/order-id/cancel')
 })
 it('integra componentes e mantém ações de frota, kits, cancelamento e nível máximo',()=>{
  expect(source).toContain('<FacilityHeader ref="facilityHeading"')
  expect(source).toContain('v-model:open="upgradeOpen"')
  expect(source).toContain('<UpgradeComparison :metrics="upgradeMetrics(facilityDetail)"')
  expect(source).toContain('@click="openSection(\'garage\')"')
  expect(source).toContain('@click="openSection(\'inventory\')"')
  expect(source).toContain('@remove="cancelQueued"')
  expect(source).toContain(':disabled="upgradeDisabled"')
  expect(source).toContain('Nível máximo atingido.')
 })
 it('a gaveta renderiza o estado ARIA e oculta as ações até ser expandida',async()=>{
  const filename='apps/web/components/FacilityUpgradeDrawer.vue'
  const {descriptor}=parse(readFileSync(filename,'utf8'),{filename})
  const compiled=compileScript(descriptor,{id:'drawer-test',inlineTemplate:true})
  const code=ts.transpileModule(compiled.content,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  const module={exports:{} as any}
  runInNewContext(code,{module,exports:module.exports,require:createRequire(import.meta.url)})
  const drawer=module.exports.default
  const render=(open:boolean)=>renderToString(createSSRApp({render:()=>h(drawer,{title:'Melhoria',open},{default:()=>h('p','Detalhes'),actions:()=>h('button','Agendar')})}))
  const closed=await render(false),opened=await render(true)
  expect(closed).toContain('aria-expanded="false"')
  expect(closed).toContain('display:none')
  expect(opened).toContain('aria-expanded="true"')
  expect(opened).not.toContain('display:none')
  expect(opened).toContain('Agendar')
 })
})
