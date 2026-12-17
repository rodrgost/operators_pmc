<script setup lang="ts">
const {feedbackTarget,captureAction}=useActionFeedback()
const props=defineProps<{game:any;section?:string;kitNavigation?:{category:string;catalogId?:string}|null}>(),emit=defineEmits(['changed','processing','update:section'])
const dateAt=(turn:number|null|undefined,includeYear=false)=>formatCampaignTurn(props.game,turn,includeYear)
const data=ref<any>(null),busy=ref(false),error=ref(''),notice=ref(''),quantity=ref<number|string>(1)
const sale=ref<{type:'equipment'|'garage';item:any}|null>(null)
const saleValue=computed(()=>sale.value?Math.floor(sale.value.item.priceCents*sale.value.item.condition/200):0)
async function scheduleSale(){if(!sale.value)return;const target=sale.value;await run('/'+target.type+'/'+target.item.id+'/sell');if(!error.value&&!pending.value)sale.value=null}
const mode=computed(()=>props.section==='catalog'?'inventory':props.section==='inventory'||props.section==='garage'?props.section:'headquarters')
const depotButton=()=>document.getElementById('logistics-m-depot')
const sectionHeading=ref<HTMLElement|null>(null)
const pendingPurchases=ref<HTMLElement|null>(null)
const commands=useState<Record<string,any>>('logistics-commands',()=>({})),pending=computed({get:()=>commands.value[props.game.id]??null,set:(v:any)=>commands.value={...commands.value,[props.game.id]:v}}),locked=computed(()=>busy.value||!!pending.value)
const base=()=>'/api/v1/games/'+props.game.id,money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD'}).format(n/100)
const states:any={in_delivery:'Em entrega',available:'No depósito',reserved:'Reservado',in_use:'Em missão',maintenance:'Em preparação',destroyed:'Destruído'}
const facilities={
 administration:{icon:'company',capacityLabel:'Operadores com vínculo'},
 operations:{icon:'command',capacityLabel:'Operações simultâneas'},
 depot:{icon:'kit-logistics',capacityLabel:'Armazenagem'},
 intelligence:{icon:'command',capacityLabel:'Vagas mensais de análise'},
 infirmary:{icon:'kit-medical',capacityLabel:'Vagas de tratamento'},
 garage:{icon:'kit-technical',capacityLabel:'Vagas de conserto'},
}
type FacilityType=keyof typeof facilities
interface Facility {
 type:FacilityType
 name:string
 level:number
 speedPercent:number|null
 speedRateBase:number|null
 nextSpeedPercent:number|null
 capacity:number
 monthlyCostCents:number
 targetLevel:number|null
 dueTurn:number|null
 nextCapacity:number|null
 nextMonthlyCostCents:number|null
 upgradeCostCents:number|null
 upgradeTurns:number|null
}
const speedLabels:Partial<Record<FacilityType,string>>={administration:'Descanso',infirmary:'Recuperação',depot:'Preparação de kits',garage:'Conserto de veículos'}
function speedValue(facility:Facility,percent:number){
 const rate=(facility.speedRateBase??0)*(1+percent/100)
 const value=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(rate)
 return facility.type==='administration'||facility.type==='infirmary'?`${value} pontos/dia (+${percent}%)`:`${value} dia de serviço/dia (+${percent}%)`
}
const facilityTypes=Object.keys(facilities) as FacilityType[]
const selectedFacility=computed<FacilityType|null>(()=>facilityTypes.find(type=>props.section==='facility'+type)??null)
const facilityOrigin=ref<'headquarters'|'garage'>('headquarters')
const facilityHeading=ref<HTMLElement|null>(null)
const facilityMap=computed(()=>facilityTypes.flatMap(type=>{
 const facility=(data.value?.modules as Facility[]|undefined)?.find(module=>module.type===type)
 return facility?[facility]:[]
}))
const facilityDetail=computed(()=>facilityMap.value.find(module=>module.type===selectedFacility.value))
const nextGarageModels=computed<string[]>(()=>data.value?.garage.catalog
 .filter((model:{requiredGarageLevel:number})=>model.requiredGarageLevel===data.value.garage.level+1)
 .map((model:{name:string})=>model.name)??[])
