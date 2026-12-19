import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ts from 'typescript'
import { kitArtwork, conditionTone } from '../apps/web/utils/headquartersPresentation.ts'
import { kitCatalogGroups, kitPurchaseIssue } from '../apps/web/composables/companyUi.ts'

const kitCategories=['combat','sniper','explosives','drone','medical','communication']
const vehicles=['car','helicopter','airplane'].flatMap(type=>[1,2,3].map(n=>type+'-'+n))
const logistics=readFileSync('apps/web/components/LogisticsPanel.vue','utf8')
const garage=readFileSync('apps/web/components/GaragePanel.vue','utf8')
describe('Recursos ilustrados da sede',()=>{
 it('usa as seis artes existentes, sem URL inexistente para kits legados',()=>{
  for(const category of kitCategories){
   const path=kitArtwork(category)!
   expect(path).toBe('/images/kits/'+category+'.webp')
   const bytes=readFileSync('apps/web/public'+path)
   expect(bytes.subarray(8,12).toString()).toBe('WEBP')
  }
  for(const legacy of ['recon','technical','logistics','unknown'])expect(kitArtwork(legacy)).toBeUndefined()
  for(const id of vehicles){
   const bytes=readFileSync('apps/web/public/images/vehicles/'+id+'.webp')
   expect(bytes.subarray(8,12).toString()).toBe('WEBP')
  }
 })
 it('sinaliza condição e suprimentos sem reinterpretar o status de aptidão do servidor',()=>{
  expect(conditionTone(0,40)).toBe('danger')
  expect(conditionTone(39,40)).toBe('warning')
  expect(conditionTone(40,40)).toBe('normal')
  expect(conditionTone(10,10)).toBe('normal')
  expect(conditionTone(19,20)).toBe('warning')
  expect(conditionTone(20,20)).toBe('normal')
  expect(logistics).toContain(':status="kitBadgeStatus(kit)"')
 })
 it('mantém os ids dos cards e os comandos de compra, venda e cancelamento',()=>{
  expect(logistics).toContain(":id=\"'logistics-k-'+kit.id\"")
  expect(logistics).toContain("run('/equipment/purchases',{catalogId:kit.id,quantity:Number(quantity.value)})")
  expect(logistics).toContain("locked||!['available','maintenance'].includes(kit.status)||!!kit.missionId||!!scheduled(kit.id).length")
  expect(logistics).toContain('@remove="cancelQueued"')
  expect(garage).toContain(":id=\"'garage-fleet-'+vehicle.id\"")
  expect(garage).toContain(":id=\"'garage-model-'+model.id\"")
  expect(garage).toContain('model.requiredGarageLevel<=garage.level')
  expect(garage).toContain('locked||arrears||spendable<model.priceCents')
  expect(garage).toContain('emit(\'purchase\',model)')
  expect(garage).toContain('emit(\'sell\',vehicle)')
  expect(garage).toContain('emit(\'cancel\',$event)')
  expect(garage).toContain('vehicle.status!==\'available\'||!!maintenance(vehicle.id).length')
 })
 it('preserva a separação do catálogo e dos recursos adquiridos',()=>{
  expect(logistics).toContain('v-show="kitView===\'owned\'" id="depot-inventory-view"')
  expect(logistics).toContain('v-show="kitView===\'catalog\'" id="depot-catalog-view"')
  expect(garage).toContain('v-show="view===\'owned\'" id="garage-fleet-view"')
  expect(garage).toContain('v-show="view===\'catalog\'" id="garage-catalog-view"')
  expect(readFileSync('apps/web/pages/index.vue','utf8')).toContain("navigate('infrastructure','catalog')\">Comprar kits")
 })
 it('renderiza os dois controles e a seleção acessível das abas compartilhadas',async()=>{
  const filename='apps/web/components/ResourceViewTabs.vue'
  const {descriptor}=parse(readFileSync(filename,'utf8'),{filename})
  const compiled=compileScript(descriptor,{id:'resource-tabs',inlineTemplate:true})
  const code=ts.transpileModule(compiled.content,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  const module={exports:{} as any}
  runInNewContext(code,{module,exports:module.exports,require:createRequire(import.meta.url)})
  const html=await renderToString(createSSRApp({render:()=>h(module.exports.default,{view:'catalog',ownedLabel:'Meus kits',catalogLabel:'Comprar kits',ownedCount:3,catalogCount:6,ownedId:'stock',catalogId:'catalog',label:'Depósito'})}))
  expect(html).toContain('aria-pressed="false" aria-controls="stock"')
  expect(html).toContain('aria-pressed="true" aria-controls="catalog"')
  expect(html).toContain('Meus kits')
  expect(html).toContain('Comprar kits')
 })
 for(const name of ['ResourceCard','ResourceViewTabs','GarageVehicleHeader']){
  it(name+' compila o componente de apresentação e estilos',()=>{
   const filename='apps/web/components/'+name+'.vue'
   const {descriptor,errors}=parse(readFileSync(filename,'utf8'),{filename})
   expect(errors).toEqual([])
   expect(()=>compileScript(descriptor,{id:name,inlineTemplate:true,fs:{fileExists:existsSync,readFile:path=>readFileSync(path,'utf8')}})).not.toThrow()
   for(const style of descriptor.styles)expect(compileStyle({source:style.content,filename,id:'data-v-'+name,scoped:true}).errors).toEqual([])
  })
 }
})
function depot(){
 const props={game:{id:'g',stateVersion:5,cashCents:10000},section:'inventory',kitNavigation:null as any}
 const focus:string[]=[]
 const callbacks:any[]=[]
 const snapshot={stateVersion:5,headquarters:{arrearsCents:0},load:2,loadCapacity:6,inventory:[{id:'owned-kit',category:'combat'}],
  catalog:[{id:'combat-1',category:'combat',quality:1,weight:1,priceCents:100},{id:'combat-2',category:'combat',quality:2,weight:2,priceCents:200}],
  pendingOrders:[{kind:'purchase',costCents:100,command:{catalogId:'combat-1',quantity:2}}]}
 const ctx:any={
  defineProps:()=>props,defineEmits:()=> (event:string,value:string)=>{if(event==='update:section')props.section=value},
  useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),ref:(value:any)=>({value}),
  computed:(fn:any)=>typeof fn==='function'?{get value(){return fn()}}:{get value(){return fn.get()},set value(v){fn.set(v)}},
  useState:(_:string,init:any)=>({value:init()}),
  watch:(sources:any,callback:any,options:any)=>{if(options?.flush==='post')callbacks.push(callback)},
  onMounted:()=>{},kitCatalogGroups,kitPurchaseIssue,nextTick:async()=>{},
  document:{getElementById:(id:string)=>({focus:()=>focus.push(id)})}
 }
 const script=logistics.split('<script setup lang="ts">')[1].split('</script>')[0]
 runInNewContext(ts.transpileModule(script+';globalThis.h={data,kitView,setKitView,kitCategory,selectedKit,openPurchase,plannedLoad,freeLoad,kitLimit,purchaseIssue,kitStatus,kitBadgeStatus,pendingPurchases};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx)
 const h=ctx.h;h.data.value=snapshot;h.pendingPurchases.value={focus:()=>focus.push('pending')}
 return {h,props,snapshot,focus,navigate:()=>callbacks[0]([props.kitNavigation,true,'inventory',props.section])}
}
describe('Navegação e regras preservadas no depósito',()=>{
 it('usa as rotas reais de estoque e catálogo para não esconder os destinos da agenda',()=>{
  const {h,props}=depot()
  expect(h.kitView.value).toBe('owned')
  h.setKitView('catalog');expect(props.section).toBe('catalog')
  expect(h.kitView.value).toBe('catalog')
  h.openPurchase('combat');expect(h.selectedKit.value.id).toBe('combat-1')
  h.setKitView('owned');expect(props.section).toBe('inventory')
  expect(h.kitCategory.value).toBe('')
 })
 it('mantém os atalhos de missão para compra, ordem pendente e recurso próprio',async()=>{
  const {h,props,focus,navigate}=depot()
  props.section='catalog';props.kitNavigation={category:'combat'};await navigate()
  expect(h.selectedKit.value.id).toBe('combat-1')
  props.kitNavigation={category:'combat',catalogId:'combat-1'};await navigate()
  expect(focus).toEqual(['pending'])
  props.section='inventory';props.kitNavigation={category:'combat'};await navigate()
  expect(focus).toEqual(['pending','logistics-k-owned-kit'])
 })
 it('contabiliza espaço comprometido e impede compras por saldo, atraso e capacidade',()=>{
  const {h,snapshot,props}=depot()
  expect(h.plannedLoad.value).toBe(4)
  expect(h.freeLoad.value).toBe(2)
  h.openPurchase('combat')
  expect(h.kitLimit.value).toBe(2)
  props.game.cashCents=100
  expect(h.purchaseIssue.value).toBe('Caixa insuficiente para esta compra.')
  snapshot.headquarters.arrearsCents=1
  expect(h.purchaseIssue.value).toBe('Quite a manutenção da sede antes de comprar.')
  expect(h.kitStatus({status:'maintenance',task:'refurbish',ready:true})).toBe('Em reparo e reposição · apto para envio')
  expect(h.kitBadgeStatus({status:'available',ready:false})).toBe('unready')
  expect(h.kitStatus({status:'available',ready:false})).toBe('No depósito · não apto para envio')
 })
})
