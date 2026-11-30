<script setup lang="ts">
const {feedbackTarget,captureAction}=useActionFeedback()
const props=defineProps<{game:any;section?:string;kitNavigation?:{category:string;catalogId?:string}|null}>(),emit=defineEmits(['changed','processing','update:section'])
const dateAt=(turn:number|null|undefined,includeYear=false)=>formatCampaignTurn(props.game,turn,includeYear)
const data=ref<any>(null),busy=ref(false),error=ref(''),notice=ref(''),review=ref<any>(null),quantity=ref<number|string>(1)
const mode=computed(()=>props.section==='catalog'?'inventory':props.section==='inventory'||props.section==='garage'?props.section:'headquarters')
const depotButton=()=>document.getElementById('logistics-m-depot')
const sectionHeading=ref<HTMLElement|null>(null)
const pendingPurchases=ref<HTMLElement|null>(null)
const news=useNavigationNews()
const commands=useState<Record<string,any>>('logistics-commands',()=>({})),pending=computed({get:()=>commands.value[props.game.id]??null,set:(v:any)=>commands.value={...commands.value,[props.game.id]:v}}),locked=computed(()=>busy.value||!!pending.value)
const base=()=>'/api/v1/games/'+props.game.id,money=(n:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD'}).format(n/100)
const states:any={in_delivery:'Em entrega',available:'No depósito',reserved:'Reservado',in_use:'Em missão',maintenance:'Em preparação',destroyed:'Destruído'}
const facilities={
 administration:{icon:'company',capacityLabel:'Operadores com vínculo'},
 operations:{icon:'command',capacityLabel:'Operações simultâneas'},
 depot:{icon:'kit-logistics',capacityLabel:'Armazenagem'},
 training:{icon:'kit-combat',capacityLabel:'Vagas de treinamento'},
 intelligence:{icon:'command',capacityLabel:'Contatos por semana'},
 infirmary:{icon:'kit-medical',capacityLabel:'Vagas de tratamento'},
 garage:{icon:'kit-technical',capacityLabel:'Vagas de conserto'},
}
type FacilityType=keyof typeof facilities
interface Facility {
 type:FacilityType
 name:string
 level:number
 capacity:number
 weeklyCostCents:number
 targetLevel:number|null
 dueTurn:number|null
 nextCapacity:number|null
 nextWeeklyCostCents:number|null
 upgradeCostCents:number|null
 upgradeTurns:number|null
}
const facilityTypes=Object.keys(facilities) as FacilityType[]
const selectedFacility=ref<FacilityType|null>(null)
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
 prepare('/equipment/purchases',{catalogId:kit.id,quantity:Number(quantity.value)},'Comprar '+kit.name,kit.priceCents*Number(quantity.value),'')
 return run()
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
  selectedFacility.value='depot'
 }
}
const serviceLabels:Record<string,string>={maintenance:'Em reparo',resupply:'Em reposição',refurbish:'Em reparo e reposição'}
function kitStatus(kit:any){
 if(kit.ready)return 'Apto para envio'
 if(kit.status==='maintenance')return serviceLabels[kit.task]??'Em preparação'
 return states[kit.status]??kit.status
}
function remainingUpgradeTurns(facility:Facility){
 return facility.dueTurn===null?0:Math.max(0,facility.dueTurn-data.value.currentTurn)
}
function upgradeProgress(facility:Facility){
 return Math.max(0,(facility.upgradeTurns??0)-remainingUpgradeTurns(facility))
}
function closeFacility(){selectedFacility.value=null;review.value=null;kitCategory.value=''}
function scheduleUpgrade(type:FacilityType){
 review.value={path:'/headquarters/modules/'+type+'/upgrade',body:{}}
 return run()
}
async function refresh(){try{data.value=await $fetch(base()+'/logistics');return true}catch(e:any){error.value=e.data?.message||'Não foi possível carregar a sede.';return false}}
const scheduled=(target:string)=>(data.value?.pendingOrders??[]).filter((o:any)=>o.target===target&&o.kind!=='purchase')
const facilityOrders=(type:FacilityType)=>scheduled(type).filter((order:any)=>order.kind==='upgrade')
const preparationUsage=computed(()=>{
 const active=(data.value?.inventory??[]).filter((kit:any)=>kit.status==='maintenance')
 const queued=(data.value?.pendingOrders??[]).filter((order:any)=>order.scope==='logistics'&&Object.hasOwn(serviceLabels,order.kind))
 return active.reduce((slots:number,kit:any)=>slots+(kit.task==='refurbish'?2:1),0)
  +queued.reduce((slots:number,order:any)=>slots+(order.kind==='refurbish'?2:1),0)
})
function cancelQueued(id:string){review.value={path:'/orders/'+id+'/cancel',body:{}};return run()}
function prepare(path:string,body:any,label:string,cost:number,consequence:string){review.value={path,body,label,cost,consequence};error.value=''}
async function run(){if(busy.value||(!review.value&&!pending.value))return;const command=pending.value||{path:review.value.path,body:{...review.value.body,requestId:crypto.randomUUID(),expectedVersion:data.value.stateVersion}};pending.value=command;busy.value=true;emit('processing',true);error.value='';notice.value='';let done=false;try{const response=await $fetch<any>(base()+command.path,{method:'POST',body:command.body});if(!await refresh())return;pending.value=null;review.value=null;if(command.path==='/equipment/purchases')kitCategory.value='';notice.value=response.cancelledOrderId?'Ordem removida. A ação não será confirmada.':'';done=true}catch(e:any){if(e.status>=400&&e.status<500){pending.value=null;review.value=null;await refresh()}error.value=e.data?.message||'Falha de conexão. Repita para recuperar o mesmo comando.'}finally{busy.value=false;emit('processing',!!pending.value)}if(done)emit('changed')}
watch(()=>[props.game.id,props.game.stateVersion],async()=>{review.value=null;await refresh()})
watch(()=>props.game.id,closeFacility)
onMounted(async()=>{emit('processing',!!pending.value);await refresh()})