function capacityUsage(facility:Facility){
 const logistics=data.value
 const current={
  ...logistics.facilityOccupancy,
  depot:logistics.load,
  intelligence:logistics.intelligenceContacts.remaining,
  garage:logistics.garage.occupiedServiceSlots,
 }
 return `${current[facility.type]??0} / ${facility.capacity}`
}
const kitCategory=ref(''),selectedKitId=ref('')
const purchaseOrders=computed(()=>(data.value?.pendingOrders??[]).filter((order:any)=>order.kind==='purchase'))
const catalogGroups=computed(()=>kitCatalogGroups(data.value?.catalog??[]))
const plannedLoad=computed(()=>{
 const weights=new Map<string,number>((data.value?.catalog??[]).map((kit:any)=>[kit.id,kit.weight]))
 return (data.value?.load??0)+purchaseOrders.value.reduce((load:number,order:any)=>load+(weights.get(order.command.catalogId)??0)*order.command.quantity,0)
})
const freeLoad=computed(()=>(data.value?.loadCapacity??0)-plannedLoad.value)
const spendableCash=computed(()=>props.game.cashCents-(data.value?.pendingOrders??[]).reduce((cost:number,order:any)=>cost+order.costCents,0))
const quantityLimit=(kit:{weight:number})=>Math.max(0,Math.min(10,Math.floor(freeLoad.value/kit.weight)))
const availableGroups=computed(()=>catalogGroups.value.filter(group=>group.variants.some(kit=>quantityLimit(kit)>0)))
const kitGroup=computed(()=>catalogGroups.value.find(group=>group.category===kitCategory.value))
const selectedKit=computed(()=>kitGroup.value?.variants.find(kit=>kit.id===selectedKitId.value))
const kitLimit=computed(()=>selectedKit.value?quantityLimit(selectedKit.value):0)
const purchaseIssue=computed(()=>selectedKit.value?kitPurchaseIssue(selectedKit.value,Number(quantity.value),{...data.value,load:plannedLoad.value},spendableCash.value):'')
function selectKit(id:string){
 selectedKitId.value=id
 quantity.value=Math.min(Math.max(1,Number(quantity.value)||1),kitLimit.value)
}
function openPurchase(category:string){
 const model=availableGroups.value.find(group=>group.category===category)?.variants.find(kit=>quantityLimit(kit)>0)
 if(!model||locked.value)return
 kitCategory.value=category
 quantity.value=1
 selectKit(model.id)
 error.value=''
}
function schedulePurchase(){
 const kit=selectedKit.value
 if(!kit||purchaseIssue.value||locked.value)return
 return run('/equipment/purchases',{catalogId:kit.id,quantity:Number(quantity.value)})
}
async function openSection(section:'inventory'|'garage'){
 emit('update:section',section)
 await nextTick()
 sectionHeading.value?.focus({preventScroll:true})
}
async function returnToFacilities(){
 const fromGarage=mode.value==='garage'
 emit('update:section','headquarters')
 await nextTick()
 if(fromGarage)document.getElementById('logistics-m-garage')?.focus({preventScroll:true})
 else{
  depotButton()?.focus({preventScroll:true})
  await openFacility('depot')
 }
}
const serviceLabels:Record<string,string>={maintenance:'Em reparo',resupply:'Em reposição',refurbish:'Em reparo e reposição'}
function kitStatus(kit:any){
 if(kit.status==='maintenance')return (serviceLabels[kit.task]??'Em preparação')+(kit.ready?' · apto para envio':'')
 if(kit.ready)return 'Apto para envio'
 return states[kit.status]??kit.status
}
function remainingUpgradeTurns(facility:Facility){
 return facility.dueTurn===null?0:Math.max(0,facility.dueTurn-data.value.currentTurn)
}
function upgradeProgress(facility:Facility){
 return Math.max(0,(facility.upgradeTurns??0)-remainingUpgradeTurns(facility))
}
async function openFacility(type:FacilityType){
 facilityOrigin.value=mode.value==='garage'?'garage':'headquarters'
 emit('update:section','facility'+type)
 await nextTick()
 facilityHeading.value?.focus({preventScroll:true})
}
async function closeFacility(){
 const type=selectedFacility.value
 emit('update:section',facilityOrigin.value)
 kitCategory.value=''
 await nextTick()
 document.getElementById('logistics-m-'+type)?.focus({preventScroll:true})
}
function scheduleUpgrade(type:FacilityType){return run('/headquarters/modules/'+type+'/upgrade')}
let refreshSequence=0
async function refresh(){
 const sequence=++refreshSequence
 const gameId=props.game.id
 try{
  const response=await $fetch(base()+'/logistics')
  if(sequence!==refreshSequence||gameId!==props.game.id)return false
  data.value=response
  return true
 }catch(e:any){
  if(sequence===refreshSequence&&gameId===props.game.id)error.value=e.data?.message||'Não foi possível carregar a sede.'
  return false
 }
}
const scheduled=(target:string)=>(data.value?.pendingOrders??[]).filter((o:any)=>o.target===target&&o.kind!=='purchase')
const facilityOrders=(type:FacilityType)=>scheduled(type).filter((order:any)=>order.kind==='upgrade')
const canScheduleUpgrade=computed(()=>{
 const facility=facilityDetail.value
 return !!facility&&!facility.targetLevel&&facility.upgradeCostCents!==null&&!facilityOrders(facility.type).length
})
const preparationUsage=computed(()=>{
 const active=(data.value?.inventory??[]).filter((kit:any)=>kit.status==='maintenance')
 const queued=(data.value?.pendingOrders??[]).filter((order:any)=>order.scope==='logistics'&&Object.hasOwn(serviceLabels,order.kind))
 return active.reduce((slots:number,kit:any)=>slots+(kit.task==='refurbish'?2:1),0)
  +queued.reduce((slots:number,order:any)=>slots+(order.kind==='refurbish'?2:1),0)
})
function cancelQueued(id:string){return run('/orders/'+id+'/cancel')}
async function run(path=pending.value?.path,body:Record<string,unknown>={}){
 if(busy.value||(!path&&!pending.value))return
 const command=pending.value||{path,body:{...body,requestId:crypto.randomUUID(),expectedVersion:data.value.stateVersion}}
 pending.value=command
 busy.value=true
 emit('processing',true)
 error.value=''
 notice.value=''
 let done=false
 try{
  const response=await $fetch<any>(base()+command.path,{method:'POST',body:command.body})
  if(!await refresh())return
  pending.value=null
  if(command.path==='/equipment/purchases')kitCategory.value=''
  notice.value=response.cancelledOrderId?'Ordem removida. A ação não será confirmada.':''
  done=true
 }catch(e:any){
  if(e.status>=400&&e.status<500){pending.value=null;await refresh()}
  error.value=e.data?.message||'Falha de conexão. Repita para recuperar o mesmo comando.'
 }finally{
  busy.value=false
  emit('processing',!!pending.value)
 }
 if(done)emit('changed')
}
watch(()=>[props.game.id,props.game.stateVersion],refresh)
watch(()=>props.game.id,()=>{kitCategory.value='';facilityOrigin.value='headquarters'})
onMounted(async()=>{emit('processing',!!pending.value);await refresh()})

