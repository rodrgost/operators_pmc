import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import {computed,nextTick,ref,watch} from 'vue'
function fixture(requiredEquipment:string[]=[]){
 let status='available'
 let missions:any[]=[]
 let inventory:{id:string;category:string;ready:boolean}[]=[]
 let pendingOrders:{kind:string;target:string;command?:{equipmentIds:string[]}}[]=[]
 const store:Record<string,any>={}
 const contract=()=>({id:'c',title:'Escolta',status,requiredEquipment})
 const staff={operators:[{id:'a',availability:'available'},{id:'b',availability:'available'}],squads:[{id:'s',ready:true,memberIds:['a','b'],leaderId:'a',directives:{posture:'balanced',priority:'team_safety',riskTolerance:'medium',withdrawalPolicy:'normal'}}]}
 const context:any={useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),useNavigationNews:()=>({markRead:()=>{},status:()=>undefined}),defineProps:()=>({game:{id:'g'},mode:'contracts'}),defineEmits:()=>()=>{},ref,computed,useState:(key:string,init:any)=>store[key]??(store[key]=ref(init())),watch,nextTick,scrollCampaignElement:()=>{},onMounted:()=>{},onBeforeUnmount:()=>{},crypto:{randomUUID:()=> 'request'},$fetch:async(path:string,options:any={})=>{
  if(path.endsWith('/plan'))return {valid:true}
  if(options.method){status='accepted';return {action:'accept'}}
  if(path.endsWith('/personnel'))return staff
  return {contracts:[contract()],missions,decisions:[],stateVersion:1,logistics:{inventory},pendingOrders}
 }}
 const source=readFileSync('apps/web/components/OperationsPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'')
 runInNewContext(ts.transpileModule(source+';globalThis.h={refresh,plan,run,planBody,equipmentIds,selectedContract,missionContext,preparationStep,preview,availableSquads};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context)
 staff.squads.unshift({...staff.squads[0],id:'unready',ready:false})
 return {h:context.h,contract,setMissions:(value:any[])=>missions=value,setStatus:(value:string)=>status=value,
  setInventory:(value:typeof inventory)=>inventory=value,setPendingOrders:(value:typeof pendingOrders)=>pendingOrders=value}
}
it('jornada: aceitar preserva equipe e kits e revisa o plano para confirmar a mobilização',async()=>{
 const {h,contract}=fixture();await h.refresh();h.plan(contract());h.equipmentIds.value=['kit'];h.preparationStep.value='plan'
 const before=JSON.parse(JSON.stringify(h.planBody()));await h.run('/contracts/c/accept');await h.refresh()
 expect(JSON.parse(JSON.stringify(h.planBody()))).toEqual(before);expect(h.selectedContract.value.status).toBe('accepted');expect(h.preparationStep.value).toBe('launch');expect(JSON.parse(JSON.stringify(h.preview.value.body))).toEqual(before);expect(h.missionContext.value.contractId).toBe('c')
})
it('jornada: contrato expirado encerra o rascunho e remove o atalho de retorno',async()=>{
 const {h,contract,setStatus}=fixture();await h.refresh();h.plan(contract());setStatus('expired');await h.refresh()
 expect(h.selectedContract.value).toBeNull();expect(h.missionContext.value).toBeNull()
})
it('relatórios: resposta tardia não substitui a missão selecionada',async()=>{
 const requests:any[]=[],source=readFileSync('apps/web/components/OperationsPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'')
 const ctx:any={useNavigationNews:()=>({markRead:()=>{}}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),defineProps:()=>({game:{id:'g'},mode:'operations'}),defineEmits:()=>()=>{},ref:(value:any)=>({value}),computed:(x:any)=>typeof x==='function'?{get value(){return x()}}:{get value(){return x.get()},set value(v){x.set(v)}},useState:(_k:string,init:any)=>({value:init()}),watch:()=>{},onMounted:()=>{},onBeforeUnmount:()=>{},$fetch:()=>new Promise(resolve=>requests.push(resolve))}
 runInNewContext(ts.transpileModule(source+';globalThis.h={details,reports,departure,reportsLoading}',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx)
 const a=ctx.h.details({id:'a'}),b=ctx.h.details({id:'b'})
 requests[2]({intelligenceAtDeparture:'b'});requests[3]([{id:'b-report'}]);await b
 requests[0]({intelligenceAtDeparture:'a'});requests[1]([{id:'a-report'}]);await a
 expect(ctx.h.departure.value).toBe('b');expect(ctx.h.reports.value[0].id).toBe('b-report');expect(ctx.h.reportsLoading.value).toBe(false)
})

it('jornada: oculta equipe pendente ou em missão e limpa a seleção antiga',async()=>{
 const {h,contract,setMissions}=fixture()
 await h.refresh();h.plan(contract())
 expect(h.availableSquads.value.map((s:any)=>s.id)).toEqual(['s'])
 expect(h.planBody().squadId).toBe('s')
 setMissions([{squadId:'s',status:'returning'}]);await h.refresh()
 expect(h.availableSquads.value).toHaveLength(0)
 expect(h.planBody().squadId).toBe('')
 expect(h.planBody().memberIds).toHaveLength(0)
})

it('jornada: marca um kit obrigatório apto por categoria e preserva as escolhas manuais',async()=>{
 const {h,contract,setInventory,setPendingOrders}=fixture(['combat','medical'])
 const readyCombat={id:'combat-ready',category:'combat',ready:true}
 const otherCombat={id:'combat-other',category:'combat',ready:true}
 const optional={id:'recon',category:'recon',ready:true}
 const inventory=[
  {id:'combat-damaged',category:'combat',ready:false},
  {id:'combat-queued',category:'combat',ready:true},
  {id:'combat-service',category:'combat',ready:true},
  readyCombat,otherCombat,optional,
 ]
 setInventory(inventory)
 setPendingOrders([
  {kind:'start',target:'other-contract',command:{equipmentIds:['combat-queued']}},
  {kind:'maintenance',target:'combat-service'},
 ])
 await h.refresh()
 h.plan(contract())
 expect(h.planBody().equipmentIds).toEqual([])

 h.preparationStep.value='kits'
 await nextTick()
 expect(h.planBody().equipmentIds).toEqual(['combat-service'])

 h.equipmentIds.value=['recon']
 h.preparationStep.value='team'
 await nextTick()
 h.preparationStep.value='kits'
 await nextTick()
 expect(h.planBody().equipmentIds).toEqual(['recon'])

 setInventory([...inventory,{id:'medical-ready',category:'medical',ready:true}])
 await h.refresh()
 expect(h.planBody().equipmentIds).toEqual(['recon','medical-ready'])
})
