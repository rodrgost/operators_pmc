<script setup lang="ts">
import {missionTypeNames} from '../utils/gameLabels'
import {transportLoadCapacity} from '../../../packages/engine/logistics.ts'
import type {vehicleCatalog} from '../../../packages/engine/garage.ts'
type Model=(typeof vehicleCatalog)[number]
type FleetVehicle=Model&{
 catalogId:string
 maintenanceCostCents:number
 serviceEstimate?:{days:number;projectedDueTurn:number|null;readyInDays:number|null;remainingCostCents:number;nextDayCostCents:number;prepaid:boolean;legacy:boolean;blocked:'arrears'|'cash'|null}|null
 condition:number
 status:'in_delivery'|'available'|'maintenance'|'in_mission'
 dueTurn:number|null
}
interface GarageOrder {
 id:string
 kind:string
 target:string
 costCents:number
 command:{catalogId?:string}
}
const props=defineProps<{
 garage:{catalog:Model[];fleet:FleetVehicle[];level:number;serviceCapacity:number;occupiedServiceSlots:number;minimumCondition?:number;repairSpeed?:number}
 orders:GarageOrder[]
 locked:boolean
 arrears:boolean
 cashCents:number
 dateAt:(turn:number|null)=>string
 money:(cents:number)=>string
}>()
const emit=defineEmits<{
 purchase:[model:Model]
 sell:[vehicle:FleetVehicle]
 cancel:[id:string]
}>()
function compatibleMissions(model:Model){
 return model.missionTypes?.map(type=>missionTypeNames[type]??type).join(', ')??'Todos os tipos de missão'
}
const view=ref<'owned'|'catalog'>('owned')
const pendingPurchases=computed(()=>props.orders.filter(order=>order.kind==='vehicle_purchase'))
const ownedCount=(id:string)=>props.garage.fleet.filter(vehicle=>vehicle.catalogId===id).length
const statuses={available:'Disponível',in_delivery:'Em entrega',maintenance:'Em manutenção',in_mission:'Em missão'}
function repairRate(model:Model){return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(Math.round(model.repairConditionPerDay*(props.garage.repairSpeed??1)*10)/10)}
const minimumCondition=computed(()=>props.garage.minimumCondition??20)
function fleetBadgeStatus(vehicle:FleetVehicle){
 return vehicle.status==='available'?(vehicle.condition>=minimumCondition.value?'ready':'unready'):vehicle.status==='in_mission'?'in_use':vehicle.status
}
function fleetBadgeLabel(vehicle:FleetVehicle){
 if(vehicle.status==='maintenance')return statuses.maintenance+(vehicle.condition>=minimumCondition.value?' · apto para envio':' · não apto')
 if(vehicle.status==='available'&&vehicle.condition<minimumCondition.value)
  return vehicle.condition===0?'Requer manutenção':'Condição insuficiente'
 return statuses[vehicle.status]
}
const purchases=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_purchase'&&order.command.catalogId===id)
const maintenance=(id:string)=>props.orders.filter(order=>['vehicle_maintenance','vehicle_sale'].includes(order.kind)&&order.target===id)
const spendable=computed(()=>props.cashCents-props.orders.reduce((total,order)=>total+order.costCents,0))
</script>