watch(mode,()=>{kitCategory.value=''})
watch([()=>props.kitNavigation,()=>!!data.value,mode],([kit,loaded,section])=>{
 if(!loaded||section!=='inventory'||!kit?.category)return
 if(kit.catalogId)pendingPurchases.value?.focus()
 else if(props.section==='catalog')openPurchase(kit.category)
 else{
  const item=data.value.inventory.find((item:any)=>item.category===kit.category)
  if(item)document.getElementById('logistics-k-'+item.id)?.focus()
 }
},{flush:'post'})
</script>
<template><div class="logistics-panel" :aria-busy="busy" @click.capture="captureAction($event)"><ActionFeedback :target="feedbackTarget" :section="mode" :turn="game.currentTurn" v-model:error="error" v-model:notice="notice" />
 <section v-if="pending&&!busy" class="panel"><p>Comando aguardando confirmação. Repetir não duplica compras ou débitos.</p><button class="primary action-block" @click="run()">Repetir comando</button></section>
 <template v-if="data">
 <div v-if="mode!=='headquarters'&&!facilityDetail" class="logistics-section-heading">
  <button type="button" class="secondary" :disabled="locked" @click="returnToFacilities">
   {{mode==='garage'?'← Voltar às instalações':'← Voltar ao Depósito'}}
  </button>
  <h2 ref="sectionHeading" tabindex="-1">{{mode==='garage'?'Garagem':'Depósito'}}</h2>
 </div>
 <div v-if="data.headquarters.arrearsCents" class="error">Manutenção em atraso: {{money(data.headquarters.arrearsCents)}}. Compras, serviços, melhorias, novas missões suspensas. A quitação ocorre ao avançar com caixa suficiente após os salários.</div>

  <section v-if="facilityDetail" class="facility-dossier" aria-labelledby="facility-heading">
   <div class="facility-dossier-heading">
    <button type="button" class="secondary" @click="closeFacility">← {{facilityOrigin==='garage'?'Voltar à Garagem':'Voltar às instalações'}}</button>
    <h2 id="facility-heading" ref="facilityHeading" tabindex="-1"><GameIcon :name="facilities[facilityDetail.type].icon" /> {{facilityDetail.name}}</h2>
   </div>
   <div class="facility-details">
    <p v-if="notice" role="status">{{notice}}</p>
    <dl class="facility-facts">
     <div><dt>Nível atual</dt><dd>{{facilityDetail.level}} / 5</dd></div>
     <div v-if="facilityDetail.speedPercent!==null"><dt>{{speedLabels[facilityDetail.type]}}</dt><dd>{{speedValue(facilityDetail,facilityDetail.speedPercent)}}</dd></div>
     <div v-if="facilityDetail.type==='intelligence'"><dt>Renovação das vagas</dt><dd>{{dateAt(data.intelligenceContacts.renewalTurn)}}</dd></div>
     <div>
      <dt>{{facilityDetail.type==='depot'?'Armazenagem comprometida':facilityDetail.type==='intelligence'?'Vagas de análise restantes':facilities[facilityDetail.type].capacityLabel}}</dt>
      <dd>{{capacityUsage(facilityDetail)}}</dd>
     </div>
     <div v-if="facilityDetail.type==='depot'">
      <dt>Vagas de serviço ocupadas</dt><dd>{{preparationUsage}} / {{data.preparationCapacity}}</dd>
     </div>
     <div v-if="facilityDetail.type!=='garage'"><dt>Manutenção mensal</dt><dd>{{money(facilityDetail.monthlyCostCents)}}</dd></div>
    </dl>
    <button v-if="facilityDetail.type==='garage'" type="button" class="secondary" :disabled="locked" @click="openSection('garage')">Gerenciar frota</button>
    <button v-if="facilityDetail.type==='depot'"  type="button" class="secondary" :disabled="locked" @click="openSection('inventory')">Gerenciar kits</button>

    <section v-if="facilityDetail.targetLevel||facilityDetail.upgradeCostCents!==null" class="facility-upgrade">
     <h3>{{facilityDetail.targetLevel?'Melhoria em andamento':'Melhoria para o nível '+(facilityDetail.level+1)}}</h3>
     <section v-if="facilityDetail.targetLevel" class="facility-progress">
      <p>Conclusão do nível {{facilityDetail.targetLevel}} prevista para {{dateAt(facilityDetail.dueTurn)}}.</p>
      <label>
       Tempo restante <strong>{{formatCampaignDuration(remainingUpgradeTurns(facilityDetail))}}</strong>
       <progress :value="upgradeProgress(facilityDetail)" :max="facilityDetail.upgradeTurns??1" />
      </label>
     </section>
     <dl class="facility-facts">
      <div v-if="!facilityDetail.targetLevel&&facilityDetail.upgradeCostCents!==null">
       <dt>Custo ao avançar o tempo</dt><dd>{{money(facilityDetail.upgradeCostCents)}}</dd>
      </div>
      <div v-if="!facilityDetail.targetLevel&&facilityDetail.upgradeTurns!==null">
       <dt>Prazo</dt><dd>{{formatCampaignDuration(facilityDetail.upgradeTurns)}}</dd>
      </div>
      <div><dt>{{facilities[facilityDetail.type].capacityLabel}}</dt><dd>{{facilityDetail.capacity}} → {{facilityDetail.nextCapacity}}</dd></div>
      <div v-if="facilityDetail.nextSpeedPercent!==null&&facilityDetail.speedPercent!==null"><dt>{{speedLabels[facilityDetail.type]}}</dt><dd>{{speedValue(facilityDetail,facilityDetail.speedPercent)}} → {{speedValue(facilityDetail,facilityDetail.nextSpeedPercent)}}</dd></div>
      <div v-if="facilityDetail.type==='depot'">
       <dt>Vagas de serviço</dt><dd>{{data.preparationCapacity}} → {{data.nextPreparationCapacity}}</dd>
      </div>
      <div v-if="facilityDetail.type==='garage'&&nextGarageModels.length">
       <dt>Novos modelos</dt><dd>{{nextGarageModels.join(', ')}}</dd>
      </div>
      <div v-if="facilityDetail.type!=='garage'&&facilityDetail.nextMonthlyCostCents!==null">
       <dt>Manutenção mensal após a melhoria</dt><dd>{{money(facilityDetail.nextMonthlyCostCents)}}</dd>
      </div>
     </dl>
     <PendingOrderNotice :orders="facilityOrders(facilityDetail.type)" :disabled="locked" @remove="cancelQueued" />
    </section>
    <p v-else>Nível máximo atingido.</p>
   </div>
   <div v-if="canScheduleUpgrade||(pending&&!busy)" class="facility-dossier-actions">
    <button v-if="pending&&!busy" type="button" class="primary action-block" @click="run()">Repetir comando</button>
    <button v-else type="button" class="primary action-block"
     :disabled="locked||!!data.headquarters.arrearsCents||spendableCash<(facilityDetail.upgradeCostCents??0)"
     @click="scheduleUpgrade(facilityDetail.type)">{{facilityDetail.level===0?'Agendar instalação':'Agendar melhoria'}}</button>
    <p v-if="canScheduleUpgrade&&spendableCash<(facilityDetail.upgradeCostCents??0)" role="status">Saldo disponível insuficiente para agendar.</p>
   </div>
  </section>
 <template v-if="mode==='headquarters'&&!facilityDetail">
  <h2 class="installations-title section-page-title">Instalações</h2>
  <dl class="headquarters-maintenance headquarters-overview-maintenance">
   <dt>Manutenção mensal</dt><dd>{{money(data.headquarters.monthlyMaintenanceCents)}}</dd>
  </dl>
  <div class="facility-map" role="group" aria-label="Instalações da sede">
   <button
    v-for="facility in facilityMap" :id="'logistics-m-'+facility.type" :key="facility.type"
    type="button" class="facility-room"
    data-action-card
    :disabled="facility.type==='garage'&&locked"
    @click="openFacility(facility.type)"
   >
    <GameIcon class="facility-room-icon" :name="facilities[facility.type].icon" />
    <span class="facility-room-content">
     <span class="facility-room-top">
      <strong class="facility-room-name">{{facility.name}}</strong>
      <span class="facility-room-level">Nível {{facility.level}} / 5</span>
     </span>
     <span v-if="facility.level===0" class="facility-room-metric">Ainda não instalada</span>
     <template v-else>
      <span class="facility-room-metric">
       <span>{{facility.type==='intelligence'?'Vagas de análise restantes':facilities[facility.type].capacityLabel}}</span>
       <strong>{{capacityUsage(facility)}}</strong>
      </span>
      <template v-if="facility.type==='administration'">
       <span class="facility-room-metric"><span>Manutenção mensal</span><strong>{{money(facility.monthlyCostCents)}}</strong></span>
      </template>
      <span v-if="facility.type==='depot'" class="facility-room-metric">
       <span>Vagas de serviço ocupadas</span><strong>{{preparationUsage}} / {{data.preparationCapacity}}</strong>
      </span>
      <span v-if="facility.type==='garage'" class="facility-room-metric">
       <span>Veículos na frota</span><strong>{{data.garage.fleet.length}}</strong>
      </span>
     </template>
     <span v-if="facility.speedPercent!==null" class="facility-room-metric">
      <span>{{speedLabels[facility.type]}}</span><strong>{{speedValue(facility,facility.speedPercent)}}</strong>
     </span>
     <span v-if="facility.nextSpeedPercent!==null" class="facility-room-metric">
      <span>Após melhoria</span><strong>{{speedValue(facility,facility.nextSpeedPercent)}}</strong>
     </span>
     <span v-if="!facility.targetLevel&&facility.upgradeCostCents!==null" class="facility-room-metric">
      <span>Custo da melhoria</span><strong>{{money(facility.upgradeCostCents)}}</strong>
     </span>
    </span>
    <span class="facility-room-arrow" aria-hidden="true">›</span>
    <span v-if="facility.targetLevel" class="facility-room-status">
     <GameIcon name="clock" /> Em melhoria · falta {{formatCampaignDuration(remainingUpgradeTurns(facility))}}
    </span>
    <span v-else-if="facilityOrders(facility.type).length" class="facility-room-status">
     <GameIcon name="clock" /> Melhoria agendada
    </span>
   </button>
  </div>

 </template>
 <template v-else-if="mode==='garage'&&!facilityDetail">
  <GaragePanel :garage="data.garage" :orders="data.pendingOrders" :locked="locked"
   :arrears="!!data.headquarters.arrearsCents" :cash-cents="game.cashCents" :money="money" :date-at="dateAt"
   @purchase="model=>run('/garage/purchases',{catalogId:model.id})"
   @sell="vehicle=>sale={type:'garage',item:vehicle}"
   @cancel="cancelQueued" />
 </template>
 <template v-else-if="!facilityDetail">
  <dl class="headquarters-maintenance depot-summary">
   <dt>Armazenagem comprometida</dt><dd>{{plannedLoad}} / {{data.loadCapacity}}</dd>
   <dt>Vagas de serviço ocupadas</dt><dd>{{preparationUsage}} / {{data.preparationCapacity}}</dd>
  </dl>
  <p class="service-note">Reparo e reposição automáticos, com melhora e cobrança por dia trabalhado. Kits aptos podem interromper o serviço na mobilização.</p>
  <div v-if="availableGroups.length" role="group" aria-labelledby="depot-buy-title">
   <h3 id="depot-buy-title" class="kit-buy-title">Comprar kits</h3>
   <div class="kit-buy-options">
    <button v-for="group in availableGroups" :key="group.category" type="button" class="secondary"
     :aria-label="'Comprar kit '+kitNames[group.category]" aria-haspopup="dialog" :disabled="locked"
     @click="openPurchase(group.category)">
     <GameLabel kind="kit" :code="group.category" />
    </button>
   </div>
  </div>
  <p v-else>Sem espaço disponível para novos kits.</p>
  <div v-if="purchaseOrders.length" ref="pendingPurchases" tabindex="-1">
   <PendingOrderNotice :orders="purchaseOrders" :disabled="locked" @remove="cancelQueued" />
  </div>
  <FocusDialog v-if="kitGroup&&selectedKit" :title="'Comprar kit '+kitNames[kitGroup.category]" :busy="busy" :error="error" @close="kitCategory=''">
   <div class="kit-quality" role="group" aria-label="Nível do kit">
    <button v-for="kit in kitGroup.variants" :key="kit.id" class="secondary" type="button"
     :aria-pressed="selectedKit.id===kit.id" :disabled="locked||!quantityLimit(kit)" @click="selectKit(kit.id)">
     <strong>Nível {{['I','II','III'][kit.quality-1]}}</strong>
     <small>{{money(kit.priceCents)}}</small>
    </button>
   </div>
   <KitCatalogEffects :category="selectedKit.category" :quality="selectedKit.quality" :mission-weight="selectedKit.missionWeight" />
   <form id="depot-kit-purchase" class="kit-buy-form" @submit.prevent="schedulePurchase">
    <label class="personnel-label">Quantidade <input v-model.number="quantity" type="number" min="1" :max="kitLimit" step="1" required :disabled="locked" /></label>
    <p>Entrega em {{formatCampaignDuration(selectedKit.deliveryTurns)}} · até {{kitLimit}} por compra</p>
    <p v-if="purchaseIssue" class="purchase-issue" role="status">{{purchaseIssue}}</p>
   </form>
   <template #footer>
    <button v-if="pending&&!busy" type="button" class="primary action-block" @click="run()">Repetir comando</button>
    <button v-else type="submit" form="depot-kit-purchase" class="primary action-block" :disabled="locked||!!purchaseIssue">Agendar compra · {{money(selectedKit.priceCents*Number(quantity))}}</button>
   </template>
  </FocusDialog>
  <p v-if="!data.inventory.length" class="empty">Estoque vazio.</p>
  <div v-else class="personnel-grid">
   <ResourceCard v-for="kit in data.inventory" :id="'logistics-k-'+kit.id" :key="kit.id" :status="kit.ready?'ready':kit.status" :status-label="kitStatus(kit)">
    <template #identity><h3><GameLabel kind="kit" :code="kit.category" :label="'Kit '+kit.name" /></h3></template>
    <template #metrics>
     <div><dt>Condição</dt><dd>{{kit.condition}}%</dd></div>
     <div><dt>Suprimentos</dt><dd>{{kit.supplies}}%</dd></div>
     <div><dt>Carga em missão</dt><dd>{{kit.missionWeight}}</dd></div>
     <div><dt>Armazenagem</dt><dd>{{kit.weight}}</dd></div>
    </template>
    <template #details>
     <p v-if="kit.dueTurn!=null">{{kit.status==='maintenance'?'Conclusão estimada do serviço':'Entrega prevista'}} para {{dateAt(kit.dueTurn)}}</p>
     <template v-else-if="kit.status==='available'&&kit.condition>0&&(kit.maintenanceCostCents||kit.resupplyCostCents)">
      <p>Aguardando serviço automático</p>
      <ul class="logistics-service-costs" aria-label="Custos dos serviços disponíveis">
       <li v-if="kit.maintenanceCostCents">Reparo · estimativa {{money(kit.maintenanceCostCents)}}</li>
       <li v-if="kit.resupplyCostCents">Reposição · estimativa {{money(kit.resupplyCostCents)}}</li>
       <li v-if="kit.maintenanceCostCents&&kit.resupplyCostCents">Reparo e reposição · estimativa {{money(kit.refurbishCostCents)}}</li>
      </ul>
     </template>
    </template>
    <template #actions>
     <button type="button" class="secondary action-block" :disabled="locked||!['available','maintenance'].includes(kit.status)||!!kit.missionId||!!scheduled(kit.id).length" @click="sale={type:'equipment',item:kit}">Vender · {{money(Math.floor(kit.priceCents*kit.condition/200))}}</button>
     <PendingOrderNotice :orders="scheduled(kit.id)" label-kind="kit" :label-code="kit.category" :disabled="locked" @remove="cancelQueued" />
    </template>
   </ResourceCard>
  </div>
 </template>
 </template><p v-else>Carregando infraestrutura…</p>
 <FocusDialog v-if="sale" title="Confirmar venda" :busy="busy" :error="error" @close="sale=null">
  <p>Vender {{sale.item.name}} por {{money(saleValue)}}?</p>
  <p>O valor corresponde a 50% do preço de compra, ajustado à condição de {{sale.item.condition}}%. A venda será executada ao avançar o dia.</p>
  <p v-if="sale.type==='equipment'&&sale.item.status==='maintenance'">O serviço em andamento será interrompido quando a venda for executada.</p>
  <template #footer><button type="button" class="primary action-block" :disabled="locked" @click="scheduleSale">Agendar venda · {{money(saleValue)}}</button></template>
 </FocusDialog>
 </div></template>

