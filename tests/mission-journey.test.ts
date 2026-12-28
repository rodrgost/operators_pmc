import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import {computed,nextTick,ref,watch} from 'vue'
import {maxFormationSize,missionOperatorEligible,missionReadiness} from '../apps/web/composables/missionReadiness.ts'
import {formationSeats,missingSpecialties,teamStrengths} from '../apps/web/utils/formationTeam.ts'
import {missionKitEffects,returnCapacity,transportOperatorCapacity} from '../apps/web/utils/missionKitEffects.ts'
import {vehicleCatalog} from '../packages/engine/garage.ts'
import {formationFamiliarity} from '../packages/engine/personnel.ts'
import {missionFitWeights,missionFitScore} from '../apps/web/utils/missionFitScore.ts'
function fixture(requiredEquipment:string[]=[]){
 let status='available'
 let missions:any[]=[]
 let inventory:{id:string;category:string;ready:boolean}[]=[]
 let pendingOrders:{kind:string;target:string;command?:{equipmentIds?:string[];memberIds?:string[]}}[]=[]
 let returnObjective:any,fleet:any[]=[]
 const store:Record<string,any>={}
 const contract=()=>({id:'c',title:'Escolta',type:'escort',minimumOperators:2,status,requiredEquipment,returnObjective})
 const staff={operators:[{id:'a',name:'Ana',employment:{},availability:'available',attributes:{combat:90,leadership:90,perception:90,endurance:90,stealth:90,technical:90}},{id:'b',name:'Bia',employment:{},availability:'available',attributes:{combat:60,leadership:60,perception:60,endurance:60,stealth:60,technical:60}},{id:'c',name:'Caio',employment:{},availability:'mission'}],squads:[],familiarity:[{operator_low:'a',operator_high:'b',score:60}]}
 const context:any={maxFormationSize,missionKitEffects,transportOperatorCapacity,returnCapacity,formationSeats,missingSpecialties,teamStrengths,clientReturnVehicle:()=>undefined,vehicleSupportsMission:()=>true,missionOperatorEligible,missionReadiness,formationFamiliarity,missionFitWeights,missionFitScore,useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),useNavigationNews:()=>({markRead:()=>{},status:()=>undefined}),defineProps:()=>({game:{id:'g'},mode:'contracts'}),defineEmits:()=>()=>{},ref,computed,useState:(key:string,init:any)=>store[key]??(store[key]=ref(init())),watch,nextTick,scrollCampaignElement:()=>{},onMounted:()=>{},onBeforeUnmount:()=>{},crypto:{randomUUID:()=> 'request'},$fetch:async(path:string,options:any={})=>{
  if(path.endsWith('/plan'))return {valid:true}
  if(options.method){status='accepted';return {action:'accept'}}
  if(path.endsWith('/personnel'))return staff
  return {contracts:[contract()],missions,decisions:[],stateVersion:1,logistics:{inventory,garage:{fleet}},pendingOrders}
 }}
 const source=readFileSync('apps/web/components/OperationsPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'')
 runInNewContext(ts.transpileModule(source+';globalThis.h={refresh,plan,run,planBody,equipmentIds,selectedContract,missionContext,preparationStep,preview,formationOptions,members,leader,deputy,toggleMember,syncLeadership,appointLeader,stepDone,seatPlan,familiarity,formationNotice,repeatFormation};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context)
 return {h:context.h,contract,staff,setMissions:(value:any[])=>missions=value,setStatus:(value:string)=>status=value,
  setTransport:(objective:any,vehicles:any[])=>{returnObjective=objective;fleet=vehicles},
  setInventory:(value:typeof inventory)=>inventory=value,setPendingOrders:(value:typeof pendingOrders)=>pendingOrders=value}
}
it('jornada: aceitar preserva equipe e kits e revisa o plano para confirmar a mobilização',async()=>{
 const {h,contract}=fixture();await h.refresh();h.plan(contract());h.toggleMember(h.formationOptions.value[0]);h.toggleMember(h.formationOptions.value[1]);h.leader.value='a';h.deputy.value='b';h.equipmentIds.value=['kit'];h.preparationStep.value='plan'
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

it('jornada: seleção direta sem equipe, mantém os aptos e limpa somente os papéis inválidos',async()=>{
 const {h,contract,staff,setPendingOrders}=fixture()
 await h.refresh();h.plan(contract())
 expect(h.planBody().memberIds).toEqual([])
 expect(h.formationOptions.value.map((o:any)=>o.id)).toEqual(['a','b','c'])
 expect(h.formationOptions.value[0].fit).toBeGreaterThan(h.formationOptions.value[1].fit)
 expect(h.planBody()).not.toHaveProperty('squadId')
 expect(h.planBody()).not.toHaveProperty('reinforcementIds')
 const get=(id:string)=>h.formationOptions.value.find((o:any)=>o.id===id)
 h.toggleMember(get('c'));expect(h.members.value).toEqual([])
 h.toggleMember(get('a'));h.toggleMember(get('b'));h.leader.value='a';h.deputy.value='b'
 expect(h.familiarity.value).toBe(60)
 setPendingOrders([{kind:'start',target:'other-contract',command:{memberIds:['a']}}]);await h.refresh()
 expect(h.planBody().memberIds).toEqual(['b'])
 expect(h.planBody().leaderId).toBeUndefined()
 expect(h.planBody().deputyId).toBe('b')
 expect(h.formationNotice.value).toContain('indisponível')
 h.leader.value='b';h.syncLeadership();expect(h.planBody().deputyId).toBeNull()
 staff.operators[2].availability='available';await h.refresh()
 h.toggleMember(get('c'));expect(h.planBody().memberIds).toEqual(['b','c'])
 h.toggleMember(get('b'));expect(h.planBody().leaderId).toBeUndefined()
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

it('jornada: limite total de formação, sem distinção de especialidade ou equipe',async()=>{
 const {h,contract,staff}=fixture()
 for(let i=0;i<9;i++)staff.operators.push({id:'extra-'+i,name:'Operador '+i,employment:{},availability:'available'} as any)
 await h.refresh();h.plan(contract())
 for(const operator of h.formationOptions.value)h.toggleMember(operator)
 expect(h.members.value).toHaveLength(maxFormationSize)
 h.toggleMember(h.formationOptions.value.find((o:any)=>o.id===h.members.value[0]))
 expect(h.members.value).toHaveLength(maxFormationSize-1)
})

it('jornada: reaproveita a última formação, substitui indisponíveis e preserva liderança válida',async()=>{
 const {h,contract,staff,setMissions}=fixture()
 staff.operators[0].availability='recovery_needed'
 staff.operators[2].availability='available'
 setMissions([{crew:[{operatorId:'a'},{operatorId:'b'}],leaderId:'a',deputyId:'b'}])
 await h.refresh();h.plan(contract());h.repeatFormation()
 expect(h.planBody()).toMatchObject({memberIds:['b','c'],leaderId:'c',deputyId:'b'})
 expect(h.formationNotice.value).toContain('1 substituído')
 staff.operators[2].availability='mission';await h.refresh();h.repeatFormation()
 expect(h.planBody().memberIds).toEqual(['b'])
 expect(h.formationNotice.value).toContain('faltam operadores')
})

it('jornada: as vagas da equipe seguem o transporte disponível e os lugares reservados',async()=>{
 const {h,contract,staff,setMissions,setTransport}=fixture()
 for(let i=0;i<4;i++)staff.operators.push({id:'extra-'+i,name:'Operador '+i,employment:{},availability:'available'} as any)
 const helicopter=vehicleCatalog.find(vehicle=>vehicle.type==='helicopter')!
 setTransport({kind:'passengers',people:helicopter.operatorCapacity-3,modes:['helicopter']},[{id:'v',catalogId:helicopter.id,name:'Helicóptero',type:'helicopter',ready:true}])
 setMissions([{crew:['extra-0','extra-1','extra-2','a','b'].map(operatorId=>({operatorId})),leaderId:'a',deputyId:'b'}])
 await h.refresh();h.plan(contract())
 expect(h.seatPlan.value).toMatchObject({limit:3,transport:'Helicóptero',short:false})
 for(const operator of h.formationOptions.value)h.toggleMember(operator)
 expect(h.members.value).toHaveLength(3)
 h.repeatFormation()
 expect(h.planBody()).toMatchObject({memberIds:['a','b','extra-0'],leaderId:'a',deputyId:'b'})
 expect(h.formationNotice.value).toContain('2 sem lugar no transporte')
})

it('jornada: tocar no retrato define o líder e o anterior assume a vaga de substituto livre',async()=>{
 const {h,contract,staff}=fixture();staff.operators[2].availability='available'
 await h.refresh();h.plan(contract())
 for(const operator of h.formationOptions.value)h.toggleMember(operator)
 h.appointLeader('b');expect(h.planBody()).toMatchObject({leaderId:'b',deputyId:null})
 h.appointLeader('a');expect(h.planBody()).toMatchObject({leaderId:'a',deputyId:'b'})
 h.appointLeader('c');expect(h.planBody()).toMatchObject({leaderId:'c',deputyId:'b'})
 h.appointLeader('b');expect(h.planBody()).toMatchObject({leaderId:'b',deputyId:'c'})
 h.appointLeader('ausente');expect(h.planBody().leaderId).toBe('b')
})

it('jornada: a etapa Kits só aparece concluída depois de revisada',async()=>{
 const {h,contract,setInventory}=fixture();setInventory([])
 await h.refresh();h.plan({...contract(),requiredEquipment:[]})
 expect(h.stepDone('kits',1)).toBe(false)
 h.preparationStep.value='kits';await nextTick();expect(h.stepDone('kits',1)).toBe(false)
 h.preparationStep.value='plan';await nextTick();expect(h.stepDone('kits',1)).toBe(true)
})
