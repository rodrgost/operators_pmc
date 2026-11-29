<script setup lang="ts">
interface Model {
 id:string
 name:string
 priceCents:number
 deliveryTurns:number
 loadBonus:number
 fatigueReduction:number
}
interface FleetVehicle extends Model {
 condition:number
 status:'in_delivery'|'available'|'maintenance'|'in_mission'
 dueTurn:number|null
 maintenanceCostCents:number
}
interface GarageOrder {
 id:string
 kind:string
 target:string
 costCents:number
 command:{catalogId?:string}
}
const props=defineProps<{
 garage:{catalog:Model[];fleet:FleetVehicle[];maintenanceTurns:number}
 orders:GarageOrder[]
 locked:boolean
 arrears:boolean
 cashCents:number
 dateAt:(turn:number|null)=>string
 money:(cents:number)=>string
}>()
const emit=defineEmits<{
 purchase:[model:Model]
 maintenance:[vehicle:FleetVehicle]
 cancel:[id:string]
}>()
const statuses={available:'Disponível',in_delivery:'Em entrega',maintenance:'Em manutenção',in_mission:'Em missão'}
const purchases=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_purchase'&&order.command.catalogId===id)
const maintenance=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_maintenance'&&order.target===id)
const spendable=computed(()=>props.cashCents-props.orders.reduce((total,order)=>total+order.costCents,0))
</script>

<template>
 <section aria-labelledby="garage-fleet">
  <h3 id="garage-fleet">Frota</h3>
  <p v-if="!garage.fleet.length">Ainda não há veículos na frota.</p>
  <div v-else class="personnel-grid">
   <article v-for="vehicle in garage.fleet" :key="vehicle.id" :id="'garage-fleet-'+vehicle.id" class="panel" data-action-card>
    <h4>{{vehicle.name}}</h4>
    <p>{{vehicle.status==='available'&&vehicle.condition===0?'Requer manutenção':statuses[vehicle.status]}} · condição {{vehicle.condition}}%</p>
    <p v-if="vehicle.dueTurn!==null">Disponível em {{dateAt(vehicle.dueTurn)}}</p>
    <PendingOrderNotice :orders="maintenance(vehicle.id)" :disabled="locked" @remove="emit('cancel',$event)" />
    <button v-if="vehicle.status==='available'&&!maintenance(vehicle.id).length" type="button" class="secondary action-block"
     :disabled="locked||arrears||spendable<vehicle.maintenanceCostCents"
     @click="emit('maintenance',vehicle)">Manutenção · {{money(vehicle.maintenanceCostCents)}}</button>
   </article>
  </div>
 </section>
 <section aria-labelledby="garage-catalog">
  <h3 id="garage-catalog">Comprar veículos</h3>
  <div class="personnel-grid">
   <article v-for="model in garage.catalog" :key="model.id" :id="'garage-model-'+model.id" class="panel" data-action-card>
    <h4>{{model.name}}</h4>
    <p>+{{model.loadBonus}} de carga · −{{model.fatigueReduction}} de fadiga na primeira e na última etapa</p>
    <p>{{money(model.priceCents)}} · entrega em {{formatCampaignDuration(model.deliveryTurns)}}</p>
    <button type="button" class="primary action-block" :disabled="locked||arrears||spendable<model.priceCents"
     @click="emit('purchase',model)">Revisar compra</button>
    <PendingOrderNotice :orders="purchases(model.id)" :disabled="locked" @remove="emit('cancel',$event)" />
   </article>
  </div>
 </section>
</template>