watch(mode,closeFacility)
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
 <section v-if="pending&&!busy" class="panel"><p>Comando aguardando confirmação. Repetir não duplica compras ou débitos.</p><button class="primary action-block" @click="run">Repetir comando</button></section>
 <template v-if="data">
 <div v-if="mode!=='headquarters'" class="logistics-section-heading">
  <button type="button" class="secondary" :disabled="locked" @click="returnToFacilities">
   {{mode==='garage'?'← Voltar às instalações':'← Voltar ao Depósito'}}
  </button>
  <h2 ref="sectionHeading" tabindex="-1">{{mode==='garage'?'Garagem':'Depósito'}}</h2>
 </div>
 <div v-if="data.headquarters.arrearsCents" class="error">Manutenção em atraso: {{money(data.headquarters.arrearsCents)}}. Compras, serviços, melhorias, novas missões e treinos suspensos. A quitação ocorre ao avançar com caixa suficiente após os salários.</div>

  <FocusDialog v-if="facilityDetail" :title="facilityDetail.name" :busy="busy" :error="error" @close="closeFacility">
   <div class="facility-details">
    <p v-if="notice" role="status">{{notice}}</p>
    <dl class="facility-facts">
     <div><dt>Nível atual</dt><dd>{{facilityDetail.level}} / 5</dd></div>
     <div v-if="facilityDetail.type==='intelligence'"><dt>Renovação dos contatos</dt><dd>{{dateAt(data.intelligenceContacts.renewalTurn)}}</dd></div>
     <div>
      <dt>{{facilityDetail.type==='depot'?'Armazenagem comprometida':facilities[facilityDetail.type].capacityLabel}}</dt>
      <dd>{{capacityUsage(facilityDetail)}}</dd>
     </div>
     <div v-if="facilityDetail.type==='depot'">
      <dt>Vagas de serviço ocupadas</dt><dd>{{preparationUsage}} / {{data.preparationCapacity}}</dd>
     </div>
     <div v-if="facilityDetail.type!=='garage'"><dt>Manutenção semanal</dt><dd>{{money(facilityDetail.weeklyCostCents)}}</dd></div>
    </dl>
    <button v-if="facilityDetail.type==='depot'" type="button" class="secondary" :disabled="locked" @click="openSection('inventory')">Gerenciar kits</button>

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
       <dt>Custo ao confirmar o avanço</dt><dd>{{money(facilityDetail.upgradeCostCents)}}</dd>
      </div>
      <div v-if="!facilityDetail.targetLevel&&facilityDetail.upgradeTurns!==null">
       <dt>Prazo</dt><dd>{{formatCampaignDuration(facilityDetail.upgradeTurns)}}</dd>
      </div>
      <div><dt>{{facilities[facilityDetail.type].capacityLabel}}</dt><dd>{{facilityDetail.capacity}} → {{facilityDetail.nextCapacity}}</dd></div>
      <div v-if="facilityDetail.type==='depot'">
       <dt>Vagas de serviço</dt><dd>{{data.preparationCapacity}} → {{data.nextPreparationCapacity}}</dd>
      </div>
      <div v-if="facilityDetail.type==='garage'&&nextGarageModels.length">
       <dt>Novos modelos</dt><dd>{{nextGarageModels.join(', ')}}</dd>
      </div>
      <div v-if="facilityDetail.type!=='garage'&&facilityDetail.nextWeeklyCostCents!==null">
       <dt>Manutenção semanal após a melhoria</dt><dd>{{money(facilityDetail.nextWeeklyCostCents)}}</dd>
      </div>
     </dl>
     <button
      v-if="!facilityDetail.targetLevel&&!facilityOrders(facilityDetail.type).length&&facilityDetail.upgradeCostCents!==null"
      type="button" class="primary"
      :disabled="locked||!!data.headquarters.arrearsCents||spendableCash<facilityDetail.upgradeCostCents"
      @click="scheduleUpgrade(facilityDetail.type)"
     >Agendar melhoria</button>
     <PendingOrderNotice :orders="facilityOrders(facilityDetail.type)" :disabled="locked" @remove="cancelQueued" />
    </section>
    <p v-else>Nível máximo atingido.</p>
    <button v-if="pending&&!busy" type="button" class="primary" @click="run">Repetir comando</button>
   </div>
  </FocusDialog>
 <template v-if="mode==='headquarters'">
  <h2 class="installations-title">Instalações</h2>
  <dl class="headquarters-maintenance">
   <dt>Manutenção semanal</dt><dd>{{money(data.headquarters.weeklyMaintenanceCents)}}</dd>
  </dl>
  <div class="facility-map" role="group" aria-label="Planta da sede">
   <button
    v-for="facility in facilityMap" :id="'logistics-m-'+facility.type" :key="facility.type"
    type="button" class="facility-room" :class="{'facility-room-operations':facility.type==='operations'}"
    data-action-card
    :aria-haspopup="facility.type==='garage'?undefined:'dialog'"
    :disabled="facility.type==='garage'&&locked"
    @click="facility.type==='garage'?openSection('garage'):selectedFacility=facility.type"
   >
    <span class="facility-room-top">
     <GameIcon :name="facilities[facility.type].icon" />
     <span>Nível {{facility.level}} / 5</span>
     <span class="facility-room-arrow" aria-hidden="true">↗</span>
    </span>
    <strong class="facility-room-name">{{facility.name}}
     <NavigationBadge v-if="facility.type==='depot'" :status="news.status(game.id,'infrastructure.inventory')" />
     <NavigationBadge v-if="facility.type==='garage'" :status="news.status(game.id,'infrastructure.garage')" />
    </strong>
    <span class="facility-room-metric">
     <span>{{facilities[facility.type].capacityLabel}}</span>
     <strong>{{capacityUsage(facility)}}</strong>
    </span>
    <span v-if="facility.type==='depot'" class="facility-room-metric">
     <span>Vagas de serviço ocupadas</span><strong>{{preparationUsage}} / {{data.preparationCapacity}}</strong>
    </span>
    <span v-if="facility.type==='garage'" class="facility-room-metric">
     <span>Veículos na frota</span><strong>{{data.garage.fleet.length}}</strong>
    </span>
    <span v-if="facility.targetLevel" class="facility-room-status">
     <GameIcon name="clock" /> Em melhoria · falta {{formatCampaignDuration(remainingUpgradeTurns(facility))}}
    </span>
    <span v-else-if="facilityOrders(facility.type).length" class="facility-room-status">
     <GameIcon name="clock" /> Melhoria agendada
    </span>
   </button>
  </div>

 </template>
 <template v-else-if="mode==='garage'">
  <GaragePanel :garage="data.garage" :orders="data.pendingOrders" :locked="locked"
   :upgrade-pending="facilityOrders('garage').length>0"
   :upgrade-due-turn="facilityMap.find(facility=>facility.type==='garage')?.dueTurn??null"
   :arrears="!!data.headquarters.arrearsCents" :cash-cents="game.cashCents" :money="money" :date-at="dateAt"
   @upgrade="selectedFacility='garage'"
   @purchase="model=>prepare('/garage/purchases',{catalogId:model.id},'Comprar '+model.name,model.priceCents,'Entrega prevista para '+dateAt(data.currentTurn+model.deliveryTurns)+'.')"
   @cancel="cancelQueued" />
  <FocusDialog v-if="review?.path.startsWith('/garage/')" :title="review.label" :busy="busy" :error="error" @close="review=null">
   <section class="inline-action decision-card">
    <p>{{review.consequence}}</p>
    <p>Cobrança ao confirmar o avanço · {{money(review.cost)}}</p>
    <button type="button" class="primary action-block" :disabled="locked" @click="run">Agendar · {{money(review.cost)}}</button>
   </section>
  </FocusDialog>
 </template>
 <template v-else>
  <dl class="headquarters-maintenance depot-summary">
   <dt>Armazenagem comprometida</dt><dd>{{plannedLoad}} / {{data.loadCapacity}}</dd>
   <dt>Vagas de serviço ocupadas</dt><dd>{{preparationUsage}} / {{data.preparationCapacity}}</dd>
  </dl>
  <p class="service-note">Reparo e reposição automáticos ao passar o turno.</p>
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
   <KitCatalogEffects :category="selectedKit.category" :quality="selectedKit.quality" :weight="selectedKit.weight" />
   <form class="kit-buy-form" @submit.prevent="schedulePurchase">
    <label class="personnel-label">Quantidade <input v-model.number="quantity" type="number" min="1" :max="kitLimit" step="1" required :disabled="locked" /></label>
    <p>Entrega em {{formatCampaignDuration(selectedKit.deliveryTurns)}} · até {{kitLimit}} por compra</p>
    <p v-if="purchaseIssue" class="purchase-issue" role="status">{{purchaseIssue}}</p>
    <button type="submit" class="primary action-block" :disabled="locked||!!purchaseIssue">Agendar · {{money(selectedKit.priceCents*Number(quantity))}}</button>
   </form>
  </FocusDialog>
  <p v-if="!data.inventory.length" class="empty">Estoque vazio.</p>
  <div v-else class="personnel-grid">
   <article v-for="kit in data.inventory" :key="kit.id" :id="'logistics-k-'+kit.id" data-action-card tabindex="-1" class="panel">
    <StateBadge :status="kit.ready?'ready':kit.status" :label="kitStatus(kit)" />
    <h3><GameLabel kind="kit" :code="kit.category" :label="'Kit '+kit.name" /></h3>
    <p>Condição {{kit.condition}} / 100<br>Suprimentos {{kit.supplies}} / 100<br>Carga {{kit.weight}}</p>
    <p v-if="kit.dueTurn!=null">Disponibilidade prevista para {{dateAt(kit.dueTurn)}}</p>
    <template v-else-if="kit.status==='available'&&kit.condition>0&&(kit.maintenanceCostCents||kit.resupplyCostCents)">
     <p>Aguardando serviço automático</p>
     <ul class="logistics-service-costs" aria-label="Custos dos serviços disponíveis">
      <li v-if="kit.maintenanceCostCents">Reparo · {{money(kit.maintenanceCostCents)}}</li>
      <li v-if="kit.resupplyCostCents">Reposição · {{money(kit.resupplyCostCents)}}</li>
      <li v-if="kit.maintenanceCostCents&&kit.resupplyCostCents">Reparo e reposição · {{money(kit.refurbishCostCents)}}</li>
     </ul>
    </template>
    <PendingOrderNotice :orders="scheduled(kit.id)" label-kind="kit" :label-code="kit.category" :disabled="locked" @remove="cancelQueued" />
   </article>
  </div>
 </template>
 </template><p v-else>Carregando infraestrutura…</p></div></template>

