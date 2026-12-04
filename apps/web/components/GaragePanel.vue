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
 upgradePending:boolean
 upgradeDueTurn:number|null
 locked:boolean
 arrears:boolean
 cashCents:number
 dateAt:(turn:number|null)=>string
 money:(cents:number)=>string
}>()
const emit=defineEmits<{
 purchase:[model:Model]
 cancel:[id:string]
 upgrade:[]
}>()
function compatibleMissions(model:Model){
 return model.missionTypes?.map(type=>missionTypeNames[type]??type).join(', ')??'Todos os tipos de missão'
}
const statuses={available:'Disponível',in_delivery:'Em entrega',maintenance:'Em manutenção',in_mission:'Em missão'}
const purchases=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_purchase'&&order.command.catalogId===id)
const maintenance=(id:string)=>props.orders.filter(order=>order.kind==='vehicle_maintenance'&&order.target===id)
const spendable=computed(()=>props.cashCents-props.orders.reduce((total,order)=>total+order.costCents,0))
</script>

<template>
 <section class="panel garage-fleet" aria-label="Capacidade da garagem" data-action-card>
  <p><strong>Nível {{garage.level}} / 5</strong> · Vagas de conserto {{garage.occupiedServiceSlots}} / {{garage.serviceCapacity}}</p>
  <p class="service-note">A manutenção automática começa ao avançar o tempo, conforme as vagas livres.</p>
  <p v-if="upgradeDueTurn!==null">Melhoria em andamento · conclusão em {{dateAt(upgradeDueTurn)}}</p>
  <p v-else-if="upgradePending">Melhoria agendada</p>
  <button v-if="garage.level<5" type="button" class="secondary" aria-haspopup="dialog" :disabled="locked"
   @click="emit('upgrade')">Melhorias da garagem</button>
 </section>
 <section v-if="garage.fleet.length" class="garage-fleet" aria-label="Frota">
  <div class="personnel-grid">
   <article v-for="vehicle in garage.fleet" :key="vehicle.id" :id="'garage-fleet-'+vehicle.id" class="panel" data-action-card>
    <GarageVehicleHeader :catalog-id="vehicle.catalogId" :name="vehicle.name"
     :body-style="vehicle.bodyStyle" :description="vehicle.description" />
    <p>{{vehicle.status==='available'&&vehicle.condition===0?'Requer manutenção':statuses[vehicle.status]}} · condição {{vehicle.condition}}%</p>
    <p>Até {{vehicle.operatorCapacity}} operadores · carga {{transportLoadCapacity(vehicle.catalogId)}}</p>
    <p v-if="vehicle.dueTurn!==null">Disponível em {{dateAt(vehicle.dueTurn)}}</p>
    <PendingOrderNotice :orders="maintenance(vehicle.id)" :disabled="locked" @remove="emit('cancel',$event)" />
    <p v-if="vehicle.status==='available'&&vehicle.condition<100&&!maintenance(vehicle.id).length">
     Aguardando manutenção automática · {{money(vehicle.maintenanceCostCents)}}
    </p>
   </article>
  </div>
 </section>
 <p v-else class="service-note">Nenhum veículo na frota.</p>
 <section aria-label="Comprar veículos">
  <div class="personnel-grid">
   <article v-for="model in garage.catalog" :key="model.id" :id="'garage-model-'+model.id" class="panel" data-action-card>
    <GarageVehicleHeader :catalog-id="model.id" :name="model.name"
     :body-style="model.bodyStyle" :description="model.description" />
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
.garage-fleet,.service-note{margin:0 0 var(--space-4)}
.service-note{color:#bccbd2}
</style>