<template>
 <div class="garage-summary">
  <CapacityBar label="Vagas de conserto ocupadas" :value="garage.occupiedServiceSlots" :maximum="garage.serviceCapacity" />
 </div>
 <ResourceViewTabs v-model:view="view" label="Visão da garagem"
  owned-label="Minha frota" catalog-label="Comprar veículos"
  :owned-count="garage.fleet.length" :catalog-count="garage.catalog.length"
  owned-id="garage-fleet-view" catalog-id="garage-catalog-view" />
 <section v-show="view==='owned'" id="garage-fleet-view" class="garage-fleet" aria-label="Minha frota">
  <div v-if="!garage.fleet.length" class="garage-empty">
   <h3>Sua frota está vazia</h3>
   <p>Compre veículos para transportar operadores e equipamentos nas missões.</p>
   <button type="button" class="secondary" @click="view='catalog'">Comprar veículos</button>
  </div>
  <template v-else>
  <p class="service-note">Manutenção cobrada por dia trabalhado. Veículos com pelo menos {{minimumCondition}}% de condição podem interromper o serviço para uma missão.</p>
  <div class="personnel-grid garage-resource-grid">
   <ResourceCard v-for="vehicle in garage.fleet" :id="'garage-fleet-'+vehicle.id" :key="vehicle.id"
    :status="fleetBadgeStatus(vehicle)" :status-label="fleetBadgeLabel(vehicle)">
    <template #artwork><ResourceArtwork variant="vehicle" :src="'/images/vehicles/'+vehicle.catalogId+'.webp'" icon="kit-logistics" /></template>
    <template #identity><GarageVehicleHeader :name="vehicle.name" :body-style="vehicle.bodyStyle" /></template>
    <template #indicators>
     <ConditionIndicator :value="vehicle.condition" :tone="conditionTone(vehicle.condition,minimumCondition)" />
    </template>
    <template #metrics>
     <div><dt>Operadores</dt><dd>Até {{vehicle.operatorCapacity}}</dd></div>
     <div><dt>Capacidade de carga</dt><dd>{{transportLoadCapacity(vehicle.catalogId)}}</dd></div>
     <div><dt>Reparo na garagem</dt><dd>{{repairRate(vehicle)}} pts/dia</dd></div>
    </template>
    <template #details>
     <p>{{vehicle.description}}</p>
     <p v-if="vehicle.status==='in_delivery'&&vehicle.dueTurn!==null">Entrega prevista em {{dateAt(vehicle.dueTurn)}}</p>
     <template v-if="vehicle.serviceEstimate">
      <p v-if="vehicle.status==='available'">Aguardando manutenção automática</p>
      <p v-else-if="vehicle.serviceEstimate.projectedDueTurn!==null&&!vehicle.serviceEstimate.blocked">Conclusão estimada em {{dateAt(vehicle.serviceEstimate.projectedDueTurn)}}</p>
      <RecoveryServiceEstimate :estimate="vehicle.serviceEstimate" :active="vehicle.status==='maintenance'" :money="money" />
     </template>
    </template>
    <template #actions>
     <button type="button" class="secondary action-block" :disabled="locked||vehicle.status!=='available'||!!maintenance(vehicle.id).length" @click="emit('sell',vehicle)">Vender · {{money(Math.floor(vehicle.priceCents*vehicle.condition/200))}}</button>
     <PendingOrderNotice :orders="maintenance(vehicle.id)" :disabled="locked" @remove="emit('cancel',$event)" />
    </template>
   </ResourceCard>
  </div>
  </template>
 </section>
 <section v-show="view==='catalog'" id="garage-catalog-view" aria-label="Comprar veículos">
  <p class="service-note">Catálogo de veículos · as compras são executadas ao avançar o dia.</p>
  <p v-if="pendingPurchases.length" class="garage-owned">Compras agendadas: {{pendingPurchases.length}}</p>
  <div class="personnel-grid garage-resource-grid">
   <ResourceCard v-for="model in garage.catalog" :key="model.id" :id="'garage-model-'+model.id"
    :status="model.requiredGarageLevel>garage.level?'unready':undefined"
    :status-label="model.requiredGarageLevel>garage.level?'Requer Garagem nível '+model.requiredGarageLevel:undefined">
    <template #artwork>
     <ResourceArtwork variant="vehicle" :src="'/images/vehicles/'+model.id+'.webp'" icon="kit-logistics" :locked="model.requiredGarageLevel>garage.level" />
    </template>
    <template #identity>
     <GarageVehicleHeader :name="model.name" :body-style="model.bodyStyle" />
     <p v-if="ownedCount(model.id)" class="garage-owned">{{ownedCount(model.id)}} na sua frota</p>
    </template>
    <template #metrics>
     <div><dt>Operadores</dt><dd>Até {{model.operatorCapacity}}</dd></div>
     <div><dt>Capacidade de carga</dt><dd>{{transportLoadCapacity(model.id)}}</dd></div>
     <div><dt>Entrega</dt><dd>{{formatCampaignDuration(model.deliveryTurns)}}</dd></div>
     <div><dt>Reparo base</dt><dd>{{model.repairConditionPerDay}} pts/dia</dd></div>
     <div v-if="model.requiredGarageLevel<=garage.level"><dt>Reparo na garagem</dt><dd>{{repairRate(model)}} pts/dia</dd></div>
    </template>
    <template #details>
     <p>{{model.description}}</p>
     <p>{{compatibleMissions(model)}}</p>
     <p>−{{model.fatigueReduction}} de fadiga na primeira e na última etapa</p>
     <p><strong class="garage-price">{{money(model.priceCents)}}</strong></p>
    </template>
    <template #actions>
     <button v-if="model.requiredGarageLevel<=garage.level" type="button" class="primary action-block" :disabled="locked||arrears||spendable<model.priceCents"
      @click="emit('purchase',model)">Agendar compra</button>
     <PendingOrderNotice :orders="purchases(model.id)" :disabled="locked" @remove="emit('cancel',$event)" />
    </template>
   </ResourceCard>
  </div>
 </section>
</template>

<style scoped>
.garage-summary{padding:var(--space-3);border:1px solid var(--command-line);background:var(--command-surface);margin-bottom:var(--space-3)}
.garage-resource-grid{gap:var(--space-3)}
.garage-price{font-size:var(--text-subtitle);color:var(--color-text);font-weight:var(--weight-emphasis)}
.garage-empty{padding:var(--space-4) 0;color:#bccbd2}
.garage-empty h3{color:var(--command-accent)}
.garage-owned{color:var(--command-accent);font-weight:600;font-size:var(--text-caption);margin:0}
.garage-fleet,.service-note{margin:0 0 var(--space-4)}
.service-note{color:#bccbd2}
</style>

