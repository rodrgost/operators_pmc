<script setup lang="ts">
import {missionTypeNames} from '../utils/gameLabels'
import type {VehicleFamily} from '../../../packages/engine/garage.ts'
interface Model {
 id:string
 name:string
 type:VehicleFamily
 typeName:string
 missionTypes:string[]|null
 maintenanceTurns:number
 priceCents:number
 deliveryTurns:number
 loadBonus:number
 fatigueReduction:number
}
interface FleetVehicle extends Model {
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
 garage:{catalog:Model[];fleet:FleetVehicle[];serviceCapacity:number}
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
const serviceCount=computed(()=>props.garage.fleet.filter(vehicle=>vehicle.status==='maintenance').length)
const statuses={available:'Disponível',in_delivery:'Em entrega',maintenance:'Em manutenção',in_mission:'Em missão'}
const purchases=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_purchase'&&order.command.catalogId===id)
const maintenance=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_maintenance'&&order.target===id)
const spendable=computed(()=>props.cashCents-props.orders.reduce((total,order)=>total+order.costCents,0))
</script>

<template>
 <section v-if="garage.fleet.length" class="garage-fleet" aria-label="Frota">
  <p class="service-note">Manutenção automática ao passar o turno · {{serviceCount}} / {{garage.serviceCapacity}} vagas ocupadas.</p>
  <div class="personnel-grid">
   <article v-for="vehicle in garage.fleet" :key="vehicle.id" :id="'garage-fleet-'+vehicle.id" class="panel" data-action-card>
    <h4>{{vehicle.name}}</h4>
    <p>{{vehicle.status==='available'&&vehicle.condition===0?'Requer manutenção':statuses[vehicle.status]}} · condição {{vehicle.condition}}%</p>
    <p v-if="vehicle.dueTurn!==null">Disponível em {{dateAt(vehicle.dueTurn)}}</p>
    <PendingOrderNotice :orders="maintenance(vehicle.id)" :disabled="locked" @remove="emit('cancel',$event)" />
    <p v-if="vehicle.status==='available'&&vehicle.condition<100&&!maintenance(vehicle.id).length">Aguardando manutenção automática</p>
   </article>
  </div>
 </section>
 <section aria-label="Comprar veículos">
  <div class="personnel-grid">
   <article v-for="model in garage.catalog" :key="model.id" :id="'garage-model-'+model.id" class="panel" data-action-card>
    <h4>{{model.name}}</h4>
    <p>{{compatibleMissions(model)}}</p>
    <p>+{{model.loadBonus}} de carga · −{{model.fatigueReduction}} de fadiga na primeira e na última etapa</p>
    <p>{{money(model.priceCents)}} · entrega em {{formatCampaignDuration(model.deliveryTurns)}}<br>Manutenção em {{formatCampaignDuration(model.maintenanceTurns)}}</p>
    <button type="button" class="primary action-block" :disabled="locked||arrears||spendable<model.priceCents"
     @click="emit('purchase',model)">Revisar compra</button>
    <PendingOrderNotice :orders="purchases(model.id)" :disabled="locked" @remove="emit('cancel',$event)" />
   </article>
  </div>
 </section>
</template>

<style scoped>
.garage-fleet,.service-note{margin:0 0 var(--space-4)}
.service-note{color:#bccbd2}
</style>
