<script setup lang="ts">
import {missionTypeNames} from '../utils/gameLabels'
import {transportLoadCapacity} from '../../../packages/engine/logistics.ts'
import type {vehicleCatalog} from '../../../packages/engine/garage.ts'
type Model=(typeof vehicleCatalog)[number]
type FleetVehicle=Model&{
 catalogId:string
 maintenanceCostCents:number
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
 garage:{catalog:Model[];fleet:FleetVehicle[];level:number;serviceCapacity:number;occupiedServiceSlots:number}
 orders:GarageOrder[]
 locked:boolean
 arrears:boolean
 cashCents:number
 dateAt:(turn:number|null)=>string
 money:(cents:number)=>string
}>()
const emit=defineEmits<{
 purchase:[model:Model]
 cancel:[id:string]
}>()
function compatibleMissions(model:Model){
 return model.missionTypes?.map(type=>missionTypeNames[type]??type).join(', ')??'Todos os tipos de missão'
}
const view=ref<'fleet'|'catalog'>('fleet')
const pendingPurchases=computed(()=>props.orders.filter(order=>order.kind==='vehicle_purchase'))
const ownedCount=(id:string)=>props.garage.fleet.filter(vehicle=>vehicle.catalogId===id).length
const statuses={available:'Disponível',in_delivery:'Em entrega',maintenance:'Em manutenção',in_mission:'Em missão'}
const purchases=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_purchase'&&order.command.catalogId===id)
const maintenance=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_maintenance'&&order.target===id)
const spendable=computed(()=>props.cashCents-props.orders.reduce((total,order)=>total+order.costCents,0))
</script>

<template>
 <div class="garage-tabs" role="group" aria-label="Visão da garagem">
  <button type="button" class="secondary" :class="{active:view==='fleet'}" :aria-pressed="view==='fleet'" aria-controls="garage-fleet-view" @click="view='fleet'">
   Minha frota <span>{{garage.fleet.length}}</span>
  </button>
  <button type="button" class="secondary" :class="{active:view==='catalog'}" :aria-pressed="view==='catalog'" aria-controls="garage-catalog-view" @click="view='catalog'">
   Comprar veículos <span>{{garage.catalog.length}}</span>
  </button>
 </div>
 <section v-show="view==='fleet'" id="garage-fleet-view" class="garage-fleet" aria-label="Minha frota">
  <div v-if="!garage.fleet.length" class="garage-empty">
   <h3>Sua frota está vazia</h3>
   <p>Compre veículos para transportar operadores e equipamentos nas missões.</p>
   <button type="button" class="secondary" @click="view='catalog'">Comprar veículos</button>
  </div>
  <template v-else>
  <p class="service-note">Manutenção cobrada por dia trabalhado. Veículos com pelo menos 20% de condição podem interromper o serviço para uma missão.</p>
  <div class="personnel-grid">
   <article v-for="vehicle in garage.fleet" :key="vehicle.id" :id="'garage-fleet-'+vehicle.id" class="panel" data-action-card>
    <GarageVehicleHeader :catalog-id="vehicle.catalogId" :name="vehicle.name"
     :body-style="vehicle.bodyStyle" :description="vehicle.description" />
    <p class="garage-status"><span class="state-badge" :class="vehicle.status==='available'&&vehicle.condition>=20?'ready':vehicle.status==='in_mission'?'active':'attention'">{{vehicle.status==='available'&&vehicle.condition===0?'Requer manutenção':statuses[vehicle.status]}}</span><span>Condição {{vehicle.condition}}%</span></p>
    <p>Até {{vehicle.operatorCapacity}} operadores · carga {{transportLoadCapacity(vehicle.catalogId)}}</p>
    <p v-if="vehicle.dueTurn!==null">{{vehicle.status==='maintenance'?'Conclusão estimada do serviço':'Entrega prevista'}} em {{dateAt(vehicle.dueTurn)}}</p>
    <PendingOrderNotice :orders="maintenance(vehicle.id)" :disabled="locked" @remove="emit('cancel',$event)" />
    <p v-if="vehicle.status==='available'&&vehicle.condition<100&&!maintenance(vehicle.id).length">
     Aguardando manutenção automática · estimativa {{money(vehicle.maintenanceCostCents)}}
    </p>
   </article>
  </div>
  </template>
 </section>
 <section v-show="view==='catalog'" id="garage-catalog-view" aria-label="Comprar veículos">
  <p class="service-note">Catálogo de veículos · as compras são executadas ao avançar o dia.</p>
  <p v-if="pendingPurchases.length" class="garage-owned">Compras agendadas: {{pendingPurchases.length}}</p>
  <div class="personnel-grid">
   <article v-for="model in garage.catalog" :key="model.id" :id="'garage-model-'+model.id" class="panel" data-action-card>
    <GarageVehicleHeader :catalog-id="model.id" :name="model.name"
     :body-style="model.bodyStyle" :description="model.description" />
    <p v-if="ownedCount(model.id)" class="garage-owned">{{ownedCount(model.id)}} na sua frota</p>
    <p>{{compatibleMissions(model)}}</p>
    <p>Até {{model.operatorCapacity}} operadores · carga {{transportLoadCapacity(model.id)}} · −{{model.fatigueReduction}} de fadiga na primeira e na última etapa</p>
    <p>{{money(model.priceCents)}} · entrega em {{formatCampaignDuration(model.deliveryTurns)}}<br>Manutenção em {{formatCampaignDuration(model.maintenanceTurns)}}</p>
    <p v-if="model.requiredGarageLevel>garage.level">Requer Garagem nível {{model.requiredGarageLevel}}</p>
    <button v-else type="button" class="primary action-block" :disabled="locked||arrears||spendable<model.priceCents"
     @click="emit('purchase',model)">Agendar compra</button>
    <PendingOrderNotice :orders="purchases(model.id)" :disabled="locked" @remove="emit('cancel',$event)" />
   </article>
  </div>
 </section>
</template>

<style scoped>
.garage-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);margin-bottom:var(--space-4)}
.garage-tabs button{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:var(--space-2);min-width:0;min-height:48px;padding:var(--space-3) var(--space-2);font-size:var(--text-body);line-height:1.3}
.garage-tabs button.active{background:var(--command-accent);border-color:var(--command-accent);color:#152015}
.garage-tabs button span{font-size:var(--text-caption);font-variant-numeric:tabular-nums}
.garage-empty{padding:var(--space-4) 0;color:#bccbd2}
.garage-empty h3{color:var(--command-accent)}
.garage-status{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-2)}
.garage-owned{color:var(--command-accent);font-weight:600}
.garage-fleet,.service-note{margin:0 0 var(--space-4)}
.service-note{color:#bccbd2}
</style>
