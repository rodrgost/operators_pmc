<script setup lang="ts">
type UpgradeMetric=import('../utils/headquartersPresentation').UpgradeMetric
const {feedbackTarget,captureAction}=useActionFeedback()
const props=defineProps<{game:any;section?:string;kitNavigation?:{category:string;catalogId?:string}|null}>(),emit=defineEmits(['changed','processing','update:section'])
const dateAt=(turn:number|null|undefined,includeYear=false)=>formatCampaignTurn(props.game,turn,includeYear)
const data=ref<any>(null),busy=ref(false),error=ref(''),notice=ref(''),quantity=ref<number|string>(1)
const sale=ref<{type:'equipment'|'garage';item:any}|null>(null)
const saleValue=computed(()=>sale.value?Math.floor(sale.value.item.priceCents*sale.value.item.condition/200):0)
async function scheduleSale(){if(!sale.value)return;const target=sale.value;await run('/'+target.type+'/'+target.item.id+'/sell');if(!error.value&&!pending.value)sale.value=null}
const mode=computed(()=>props.section==='catalog'?'inventory':props.section==='inventory'||props.section==='garage'?props.section:'headquarters')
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
 recoveryRates?:{label:string;rate:number}[]
 nextRecoveryRates?:{label:string;rate:number}[]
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
function rateValue(rate:number){return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(rate)+' pts/dia'}
function speedValue(facility:Facility,percent:number){
 const rate=(facility.speedRateBase??0)*(1+percent/100)
 const value=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2}).format(rate)
 return facility.type==='administration'||facility.type==='infirmary'?`${value} pontos/dia (+${percent}%)`:`${value} dia de serviço/dia (+${percent}%)`
}
const facilityTypes=Object.keys(facilities) as FacilityType[]
const selectedFacility=computed<FacilityType|null>(()=>facilityTypes.find(type=>props.section==='facility'+type)??null)
const facilityHeading=ref<{focus:(options?:FocusOptions)=>void}|null>(null)
const upgradeOpen=ref(false)
const facilityMap=computed(()=>facilityTypes.flatMap(type=>{
 const facility=(data.value?.modules as Facility[]|undefined)?.find(module=>module.type===type)
 return facility?[facility]:[]
}))
const facilityDetail=computed(()=>facilityMap.value.find(module=>module.type===selectedFacility.value))
const nextGarageModels=computed<string[]>(()=>data.value?.garage.catalog
 .filter((model:{requiredGarageLevel:number})=>model.requiredGarageLevel===data.value.garage.level+1)
 .map((model:{name:string})=>model.name)??[])
