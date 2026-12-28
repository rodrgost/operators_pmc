import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { parse, compileScript } from 'vue/compiler-sfc'
import * as vue from 'vue'
import ts from 'typescript'
import { setup } from './online-helpers.ts'
import * as presentation from '../apps/web/utils/headquartersPresentation.ts'
import * as gameLabels from '../apps/web/utils/gameLabels.ts'
import * as status from '../apps/web/utils/gameStatus.ts'
import * as companyUi from '../apps/web/composables/companyUi.ts'
import { formatCampaignDuration, formatCampaignTurn } from '../apps/web/utils/campaignTime.ts'
import { transportLoadCapacity } from '../packages/engine/logistics.ts'

// Real Vue components mounted with a lightweight host tree, rather than a browser.
// The native dialog and transient feedback overlays are boundary stubs; the game API is real.
type HostNode={
 tag:string;text:string;props:Record<string,any>;style:Record<string,any>;children:HostNode[];parent:HostNode|null;
 tagName:string;value:string;addEventListener:()=>void;removeEventListener:()=>void;focus:()=>void
}
const make=(tag:string,text=''):HostNode=>({tag,text,props:{},style:{display:''},children:[],parent:null,tagName:tag.toUpperCase(),value:'',addEventListener(){},removeEventListener(){},focus(){}})
function remove(node:HostNode){if(node.parent){const index=node.parent.children.indexOf(node);if(index>=0)node.parent.children.splice(index,1);node.parent=null}}
const renderer=vue.createRenderer<HostNode,HostNode>({
 createElement:tag=>make(tag),
 createText:text=>make('#text',text),createComment:text=>make('#comment',text),
 patchProp:(el,key,_prev,next)=>{el.props[key]=next;if(key==='value')el.value=String(next??'')},
 insert:(node,parent,anchor)=>{remove(node);node.parent=parent;const i=anchor?parent.children.indexOf(anchor):-1;if(i<0)parent.children.push(node);else parent.children.splice(i,0,node)},
 remove,parentNode:node=>node.parent,nextSibling:node=>node.parent?.children[node.parent.children.indexOf(node)+1]??null,
 setText:(node,text)=>{node.text=text},setElementText:(node,text)=>{node.text=text;node.children=[]},
 setScopeId:(node,id)=>{node.props[id]=''},
})
const text=(node:HostNode):string=>node.tag==='#comment'?'':node.text+node.children.map(text).join('')
function descendants(node:HostNode,visible=true):HostNode[]{
 if(visible&&node.style.display==='none')return []
 return [node,...node.children.flatMap(child=>descendants(child,visible))]
}
function byId(root:HostNode,id:string,visible=true){return descendants(root,visible).find(node=>node.props.id===id)}
function button(root:HostNode,label:string){const found=descendants(root).find(node=>node.tag==='button'&&text(node).includes(label));expect(found,'button '+label).toBeDefined();return found!}
function click(node:HostNode){
 expect(node.props.disabled).not.toBe(true)
 expect(typeof node.props.onClick).toBe('function')
 node.props.onClick({preventDefault(){},stopPropagation(){},target:node,currentTarget:node})
}
async function settle(){for(let i=0;i<12;i++){await new Promise<void>(resolve=>setImmediate(resolve));await vue.nextTick()}}