<style scoped>
.installations-title{margin:0 0 var(--space-3)}
.depot-summary{display:grid;grid-template-columns:auto auto;align-items:baseline}
.logistics-service-costs{margin:var(--space-1) 0 0;padding-inline-start:var(--space-4);font-size:var(--text-caption);color:#bccbd2}
.headquarters-maintenance{
 display:flex;
 align-items:baseline;
 flex-wrap:wrap;
 gap:var(--space-1) var(--space-3);
 width:fit-content;
 margin:0 0 var(--space-4);
 padding:var(--space-2) var(--space-3);
 border:1px solid var(--command-line);
 border-radius:0;
 background:var(--command-surface);
 font-size:var(--text-caption);
 color:#adbdc4;
}
.headquarters-maintenance dd{margin:0;color:#edf2f3;font-weight:650;font-variant-numeric:tabular-nums}
.facility-map {
 display:grid;
 grid-template-columns:repeat(3,minmax(0,1fr));
 gap:var(--space-4);
 padding:var(--space-4);
 border:1px solid var(--command-line);
 border-radius:0;
 background-color:#0d181d;
 background-image:
  linear-gradient(90deg,#263c45 0 1px,transparent 1px),
  linear-gradient(#263c45 0 1px,transparent 1px);
 background-size:24px 24px;
}
.facility-room {
 display:flex;
 flex-direction:column;
 align-items:stretch;
 gap:var(--space-2);
 min-width:0;
 padding:var(--space-3);
 border:1px solid #47616b;
 border-radius:0;
 background:#15262d;
 color:#e6edf0;
 text-align:left;
 line-height:1.35;
}
.facility-room-operations{
 justify-content:center;
 border-color:#6e856b;
 background:#1a2b25;
}
.facility-room:hover{border-color:var(--command-accent);background:#263b36}
.facility-room-top {
 display:flex;
 align-items:center;
 gap:var(--space-2);
 color:#c4d2d8;
 font-size:var(--text-caption);
}
.facility-room-top .game-icon{color:var(--command-accent)}
.facility-room-arrow{margin-inline-start:auto;color:var(--command-accent);font-size:1rem}
.facility-room-name{font-size:var(--text-subtitle);overflow-wrap:anywhere}
.facility-room-metric{
 display:flex;
 justify-content:space-between;
 gap:var(--space-2);
 color:#bccbd2;
 font-size:var(--text-caption);
 font-weight:400;
}
.facility-room-metric strong{color:#edf2f3;white-space:nowrap;font-variant-numeric:tabular-nums}
.facility-room-status{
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
.facility-facts div{padding:var(--space-2) var(--space-3);background:var(--command-raised);border-radius:0}
.facility-facts dt{font-size:var(--text-caption);color:#bccbd2}
.facility-facts dd{margin:var(--space-1) 0 0;font-weight:650;font-variant-numeric:tabular-nums}
.logistics-section-heading{display:grid;justify-items:start;gap:var(--space-3);margin-bottom:var(--space-4)}
.logistics-section-heading h2{margin:0}
.facility-details>button,.facility-upgrade>button{width:100%}
.facility-upgrade :deep(.scheduled-order){display:grid;grid-template-columns:minmax(0,1fr)}
@media(max-width:840px){
 .facility-map{
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:var(--space-2);
  padding:var(--space-2);
 }
}
@media(max-width:480px){
 .facility-map{grid-template-columns:minmax(0,1fr)}
}
.facility-room-metric>span{min-width:0;overflow-wrap:anywhere}
.kit-buy-title{margin:0 0 var(--space-2);font-size:var(--text-subtitle)}
.kit-buy-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:var(--space-2);margin-bottom:var(--space-4)}
.kit-buy-options>button{min-height:48px;min-width:0;overflow-wrap:anywhere}
.kit-buy-form{display:grid;gap:var(--space-3);margin-top:var(--space-4)}
.kit-buy-form p{margin:0}
.service-note{color:#bccbd2;margin:0 0 var(--space-4)}
</style>