function capacityValue(facility:Facility):number{
 const logistics=data.value
 const current={
  ...logistics.facilityOccupancy,
  depot:plannedLoad.value,
  intelligence:logistics.intelligenceContacts.remaining,
  garage:logistics.garage.occupiedServiceSlots,
 }
 return current[facility.type]??0
}
// Reuse the logistics snapshot: the overview is display-only.
function facilityMetrics(facility:Facility){
 const metrics=[{
  label:facility.type==='intelligence'?'Vagas de análise restantes':facilities[facility.type].capacityLabel,
  value:capacityValue(facility),maximum:facility.capacity,
 }]
 if(facility.type==='depot')metrics.push({
  label:'Vagas de serviço ocupadas',value:preparationUsage.value,maximum:data.value.preparationCapacity,
 })
 return metrics
}
function facilityFacts(facility:Facility){
 const facts:{label:string;value:string}[]=[]
 if(facility.type==='administration')facts.push({label:'Manutenção mensal',value:money(facility.monthlyCostCents)})
 if(facility.type==='garage')facts.push({label:'Veículos na frota',value:String(data.value.garage.fleet.length)})
 if(facility.recoveryRates?.length)facts.push(...facility.recoveryRates.map(metric=>({label:metric.label,value:rateValue(metric.rate)})))
 else if(facility.speedPercent!==null)facts.push({label:speedLabels[facility.type]??'Velocidade',value:speedValue(facility,facility.speedPercent)})
 return facts
}
function facilityStatus(facility:Facility){
 if(facility.targetLevel)return 'Em melhoria · falta '+formatCampaignDuration(remainingUpgradeTurns(facility))
 if(facilityOrders(facility.type).length)return 'Melhoria agendada'
 return undefined
}
// The dossier uses the same values as the overview and API, with more context.
function detailMetrics(facility:Facility){
 return facilityMetrics(facility).map((metric,index)=>index===0&&facility.type==='depot'
  ?{...metric,label:'Armazenagem comprometida'}:metric)
}
function upgradeMetrics(facility:Facility):UpgradeMetric[]{
 const metrics:UpgradeMetric[]=[]
 if(facility.nextCapacity!==null)metrics.push({label:facilities[facility.type].capacityLabel,
  current:facility.capacity,next:facility.nextCapacity,currentValue:facility.capacity,nextValue:facility.nextCapacity})
 if(facility.nextSpeedPercent!==null&&facility.speedPercent!==null){
  if(facility.recoveryRates?.length&&facility.nextRecoveryRates?.length){
   for(const metric of facility.recoveryRates){
    const next=facility.nextRecoveryRates.find(item=>item.label===metric.label);
    if(next)metrics.push({label:metric.label,current:rateValue(metric.rate),next:rateValue(next.rate),currentValue:metric.rate,nextValue:next.rate});
   }
  }else{
  const base=facility.speedRateBase??0
  metrics.push({label:speedLabels[facility.type]??'Velocidade',
   current:speedValue(facility,facility.speedPercent),next:speedValue(facility,facility.nextSpeedPercent),
   currentValue:base*(1+facility.speedPercent/100),nextValue:base*(1+facility.nextSpeedPercent/100)})
  }
 }
 if(facility.type==='depot'&&data.value.nextPreparationCapacity!==null)metrics.push({
  label:'Vagas de serviço',current:data.value.preparationCapacity,next:data.value.nextPreparationCapacity,
  currentValue:data.value.preparationCapacity,nextValue:data.value.nextPreparationCapacity,
 })
 if(facility.type!=='garage'&&facility.nextMonthlyCostCents!==null)metrics.push({
  label:'Manutenção mensal',current:money(facility.monthlyCostCents),next:money(facility.nextMonthlyCostCents),
  currentValue:facility.monthlyCostCents,nextValue:facility.nextMonthlyCostCents,
 })
 return metrics
}
function upgradeTitle(facility:Facility){
 if(facility.targetLevel)return 'Melhoria em andamento · nível '+facility.targetLevel
 return facility.level===0?'Instalação · nível 1':'Melhoria para o nível '+(facility.level+1)
}
watch([selectedFacility,()=>props.game.id],()=>{upgradeOpen.value=false})
const kitCategory=ref(''),selectedKitId=ref('')
const kitView=computed<'owned'|'catalog'>(()=>props.section==='catalog'?'catalog':'owned')
function setKitView(view:'owned'|'catalog'){
 if(view===kitView.value)return
 kitCategory.value=''
 emit('update:section',view==='catalog'?'catalog':'inventory')
}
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
 // Both management pages return directly to their own dossier, in one route change.
 await openFacility(mode.value==='garage'?'garage':'depot')
}
const serviceLabels:Record<string,string>={maintenance:'Em reparo',resupply:'Em reposição',refurbish:'Em reparo e reposição'}
function kitStatus(kit:any){
 if(kit.status==='maintenance')return (serviceLabels[kit.task]??'Em preparação')+(kit.ready?' · apto para envio':'')
 if(kit.ready)return 'Apto para envio'
 if(kit.status==='available')return 'No depósito · não apto para envio'
 return states[kit.status]??kit.status
}
function kitBadgeStatus(kit:any){
 return kit.ready?'ready':kit.status==='available'?'unready':kit.status
}
function remainingUpgradeTurns(facility:Facility){
 return facility.dueTurn===null?0:Math.max(0,facility.dueTurn-data.value.currentTurn)
}
function upgradeProgress(facility:Facility){
 return Math.max(0,(facility.upgradeTurns??0)-remainingUpgradeTurns(facility))
}
async function openFacility(type:FacilityType){
 upgradeOpen.value=false
 emit('update:section','facility'+type)
 await nextTick()
 facilityHeading.value?.focus({preventScroll:true})
}
async function closeFacility(){
 const type=selectedFacility.value
 upgradeOpen.value=false
 emit('update:section','headquarters')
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
const upgradeInsufficientCash=computed(()=>spendableCash.value<(facilityDetail.value?.upgradeCostCents??0))
const upgradeDisabled=computed(()=>locked.value||!!data.value?.headquarters.arrearsCents||upgradeInsufficientCash.value)
const preparationUsage=computed(()=>{
 const active=(data.value?.inventory??[]).filter((kit:any)=>kit.status==='maintenance')
 const queued=(data.value?.pendingOrders??[]).filter((order:any)=>order.scope==='logistics'&&Object.hasOwn(serviceLabels,order.kind))
 return active.length+queued.length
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
watch(()=>props.game.id,()=>{kitCategory.value=''})
onMounted(async()=>{emit('processing',!!pending.value);await refresh()})

watch(()=>props.section,()=>{kitCategory.value=''})
watch([()=>props.kitNavigation,()=>!!data.value,mode,()=>props.section],async ([kit,loaded,section,route])=>{
 if(!loaded||section!=='inventory'||!kit?.category)return
 // Route transitions restore scroll position on nextTick; focus afterwards.
 await nextTick()
 if(route!==props.section||kit!==props.kitNavigation)return
 if(kit.catalogId)pendingPurchases.value?.focus()
 else if(route==='catalog')openPurchase(kit.category)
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
   ← Voltar à instalação
  </button>
  <h2 ref="sectionHeading" tabindex="-1">{{mode==='garage'?'Garagem':'Depósito'}}</h2>
 </div>
 <div v-if="data.headquarters.arrearsCents" class="error">Manutenção em atraso: {{money(data.headquarters.arrearsCents)}}. Compras, serviços, melhorias, novas missões suspensas. A quitação ocorre ao avançar com caixa suficiente após os salários.</div>

  <section v-if="facilityDetail" class="facility-dossier" aria-labelledby="facility-heading">
   <button type="button" class="secondary facility-back" @click="closeFacility">← Voltar às instalações</button>
   <FacilityHeader ref="facilityHeading" heading-id="facility-heading"
    :name="facilityDetail.name" :level="facilityDetail.level"
    :artwork="'/images/facilities/'+facilityDetail.type+'.webp'" :icon="facilities[facilityDetail.type].icon"
    :status="facilityStatus(facilityDetail)" />
   <section class="facility-summary" aria-label="Resumo operacional">
    <div class="facility-capacities">
     <CapacityBar v-for="metric in detailMetrics(facilityDetail)" :key="metric.label" v-bind="metric" />
    </div>
    <dl v-if="facilityDetail.speedPercent!==null||facilityDetail.type!=='garage'" class="facility-facts">
     <template v-if="facilityDetail.recoveryRates?.length"><div v-for="metric in facilityDetail.recoveryRates" :key="metric.label"><dt>{{metric.label}}</dt><dd>{{rateValue(metric.rate)}}</dd></div></template>
     <div v-else-if="facilityDetail.speedPercent!==null"><dt>{{speedLabels[facilityDetail.type]}}</dt><dd>{{speedValue(facilityDetail,facilityDetail.speedPercent)}}</dd></div>
     <div v-if="facilityDetail.type==='intelligence'"><dt>Renovação das vagas</dt><dd>{{dateAt(data.intelligenceContacts.renewalTurn)}}</dd></div>
     <div v-if="facilityDetail.type!=='garage'"><dt>Manutenção mensal</dt><dd>{{money(facilityDetail.monthlyCostCents)}}</dd></div>
    </dl>
    <button v-if="facilityDetail.type==='garage'" type="button" class="secondary action-block" :disabled="locked" @click="openSection('garage')">Gerenciar frota</button>
    <button v-if="facilityDetail.type==='depot'" type="button" class="secondary action-block" :disabled="locked" @click="openSection('inventory')">Gerenciar kits</button>
   </section>

   <FacilityUpgradeDrawer v-if="facilityDetail.targetLevel||facilityDetail.upgradeCostCents!==null"
    v-model:open="upgradeOpen" :title="upgradeTitle(facilityDetail)">
    <section v-if="facilityDetail.targetLevel" class="facility-progress">
     <p>Conclusão do nível {{facilityDetail.targetLevel}} prevista para {{dateAt(facilityDetail.dueTurn)}}.</p>
     <label>
      Tempo restante <strong>{{formatCampaignDuration(remainingUpgradeTurns(facilityDetail))}}</strong>
      <progress :value="upgradeProgress(facilityDetail)" :max="facilityDetail.upgradeTurns??1" />
     </label>
    </section>
    <dl v-else class="facility-facts upgrade-costs">
     <div v-if="facilityDetail.upgradeCostCents!==null"><dt>Custo ao avançar o tempo</dt><dd>{{money(facilityDetail.upgradeCostCents)}}</dd></div>
     <div v-if="facilityDetail.upgradeTurns!==null"><dt>Prazo</dt><dd>{{formatCampaignDuration(facilityDetail.upgradeTurns)}}</dd></div>
    </dl>
    <UpgradeComparison :metrics="upgradeMetrics(facilityDetail)" />
    <dl v-if="facilityDetail.type==='garage'&&nextGarageModels.length" class="facility-facts">
     <div><dt>Novos modelos</dt><dd>{{nextGarageModels.join(', ')}}</dd></div>
    </dl>
    <PendingOrderNotice :orders="facilityOrders(facilityDetail.type)" :disabled="locked" @remove="cancelQueued" />
    <template v-if="canScheduleUpgrade" #actions>
     <button type="button" class="primary action-block"
      :disabled="upgradeDisabled"
      @click="scheduleUpgrade(facilityDetail.type)">{{facilityDetail.level===0?'Agendar instalação':'Agendar melhoria'}}</button>
     <p v-if="upgradeInsufficientCash" class="facility-upgrade-message" role="status">Saldo disponível insuficiente para agendar.</p>
    </template>
   </FacilityUpgradeDrawer>
   <p v-else class="facility-max">Nível máximo atingido.</p>
  </section>
 <template v-if="mode==='headquarters'&&!facilityDetail">
  <h2 class="installations-title section-page-title">Instalações</h2>
  <dl class="headquarters-maintenance headquarters-overview-maintenance">
   <dt>Manutenção mensal</dt><dd>{{money(data.headquarters.monthlyMaintenanceCents)}}</dd>
  </dl>
  <div class="facility-map" role="group" aria-label="Instalações da sede">
   <FacilityCard
    v-for="facility in facilityMap" :id="'logistics-m-'+facility.type" :key="facility.type"
    :name="facility.name" :level="facility.level" :icon="facilities[facility.type].icon"
    :artwork="'/images/facilities/'+facility.type+'.webp'"
    :metrics="facility.level>0?facilityMetrics(facility):[]"
    :facts="facility.level>0?facilityFacts(facility):[]"
    :status="facilityStatus(facility)"
    :disabled="facility.type==='garage'&&locked"
    @open="openFacility(facility.type)"
   />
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
  <div class="depot-summary">
   <CapacityBar label="Armazenagem comprometida" :value="plannedLoad" :maximum="data.loadCapacity" />
   <CapacityBar label="Vagas de serviço ocupadas" :value="preparationUsage" :maximum="data.preparationCapacity" />
  </div>
  <ResourceViewTabs :view="kitView" label="Visão do depósito" owned-label="Meus kits" catalog-label="Comprar kits"
   :owned-count="data.inventory.length" :catalog-count="catalogGroups.length"
   owned-id="depot-inventory-view" catalog-id="depot-catalog-view" @update:view="setKitView" />
  <section v-show="kitView==='catalog'" id="depot-catalog-view" aria-label="Comprar kits">
   <div v-if="availableGroups.length" class="kit-buy-options" role="group" aria-label="Categorias disponíveis">
    <button v-for="group in availableGroups" :key="group.category" type="button" class="secondary kit-buy-card"
     :aria-label="'Comprar kit '+kitNames[group.category]" aria-haspopup="dialog" :disabled="locked"
     @click="openPurchase(group.category)">
     <ResourceArtwork variant="kit" :src="kitArtwork(group.category)" :icon="'kit-'+group.category" />
     <strong>{{kitNames[group.category]??group.category}}</strong>
    </button>
   </div>
   <p v-else>Sem espaço disponível para novos kits.</p>
   <div v-if="purchaseOrders.length" ref="pendingPurchases" tabindex="-1">
    <PendingOrderNotice :orders="purchaseOrders" :disabled="locked" @remove="cancelQueued" />
   </div>
  </section>
  <FocusDialog v-if="kitGroup&&selectedKit" :title="'Comprar kit '+kitNames[kitGroup.category]" :busy="busy" :error="error" @close="kitCategory=''">
   <ResourceArtwork class="kit-dialog-artwork" variant="kit" :src="kitArtwork(kitGroup.category)" :icon="'kit-'+kitGroup.category" />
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
  <section v-show="kitView==='owned'" id="depot-inventory-view" aria-label="Meus kits">
   <p class="service-note">Reparo e reposição automáticos na mesma vaga. Kits aptos podem interromper o serviço na mobilização.</p>
   <p v-if="data.kitServiceRates" class="service-note">Reparo: {{rateValue(data.kitServiceRates.condition)}} · Reposição: {{rateValue(data.kitServiceRates.supplies)}}</p>
   <div v-if="!data.inventory.length" class="depot-empty">
    <p>Estoque vazio.</p>
    <button type="button" class="secondary action-block" @click="setKitView('catalog')">Comprar kits</button>
   </div>
   <div v-else class="personnel-grid depot-resource-grid">
   <ResourceCard v-for="kit in data.inventory" :id="'logistics-k-'+kit.id" :key="kit.id" :status="kitBadgeStatus(kit)" :status-label="kitStatus(kit)">
    <template #artwork><ResourceArtwork variant="kit" :src="kitArtwork(kit.category)" :icon="'kit-'+kit.category" /></template>
    <template #identity><h3>Kit {{kit.name}}</h3></template>
    <template #indicators>
     <ConditionIndicator :value="kit.condition" :tone="conditionTone(kit.condition,data.minimumCondition)" />
     <ConditionIndicator label="Suprimentos" :value="kit.supplies" :tone="conditionTone(kit.supplies,data.minimumSupplies)" />
    </template>
    <template #metrics>
     <div><dt>Carga em missão</dt><dd>{{kit.missionWeight}}</dd></div>
     <div><dt>Armazenagem</dt><dd>{{kit.weight}}</dd></div>
    </template>
    <template #details>
     <p v-if="kit.status==='in_delivery'&&kit.dueTurn!=null">Entrega prevista para {{dateAt(kit.dueTurn)}}</p>
     <template v-if="kit.serviceEstimate">
      <p v-if="kit.status==='available'">Aguardando serviço automático · {{kit.serviceEstimate.task==='refurbish'?'reparo e reposição':kit.serviceEstimate.task==='maintenance'?'reparo':'reposição'}}</p>
      <p v-else-if="kit.serviceEstimate.projectedDueTurn!=null&&!kit.serviceEstimate.blocked">Conclusão estimada para {{dateAt(kit.serviceEstimate.projectedDueTurn)}}</p>
      <RecoveryServiceEstimate :estimate="kit.serviceEstimate" :active="kit.status==='maintenance'" :money="money" />
      <ul v-if="kit.status==='available'&&kit.serviceEstimate.task==='refurbish'&&kit.serviceDays" class="logistics-service-costs" aria-label="Detalhes do reparo e reposição">
       <li>Reparo: {{formatCampaignDuration(kit.serviceDays.maintenance)}} · {{money(kit.maintenanceCostCents)}}</li>
       <li>Reposição: {{formatCampaignDuration(kit.serviceDays.resupply)}} · {{money(kit.resupplyCostCents)}}</li>
      </ul>
     </template>
     <p v-else-if="kit.status==='destroyed'">Sem possibilidade de reparo.</p>
    </template>
    <template #actions>
     <button type="button" class="secondary action-block" :disabled="locked||!['available','maintenance'].includes(kit.status)||!!kit.missionId||!!scheduled(kit.id).length" @click="sale={type:'equipment',item:kit}">Vender · {{money(Math.floor(kit.priceCents*kit.condition/200))}}</button>
     <PendingOrderNotice :orders="scheduled(kit.id)" label-kind="kit" :label-code="kit.category" :disabled="locked" @remove="cancelQueued" />
    </template>
   </ResourceCard>
   </div>
  </section>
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
.facility-dossier{display:grid;gap:var(--space-3);min-width:0}
.facility-back{justify-self:start;white-space:normal;min-height:var(--control-touch-size)}
.facility-summary{display:grid;gap:var(--space-3);min-width:0;padding:var(--space-3);border:1px solid var(--command-line);background:var(--command-surface)}
.facility-capacities{display:grid;gap:var(--space-3)}
.facility-facts{display:grid;gap:var(--space-2);margin:0;min-width:0}
.facility-facts div{display:flex;justify-content:space-between;align-items:baseline;gap:var(--space-2);flex-wrap:wrap;min-width:0;padding-block:var(--space-1);border-bottom:1px solid var(--command-line)}
.facility-facts dt{min-width:0;font-size:var(--text-caption);color:var(--color-text-muted)}
.facility-facts dd{margin:0;font-weight:var(--weight-emphasis);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;min-width:0}
.facility-dossier progress{display:block;width:100%;max-width:100%}
.facility-dossier :deep(.scheduled-order){display:grid;grid-template-columns:minmax(0,1fr)}
.facility-upgrade-message{margin:0;color:var(--command-warning);font-size:var(--text-caption)}
.facility-max{padding:var(--space-3);border:1px solid var(--command-line);background:var(--command-surface);color:var(--color-text-muted);font-size:var(--text-caption)}

.installations-title{margin:0 0 var(--space-3)}
.depot-summary{display:grid;gap:var(--space-3);padding:var(--space-3);border:1px solid var(--command-line);background:var(--command-surface);margin-bottom:var(--space-3)}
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
/* Compact two-column overview, with a single column on very narrow phones. */
.facility-map{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);align-items:stretch}
@media(max-width:340px){.facility-map{grid-template-columns:minmax(0,1fr)}}
@media(min-width:700px){.facility-map{grid-template-columns:repeat(3,minmax(0,1fr))}}
.logistics-section-heading{display:grid;justify-items:start;gap:var(--space-3);margin-bottom:var(--space-4)}
.logistics-section-heading h2{margin:0}
.kit-buy-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);margin-bottom:var(--space-3)}
.kit-buy-options>.kit-buy-card{display:grid;grid-template-columns:minmax(0,56px) minmax(0,1fr);align-items:center;gap:var(--space-2);min-height:var(--control-touch-size);min-width:0;padding:var(--space-2);overflow-wrap:anywhere;text-align:left;white-space:normal}
.kit-buy-card strong{font-size:var(--text-body);line-height:1.3;min-width:0}
.kit-dialog-artwork{width:min(100%,120px);margin-inline:auto}
.depot-empty{display:grid;gap:var(--space-3)}
.depot-resource-grid{gap:var(--space-3)}
@media(max-width:340px){.kit-buy-options{grid-template-columns:minmax(0,1fr)}}
@media(min-width:700px){.kit-buy-options{grid-template-columns:repeat(3,minmax(0,1fr))}}
.kit-buy-form{display:grid;gap:var(--space-3);margin-top:var(--space-4)}
.kit-buy-form p{margin:0}
.service-note{color:var(--color-text-muted);margin:0 0 var(--space-4)}
</style>