async function fixture(){
 const session=setup()
 const created=await session.call('/games',{requestId:'ui-create',name:'UI PMC',seed:'ui-final-review'})
 expect(created.status).toBe(201)
 const game=vue.ref(created.data),section=vue.ref('headquarters')
 const root=make('root'),components=new Map<string,any>(),requestPaths:string[]=[]
 const state=new Map<string,any>()
 const globals={
  ...vue,...presentation,...gameLabels,...companyUi,formatCampaignDuration,formatCampaignTurn,
  useState:(key:string,initial:()=>any)=>{if(!state.has(key))state.set(key,vue.ref(initial()));return state.get(key)},
  useActionFeedback:()=>({feedbackTarget:vue.ref(''),captureAction:()=>{}}),
  document:{getElementById:(id:string)=>byId(root,id,false)??null},
  crypto:{randomUUID:(()=>{let id=0;return ()=>`ui-review-${++id}`})()},
  $fetch:async(url:string,options:any={})=>{
   const path=url.replace('/api/v1','')
   if(options.method)requestPaths.push(path)
   const response=await session.call(path,options.body)
   if(response.status>=400)throw {status:response.status,data:response.data}
   return response.data
  },
 }
 function component(name:string):any{
  if(components.has(name))return components.get(name)
  const filename=resolve('apps/web/components',name+'.vue')
  const {descriptor,errors}=parse(readFileSync(filename,'utf8'),{filename})
  expect(errors).toEqual([])
  const compiled=compileScript(descriptor,{id:'ui-'+name,inlineTemplate:true,isProd:true,
   fs:{fileExists:existsSync,readFile:p=>readFileSync(p,'utf8')},
   templateOptions:{compilerOptions:{hoistStatic:false}}})
  const code=ts.transpileModule(compiled.content,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  const module={exports:{} as any}
  function require(path:string){
   if(path==='vue')return vue
   if(path.endsWith('.vue'))return {default:component(basename(path,'.vue'))}
   if(path.endsWith('campaignTime'))return {formatCampaignDuration,formatCampaignTurn}
   if(path.endsWith('headquartersPresentation'))return presentation
   if(path.endsWith('gameLabels'))return gameLabels
   if(path.endsWith('gameStatus'))return status
   if(path.endsWith('engine/logistics.ts'))return {transportLoadCapacity}
   throw Error('Unsupported test dependency: '+path+' in '+dirname(filename))
  }
  runInNewContext(code,{...globals,module,exports:module.exports,require,console})
  components.set(name,module.exports.default)
  return module.exports.default
 }
 const app=renderer.createApp({setup(){return ()=>vue.h(component('LogisticsPanel'),{
  game:game.value,section:section.value,'onUpdate:section':(route:string)=>{section.value=route},
  onChanged:async()=>{game.value=(await session.call('/games/'+game.value.id)).data},
 })}})
 // These components are not altered in this phase, but their slots/events are exercised.
 Object.assign(app.config.globalProperties,{...presentation,...gameLabels,...companyUi,formatCampaignDuration,formatCampaignTurn})
 app.component('ActionFeedback',{render:()=>null})
 app.component('FocusDialog',vue.defineComponent({props:{title:String},setup(props,{slots}){return ()=>vue.h('div',{role:'dialog'},[props.title,slots.default?.(),slots.footer?.()])}}))
 app.component('KitCatalogEffects',{render:()=>null})
 for(const name of ['FacilityCard','FacilityHeader','FacilityUpgradeDrawer','UpgradeComparison','CapacityBar','ResourceArtwork','ResourceCard','ResourceViewTabs','ConditionIndicator','GaragePanel','GarageVehicleHeader','RecoveryServiceEstimate','StateBadge','GameIcon','GameLabel','PendingOrderNotice'])app.component(name,component(name))
 app.mount(root)
 await settle()
 return {root,section,game,session,requestPaths,close(){app.unmount();session.db.close()}}
}
describe('Revisão integrada: Vue e API real',()=>{
 it('exibe previsão proporcional dos kits e veículos adquiridos usando a API real',async()=>{
  const f=await fixture()
  try{
   const path='/games/'+f.game.value.id
   const order=async(route:string,requestId:string,body:any={})=>f.session.call(path+route,{requestId,expectedVersion:(await f.session.call(path)).data.stateVersion,...body})
   await order('/equipment/purchases','recovery-kit',{catalogId:'combat-1'})
   await order('/garage/purchases','recovery-car',{catalogId:'car-1'})
   await order('/advance','deliver',{turns:4,stopOnImportant:false})
   f.session.db.prepare('UPDATE online_equipment SET condition=40,supplies=20').run()
   f.session.db.prepare('UPDATE online_vehicles SET condition=70').run()
   f.game.value=(await f.session.call(path)).data
   f.section.value='inventory';await settle()
   expect(text(f.root)).toContain('Prazo após iniciar')
   expect(text(f.root)).toContain('Próximo dia de serviço')
   expect(text(f.root)).toContain('reparo e reposição')
   expect(text(f.root)).toContain('4 dias')
   f.section.value='garage';await settle()
   expect(text(f.root)).toContain('Reparo na garagem')
   expect(text(f.root)).toContain('2 dias')
  }finally{f.close()}
 })
 it('percorre as seis instalações, instala inteligência por ordem agendada e cancela sem débito',async()=>{
  const f=await fixture()
  try{
   const ids=['administration','operations','depot','intelligence','infirmary','garage']
   const initialCash=f.game.value.cashCents
   for(const id of ids){
    click(byId(f.root,'logistics-m-'+id)!)
    await settle()
    expect(f.section.value).toBe('facility'+id)
    expect(byId(f.root,'facility-heading')).toBeDefined()
    const toggle=descendants(f.root).find(n=>n.props['aria-expanded']===false)!
    expect(toggle).toBeDefined()
    click(toggle);await settle()
    expect(text(f.root)).toContain('Próximo')
    if(id==='intelligence'){
     click(button(f.root,'Agendar instalação'));await settle()
     expect(f.requestPaths.at(-1)).toContain('/headquarters/modules/intelligence/upgrade')
     expect(text(f.root)).toContain('Melhoria agendada')
     click(button(f.root,'Remover'));await settle()
     expect(f.requestPaths.at(-1)).toMatch(/\/orders\/.+\/cancel$/)
     expect(f.game.value.cashCents).toBe(initialCash)
    }
    click(button(f.root,'Voltar às instalações'));await settle()
    expect(f.section.value).toBe('headquarters')
   }
  }finally{f.close()}
 })
 it('compra kit e veículo pelo catálogo, mostra ordem, capacidade comprometida e volta pelos dossiês',async()=>{
  const f=await fixture()
  try{
   click(byId(f.root,'logistics-m-depot')!);await settle()
   click(button(f.root,'Gerenciar kits'));await settle()
   expect(f.section.value).toBe('inventory')
   click(button(f.root,'Comprar kits'));await settle()
   expect(f.section.value).toBe('catalog')
   expect(byId(f.root,'depot-inventory-view')).toBeUndefined()
   expect(byId(f.root,'depot-catalog-view')).toBeDefined()
   click(button(f.root,'Combate'));await settle()
   const form=byId(f.root,'depot-kit-purchase')!
   expect(form).toBeDefined()
   form.props.onSubmit({preventDefault(){}})
   await settle()
   expect(f.requestPaths.at(-1)).toContain('/equipment/purchases')
   expect(text(byId(f.root,'depot-catalog-view')!)).toContain('Compra agendada')
   const snapshot=(await f.session.call('/games/'+f.game.value.id+'/logistics')).data
   expect(snapshot.pendingOrders.some((order:any)=>order.kind==='purchase')).toBe(true)
   click(button(f.root,'Voltar à instalação'));await settle()
   expect(f.section.value).toBe('facilitydepot')
   const reserved=snapshot.load+snapshot.catalog.find((model:any)=>model.id==='combat-1').weight
   expect(text(f.root)).toContain(reserved+'/'+snapshot.loadCapacity)
   click(button(f.root,'Voltar às instalações'));await settle()
   expect(text(byId(f.root,'logistics-m-depot')!)).toContain(reserved+'/'+snapshot.loadCapacity)
   click(byId(f.root,'logistics-m-garage')!);await settle()
   click(button(f.root,'Gerenciar frota'));await settle()
   expect(f.section.value).toBe('garage')
   click(button(f.root,'Comprar veículos'));await settle()
   const first=byId(f.root,'garage-model-car-1')!
   const locked=byId(f.root,'garage-model-helicopter-1')!
   expect(text(locked)).toContain('Requer Garagem nível 2')
   expect(descendants(locked).some(n=>n.tag==='button'&&text(n).includes('Agendar compra'))).toBe(false)
   click(button(first,'Agendar compra'));await settle()
   expect(f.requestPaths.at(-1)).toContain('/garage/purchases')
   expect(text(first)).toContain('Compra agendada')
   click(button(f.root,'Voltar à instalação'));await settle()
   expect(f.section.value).toBe('facilitygarage')
   click(button(f.root,'Voltar às instalações'));await settle()
   expect(f.section.value).toBe('headquarters')
  }finally{f.close()}
 })
})