<style scoped>
.logistics-panel{min-width:0;padding-bottom:var(--space-3)}
.facility-dossier{display:grid;gap:var(--space-4);min-width:0}
.facility-dossier button{min-height:var(--control-touch-size);white-space:normal}
.facility-dossier .facility-facts div{min-width:0;flex-wrap:wrap}
.facility-dossier .facility-facts dd{overflow-wrap:anywhere}
.facility-dossier progress{display:block;width:100%;max-width:100%}
@media(max-width:360px){.facility-room{grid-template-columns:24px minmax(0,1fr) 10px;gap:var(--space-2)}.facility-room-icon{width:24px;height:24px}.facility-room-level{margin-inline-start:0}}
.facility-dossier-heading{display:grid;justify-items:start;gap:var(--space-3);padding-bottom:var(--space-3);border-bottom:1px solid var(--command-line)}
.facility-dossier-heading h2{display:flex;align-items:center;gap:var(--space-2);margin:0;overflow-wrap:anywhere;scroll-margin-top:var(--space-4)}
.facility-dossier-actions{display:grid;gap:var(--space-2)}
.facility-dossier-actions p{margin:0;color:var(--command-warning)}
.facility-dossier .facility-facts{grid-template-columns:minmax(0,1fr)}
.facility-dossier .facility-facts div{display:flex;justify-content:space-between;align-items:baseline;gap:var(--space-3)}
.facility-dossier .facility-facts dd{text-align:right;margin:0}

.installations-title{margin:0 0 var(--space-3)}
.depot-summary{display:grid;grid-template-columns:auto auto;align-items:baseline}
.logistics-service-costs{margin:var(--space-1) 0 0;padding-inline-start:var(--space-4);font-size:var(--text-caption);color:var(--color-text-muted)}
.headquarters-maintenance{
 display:flex;
 align-items:baseline;
 flex-wrap:wrap;
 gap:var(--space-1) var(--space-3);
 width:fit-content;
 margin:0 0 var(--space-4);
 padding:var(--space-2) var(--space-3);
 border:1px solid var(--command-line);
 border-radius:var(--radius-panel);
 background:var(--command-surface);
 font-size:var(--text-caption);
 color:var(--color-text-muted);
}
.headquarters-maintenance dd{margin:0;color:var(--color-text);font-weight:var(--weight-emphasis);font-variant-numeric:tabular-nums}
.headquarters-overview-maintenance{width:100%;justify-content:space-between;box-sizing:border-box}
.facility-map{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-2)}
.facility-room{
 display:grid;
 grid-template-columns:32px minmax(0,1fr) 12px;
 align-items:center;
 gap:var(--space-3);
 min-width:0;
 min-height:80px;
 padding:var(--space-3);
 border:1px solid var(--command-line);
 border-radius:var(--radius-panel);
 background:var(--command-surface);
 color:var(--color-text);
 text-align:left;
 line-height:1.35;
}
.facility-room:hover{border-color:var(--command-accent);background:var(--command-raised)}
.facility-room:focus-visible{outline:2px solid var(--command-accent);outline-offset:2px}
.facility-room-icon{color:var(--command-accent);width:28px;height:28px}
.facility-room-content{display:grid;gap:var(--space-1);min-width:0}
.facility-room-top{display:flex;align-items:baseline;flex-wrap:wrap;gap:var(--space-1) var(--space-2)}
.facility-room-level{margin-inline-start:auto;color:var(--color-text-muted);font-size:var(--text-caption);font-weight:400;white-space:nowrap}
.facility-room-arrow{color:var(--command-accent);font-size:1.5rem}
.facility-room-name{font-size:var(--text-subtitle);overflow-wrap:anywhere}
.facility-room-metric{display:flex;justify-content:space-between;gap:var(--space-2);color:var(--color-text-muted);font-size:var(--text-caption);font-weight:400}
.facility-room-metric strong{color:var(--color-text);white-space:nowrap;font-variant-numeric:tabular-nums}
.facility-room-status{
 grid-column:2 / -1;
 display:flex;
 align-items:center;
 gap:var(--space-1);
 color:var(--command-warning);
 font-size:var(--text-caption);
}
.facility-room-status .game-icon{width:15px;height:15px}
.facility-details,.facility-upgrade{display:grid;gap:var(--space-3)}
.facility-details p,.facility-upgrade h3{margin:0}
.facility-upgrade{border-top:1px solid var(--command-line);padding-top:var(--space-3)}
.facility-facts {
 display:grid;
 grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));
 gap:var(--space-2);
 margin:0;
}
.facility-facts div{padding:var(--space-2) var(--space-3);background:var(--command-raised);border-radius:var(--radius-panel)}
.facility-facts dt{font-size:var(--text-caption);color:var(--color-text-muted)}
.facility-facts dd{margin:var(--space-1) 0 0;font-weight:var(--weight-emphasis);font-variant-numeric:tabular-nums}
.logistics-section-heading{display:grid;justify-items:start;gap:var(--space-3);margin-bottom:var(--space-4)}
.logistics-section-heading h2{margin:0}
.facility-details>button,.facility-upgrade>button{width:100%}
.facility-upgrade :deep(.scheduled-order){display:grid;grid-template-columns:minmax(0,1fr)}
.facility-room-metric>span{min-width:0;overflow-wrap:anywhere}
.kit-buy-title{margin:0 0 var(--space-2);font-size:var(--text-subtitle)}
.kit-buy-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:var(--space-2);margin-bottom:var(--space-4)}
.kit-buy-options>button{min-height:48px;min-width:0;overflow-wrap:anywhere}
.kit-buy-form{display:grid;gap:var(--space-3);margin-top:var(--space-4)}
.kit-buy-form p{margin:0}
.service-note{color:var(--color-text-muted);margin:0 0 var(--space-4)}
</style>


