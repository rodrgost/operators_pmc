import logisticsRules from '../rules/logistics.json' with {type:'json'};
import recoveryRules from '../rules/recovery.json' with {type:'json'};
import operationsConfig from '../rules/operations.json' with {type:'json'};
import {completeVehicleOrders,startVehicleMaintenance,vehicleMaintenanceCost,vehicleMaintenanceTurns,vehicleMaintenanceStep,vehicleType,vehicleMinimumCondition,type Vehicle} from './garage.ts';
import {employment,injurySeverity,fatigueAfterRest,restTurns,type Personnel} from './personnel.ts';
import {rules} from '../rules/index.ts';
import {campaignTimeAt,currentMonthTurn,isMonthStart,nextMonthTurn,type CampaignCalendar} from '../rules/campaign-time.ts';
const recovery=recoveryRules.active;
// Preserve the public configuration shape for existing projections and tests.
export const config={...logisticsRules,
 seriousRecoveryTurns:recovery.seriousTreatmentMinimumDays,
 restFatiguePerTurn:recovery.restFatiguePerDay,
 infirmaryHealing:recovery.facilitySpeedPercent.map(percent=>recovery.infirmaryHealingPerDay*percent/100),
 facilitySpeedPercent:recovery.facilitySpeedPercent,
};
export interface Logistics {headquarters:any;modules:any[];equipment:any[];vehicles:Vehicle[];assignments:any[];progress:any[];activities:any[]}
export const catalog=[...config.categories,...config.legacyCategories].flatMap(category=>[1,2,3].map(quality=>({
 id:category.id+'-'+quality,
 category:category.id,
 name:category.name+' '+['I','II','III'][quality-1],
 quality,
 weight:category.weight+quality-1,
 missionWeight:category.weight+quality-1,
 priceCents:category.priceCents*quality*quality,
 deliveryTurns:config.deliveryTurns,
})));
export const purchasableKits=catalog.filter(kit=>config.categories.some(category=>category.id===kit.category));
export const itemType=(item:any)=>catalog.find(c=>c.id===item.catalog_id)!;
export function moduleLevel(l:Logistics|undefined,type:string){return l?.modules.find(m=>m.type===type)?.level??(type==='intelligence'?0:1)}
export function facilitySpeed(l:Logistics|undefined,type:string){return config.facilitySpeedPercent[moduleLevel(l,type)-1]/100}
export function facilityRestRate(l:Logistics|undefined){return Math.round(config.restFatiguePerTurn*facilitySpeed(l,'administration')*10)/10}
export function facilityHealingRate(l:Logistics|undefined){return config.infirmaryHealing[0]*facilitySpeed(l,'infirmary')}
export function moduleCapacity(l:Logistics|undefined,type:string){return config.modules.find(m=>m.id===type)!.capacities[moduleLevel(l,type)-(type==='intelligence'?0:1)]}
export function equipmentLoad(l:Logistics){return l.equipment.filter(k=>k.status!=='destroyed'&&(itemType(k).category!=='logistics'||k.mission_id)).reduce((n,k)=>n+itemType(k).weight,0)}
export function monthlyMaintenance(l:Logistics){return config.modules.reduce((n,m)=>n+m.monthlyBaseCents*moduleLevel(l,m.id),0)+Math.max(0,equipmentLoad(l)-moduleCapacity(l,'depot'))*config.overflowMonthlyCents}
function initialModule(type:string){
 return {type,level:moduleLevel(undefined,type),target_level:null,due_turn:null};
}
export function ensureLogisticsModules(l:Logistics){
 l.modules=l.modules.filter(m=>m.type!=='training');
 for(const rule of config.modules){
  if(!l.modules.some(m=>m.type===rule.id))l.modules.push(initialModule(rule.id));
 }
}
export function moduleUpgradeScale(type:string,level:number){return type==='intelligence'?level+1:level;}
const defaultCalendar:CampaignCalendar={startDate:rules.startDate};
export function seedLogistics(turn:number,calendar=defaultCalendar):Logistics{return {headquarters:{name:'Sede central',activated_turn:turn,arrears_cents:0,last_bill_turn:currentMonthTurn(calendar,turn)},modules:config.modules.map(m=>initialModule(m.id)),equipment:[],vehicles:[],assignments:[],progress:[],activities:[]}}
export function ready(k:any){return ['available','maintenance'].includes(k.status)&&!k.mission_id&&k.condition>=config.minimumCondition&&k.supplies>=config.minimumSupplies}
export function missionLoad(kits:any[]){return kits.reduce((n,k)=>n+itemType(k).missionWeight,0)}
export function transportLoadCapacity(catalogId?:string){
 const vehicle=catalogId?vehicleType(catalogId):undefined
 return vehicle?Math.min(config.maximumMissionLoad,config.vehicleBaseMissionLoad+vehicle.loadBonus):config.footMissionLoad
}
export function transportOperatorCapacity(catalogId?:string){
 return (catalogId?vehicleType(catalogId)?.operatorCapacity:undefined)??operationsConfig.maxMembers
}
export function retireLogisticsKits(l:Logistics,turn:number){
 const ledger=[]
 for(const kit of l.equipment){
  const model=itemType(kit)
  if(model.category!=='logistics'||kit.mission_id||kit.task==='retired')continue
  if(kit.status==='destroyed'&&!l.assignments.some(a=>a.equipment_id===kit.id&&a.returned_turn===turn))continue
  kit.status='destroyed'
  kit.task='retired'
  kit.due_turn=null
  ledger.push({sourceId:'retire-kit:'+kit.id,entryType:'logistics_kit_refund',turn,amountCents:model.priceCents})
 }
 return ledger
}
type EquipmentService='maintenance'|'resupply'|'refurbish';
// Both channels run independently in parallel. Multipliers produce integral
// rates at all five depot levels; round to avoid floating-point artifacts.
export function kitServiceRates(speed:number){
 return {condition:Math.round(recovery.kitRepairConditionPerDay*speed),supplies:Math.round(recovery.kitResupplySuppliesPerDay*speed)};
}
export function equipmentServiceTurns(kit:any,task:EquipmentService,speed=1){
 const rates=kitServiceRates(speed);
 return Math.max(
  task==='resupply'?0:Math.ceil(Math.max(0,100-kit.condition)/rates.condition),
  task==='maintenance'?0:Math.ceil(Math.max(0,100-kit.supplies)/rates.supplies),
 );
}
const depotPreparations=config.modules.find(m=>m.id==='depot')!.preparations!;
export const depotServiceCapacity=(l:Logistics)=>depotPreparations[moduleLevel(l,'depot')-1];
export const nextDepotServiceCapacity=(l:Logistics)=>depotPreparations[moduleLevel(l,'depot')]??null;
export const equipmentServiceSlots=(_task:string|null)=>1;
export const occupiedDepotSlots=(l:Logistics)=>l.equipment.reduce((slots,kit)=>slots+(kit.status==='maintenance'?equipmentServiceSlots(kit.task):0),0);
export const occupiedGarageSlots=(l:Logistics)=>l.vehicles.filter(vehicle=>vehicle.status==='maintenance').length;
export function isEquipmentService(task:string):task is EquipmentService{return task==='maintenance'||task==='resupply'||task==='refurbish'}
export function serviceCost(k:any,task:EquipmentService):number{
 if(task==='refurbish')return serviceCost(k,'maintenance')+serviceCost(k,'resupply');
 const c=itemType(k);
 return Math.ceil(c.priceCents*(100-(task==='maintenance'?k.condition:k.supplies))/(task==='maintenance'?200:500));
}
// The day's charge is the difference between the cost of the outstanding
// deficits before and after work. This telescopes exactly across interruptions.
function equipmentServiceStep(kit:any,task:EquipmentService,speed:number){
 const rates=kitServiceRates(speed);
 const condition=task==='resupply'?kit.condition:Math.min(100,kit.condition+rates.condition);
 const supplies=task==='maintenance'?kit.supplies:Math.min(100,kit.supplies+rates.supplies);
 const updated={...kit,condition,supplies};
 return {condition,supplies,charge:serviceCost(kit,task)-serviceCost(updated,task),days:equipmentServiceTurns(updated,task,speed)};
}
export function startEquipmentService(kit:any,task:EquipmentService,turn:number,speed=1){
 kit.status='maintenance';
 kit.task=task;
 kit.service_json=JSON.stringify({mode:'kit-points',remaining:equipmentServiceTurns(kit,task),budget:serviceCost(kit,task),prepaid:false});
 kit.due_turn=turn+equipmentServiceTurns(kit,task,speed);
}

export function automaticLogisticsServices(l:Logistics,turn:number,cash:number){
 const ledger:{sourceId:string;entryType:string;turn:number;amountCents:number}[]=[];
 const events:{type:string;title:string;description:string;important:boolean}[]=[];
 if(l.headquarters.arrears_cents>0)return {cash,ledger,events};

 let depotSlots=depotServiceCapacity(l)-occupiedDepotSlots(l);
 const kits=l.equipment.filter(kit=>kit.status==='available'&&!kit.mission_id&&kit.condition>0&&itemType(kit).category!=='logistics'&&(kit.condition<100||kit.supplies<100))
  .sort((a,b)=>Number(ready(a))-Number(ready(b))||(a.condition+a.supplies)-(b.condition+b.supplies)||a.id.localeCompare(b.id,'en'));
 for(const kit of kits){
  if(depotSlots<=0)break;
  const tasks:EquipmentService[]=kit.condition<=kit.supplies?['maintenance','resupply']:['resupply','maintenance'];
  if(kit.condition<100&&kit.supplies<100)tasks.unshift('refurbish');
  for(const task of tasks){
   const slots=equipmentServiceSlots(task),cost=serviceCost(kit,task),speed=facilitySpeed(l,'depot');
   if(slots>depotSlots||cost<=0||equipmentServiceStep(kit,task,speed).charge>cash)continue;
   startEquipmentService(kit,task,turn,speed);
   depotSlots-=slots;

   const title={maintenance:'Reparo automático iniciado',resupply:'Reposição automática iniciada',refurbish:'Reparo e reposição automáticos iniciados'}[task];
   events.push({type:'equipment_service_started',title,description:itemType(kit).name,important:false});
   break;
  }
 }

 let garageSlots=moduleCapacity(l,'garage')-occupiedGarageSlots(l);
 const vehicles=l.vehicles.filter(vehicle=>vehicle.status==='available'&&!vehicle.mission_id&&vehicle.condition<100)
  .sort((a,b)=>a.condition-b.condition||a.id.localeCompare(b.id,'en'));
 for(const vehicle of vehicles){
  if(garageSlots<=0)break;
  const speed=facilitySpeed(l,'garage');
  if(vehicleMaintenanceStep(vehicle,speed).charge>cash)continue;
  startVehicleMaintenance(vehicle,turn,speed);
  garageSlots--;

  events.push({type:'vehicle_service_started',title:'Manutenção automática iniciada',description:vehicleType(vehicle.catalog_id)!.name,important:false});
 }
 return {cash,ledger,events};
}
type ServiceState={remaining:number;budget:number;prepaid:boolean;mode?:'kit-points'|'vehicle-points'};
function serviceState(item:any,turn:number,quote:number):ServiceState{
 // Existing maintenance was paid in advance. Preserve its unused credit.
 return item.service_json?JSON.parse(item.service_json):{remaining:Math.max(1,item.due_turn-turn+1),budget:quote,prepaid:true};
}
// Read-only work estimate; it does not reserve cash or predict queue delays.
export function logisticsServiceEstimate(l:Logistics,item:any,vehicle:boolean,turn:number,cash:number){
 if(item.mission_id||!['available','maintenance'].includes(item.status)||(!vehicle&&(item.condition<=0||itemType(item).category==='logistics')))return null;
 const speed=facilitySpeed(l,vehicle?'garage':'depot');
 const active=item.status==='maintenance';
 const task=vehicle?'vehicle_maintenance':active?item.task:item.condition<100&&item.supplies<100?'refurbish':item.condition<100?'maintenance':'resupply';
 const quote=vehicle?vehicleMaintenanceCost(item):serviceCost(item,task);
 if(!active&&!quote)return null;
 const state=active?serviceState(item,turn+1,quote):null;
 let days:number,charge:number;
 if(active&&!state?.mode){
  days=Math.ceil(state!.remaining/speed);
  charge=state!.prepaid?0:Math.min(state!.budget,Math.ceil(state!.budget*Math.min(state!.remaining,speed)/state!.remaining));
 }else if(vehicle){
  days=vehicleMaintenanceTurns(item,speed);
  charge=vehicleMaintenanceStep(item,speed,state?.budget??quote).charge;
 }else{
  days=equipmentServiceTurns(item,task,speed);
  charge=equipmentServiceStep(item,task,speed).charge;
 }
 // Find the first working day on which the resource reaches its mission threshold.
 // A legacy service may restore points at a different rate; keep its algorithm.
 const fit=(condition:number,supplies:number)=>condition>=(vehicle?vehicleMinimumCondition:config.minimumCondition)&&(vehicle||supplies>=config.minimumSupplies);
 let condition=item.condition,supplies=item.supplies,remaining=state?.remaining??0;
 let readyInDays:number|null=fit(condition,supplies)?0:null;
 for(let day=1;readyInDays===null&&day<=days;day++){
  if(active&&!state?.mode){
   const work=Math.min(remaining,speed);
   if(vehicle||task!=='resupply')condition=Math.min(100,condition+Math.ceil((100-condition)*work/remaining));
   if(!vehicle&&task!=='maintenance')supplies=Math.min(100,supplies+Math.ceil((100-supplies)*work/remaining));
   remaining=Math.max(0,Math.round((remaining-work)*1000)/1000);
  }else if(vehicle)condition=vehicleMaintenanceStep({...item,condition},speed,0).condition;
  else{const step=equipmentServiceStep({...item,condition,supplies},task,speed);condition=step.condition;supplies=step.supplies;}
  if(fit(condition,supplies))readyInDays=day;
 }
 const remainingCostCents=state?.prepaid?0:state?.budget??quote;
 return {task,days,projectedDueTurn:active?turn+days:null,readyInDays,remainingCostCents,nextDayCostCents:charge,prepaid:!!state?.prepaid,legacy:active&&!state?.mode,
  blocked:state?.prepaid?null:l.headquarters.arrears_cents>0?'arrears':cash<charge?'cash':null};
}
export function interruptService(item:any,turn:number,quote:number){
 const refund=item.status==='maintenance'?serviceState(item,turn+1,quote):null;
 item.service_json=null;
 item.due_turn=null;
 item.status='available';
 if('task' in item)item.task=null;
 return refund?.prepaid?refund.budget:0;
}
export function logisticsServiceTurn(l:Logistics,turn:number,cash:number){
 const ledger:{sourceId:string;entryType:string;turn:number;amountCents:number}[]=[],events:any[]=[];
 const resources=[...l.equipment.filter(k=>k.status==='maintenance').map(item=>({item,vehicle:false})),
  ...l.vehicles.filter(v=>v.status==='maintenance').map(item=>({item,vehicle:true}))];
 for(const {item,vehicle} of resources){
  if(item.mission_id)continue;
  const task=vehicle?'vehicle_maintenance':item.task;
  const quote=vehicle?vehicleMaintenanceCost(item):serviceCost(item,task);
  const state=serviceState(item,turn,quote),speed=facilitySpeed(l,vehicle?'garage':'depot');
  if(!vehicle&&state.mode==='kit-points'){
   const step=equipmentServiceStep(item,task,speed);
   if(cash<step.charge||l.headquarters.arrears_cents>0){
    item.due_turn=turn+equipmentServiceTurns(item,task,speed);
    continue;
   }
   if(step.charge){cash-=step.charge;ledger.push({sourceId:'service:'+turn+':'+item.id,entryType:'equipment_'+task,turn,amountCents:-step.charge});}
   item.condition=step.condition;item.supplies=step.supplies;
   if(step.days===0){
    item.status='available';item.due_turn=null;item.service_json=null;item.task=null;
    events.push({type:'equipment_ready',title:'Kit disponível',description:itemType(item).name,important:false});
   }else{
    item.due_turn=turn+step.days;
    state.remaining=equipmentServiceTurns(item,task);state.budget=serviceCost(item,task);
    item.service_json=JSON.stringify(state);
   }
   continue;
  }
  if(vehicle&&state.mode==='vehicle-points'){
   const step=vehicleMaintenanceStep(item,speed,state.budget);
   if(cash<step.charge||l.headquarters.arrears_cents>0){
    item.due_turn=turn+vehicleMaintenanceTurns(item,speed);
    continue;
   }
   if(step.charge){cash-=step.charge;ledger.push({sourceId:'service:'+turn+':'+item.id,entryType:'vehicle_maintenance',turn,amountCents:-step.charge});}
   item.condition=step.condition;
   if(step.days===0){
    item.status='available';item.due_turn=null;item.service_json=null;
    events.push({type:'vehicle_maintenance_completed',title:'Manutenção concluída',description:vehicleType(item.catalog_id)!.name,important:false});
   }else{
    item.due_turn=turn+step.days;
    state.remaining=vehicleMaintenanceTurns(item);state.budget-=step.charge;
    item.service_json=JSON.stringify(state);
   }
   continue;
  }
  // Grandfather in-flight fixed-duration jobs (including prepaid credits).
  const work=Math.min(state.remaining,speed),charge=Math.min(state.budget,Math.ceil(state.budget*work/state.remaining));
  if(!state.prepaid&&(cash<charge||l.headquarters.arrears_cents>0)){
   item.due_turn=turn+Math.ceil(state.remaining/speed);
   item.service_json=JSON.stringify(state);
   continue;
  }
  if(!state.prepaid&&charge){cash-=charge;ledger.push({sourceId:'service:'+turn+':'+item.id,entryType:vehicle?'vehicle_maintenance':'equipment_'+task,turn,amountCents:-charge});}
  if(vehicle||task==='maintenance'||task==='refurbish')item.condition=Math.min(100,item.condition+Math.ceil((100-item.condition)*work/state.remaining));
  if(!vehicle&&(task==='resupply'||task==='refurbish'))item.supplies=Math.min(100,item.supplies+Math.ceil((100-item.supplies)*work/state.remaining));
  state.remaining=Math.max(0,Math.round((state.remaining-work)*1000)/1000);state.budget-=charge;
  if(state.remaining===0){
   item.status='available';item.due_turn=null;item.service_json=null;
   if(!vehicle)item.task=null;
   events.push({type:vehicle?'vehicle_maintenance_completed':'equipment_ready',title:vehicle?'Manutenção concluída':'Kit disponível',description:vehicle?vehicleType(item.catalog_id)!.name:itemType(item).name,important:false});
  }else{item.due_turn=turn+Math.ceil(state.remaining/speed);item.service_json=JSON.stringify(state);}
 }
 return {cash,ledger,events};
}
export function logisticsStart(l:Logistics,turn:number){const events:any[]=[];
 for(const m of l.modules)if(m.target_level&&m.due_turn<=turn){m.level=m.target_level;m.target_level=null;m.due_turn=null;events.push({type:'hq_upgrade_completed',title:'Melhoria concluída',description:config.modules.find(c=>c.id===m.type)!.name+' agora no nível '+m.level+'.',important:false})}
 for(const k of l.equipment)if(k.status==='in_delivery'&&k.due_turn!==null&&k.due_turn<=turn&&itemType(k).category!=='logistics'){
  if(k.task==='maintenance'||k.task==='refurbish')k.condition=100;
  if(k.task==='resupply'||k.task==='refurbish')k.supplies=100;
  k.status='available';k.due_turn=null;k.task=null;
  events.push({type:'equipment_ready',title:'Kit disponível',description:itemType(k).name+' liberado no depósito.',important:false});
 }
 return [...events,...completeVehicleOrders(l.vehicles,turn)];
}
type StageKit={id:string;catalog_id:string;condition:number;supplies:number}
export function equipmentStageEffects<T extends StageKit>(equipment:readonly T[],stage:number,type:string,specializations:ReadonlySet<string>){
 const kits=equipment.filter(k=>k.condition>0&&k.supplies>0)
  .sort((a,b)=>itemType(b).quality-itemType(a).quality||a.id.localeCompare(b.id))
 const counts:Record<string,number>={}
 let capacity=0,injuryReduction=0,fatigueReduction=0
 const cappedInjury=(value:number)=>Math.min(0.6,value)
 const cappedFatigue=(value:number)=>Math.min(3,Math.floor(value))
 const contributions=kits.map(kit=>{
  const item=itemType(kit),rule=[...config.categories,...config.legacyCategories].find(c=>c.id===item.category)!
  const duplicate=counts[item.category]??0
  counts[item.category]=duplicate+1
  const specialist=specializations.has(rule.specialization)?1.2:1
  const factor=item.quality*(kit.condition/100)*(kit.supplies/100)*specialist/(1+duplicate)
  const beforeInjury=cappedInjury(injuryReduction),beforeFatigue=cappedFatigue(fatigueReduction)
  let kitCapacity=0
  if(rule.stages.includes(stage)){
   const compatible=rule.types.some(compatibleType=>compatibleType===type)
   if(compatible)kitCapacity=rule.capacityBonus*factor
   if(compatible||rule.types.length===0)injuryReduction+=(rule.injuryReduction??0)*factor
   fatigueReduction+=(rule.fatigueReduction??0)*factor
  }
  capacity+=kitCapacity
  return {kit,duplicate,capacity:kitCapacity,injuryReduction:cappedInjury(injuryReduction)-beforeInjury,fatigueReduction:cappedFatigue(fatigueReduction)-beforeFatigue}
 })
 return {capacity,injuryReduction:cappedInjury(injuryReduction),fatigueReduction:cappedFatigue(fatigueReduction),contributions}
}
export function stageEquipment(l:Logistics,missionId:string,stage:number,type:string,crew:any[]){
 const kits=l.assignments.filter(a=>a.mission_id===missionId&&a.status==='assigned')
  .map(a=>l.equipment.find(k=>k.id===a.equipment_id)).filter(Boolean)
 const specializations=new Set<string>(crew.map(a=>JSON.parse(a.snapshot_json).specialization))
 const {contributions,...effects}=equipmentStageEffects(kits,stage,type,specializations)
 const used=contributions.map(({kit,capacity,injuryReduction,fatigueReduction})=>{
  const item=itemType(kit)
  kit.status='in_use'
  kit.condition=Math.max(0,kit.condition-config.stageWear)
  kit.supplies=Math.max(0,kit.supplies-config.stageConsumption)
  return {id:kit.id,name:item.name,category:item.category,condition:kit.condition,supplies:kit.supplies,effect:{points:capacity,injuryReduction,fatigueReduction}}
 })
 return {...effects,used}
}
export function returnEquipment(l:Logistics,missionId:string,turn:number){for(const a of l.assignments.filter(a=>a.mission_id===missionId&&a.status==='assigned')){const k=l.equipment.find(k=>k.id===a.equipment_id)!;a.status='returned';a.returned_turn=turn;k.status=k.condition===0?'destroyed':'available';k.mission_id=null;}}
// Admit after the day's activities and returns; healing starts on the next day.
export function automaticOperatorTreatment(l:Logistics,p:Personnel,turn:number,cash:number){
 const ledger:any[]=[],events:any[]=[],history:any[]=[];
 let slots=moduleCapacity(l,'infirmary')-p.reservations.filter(r=>r.kind==='recovery').length;
 const candidates=p.operators.filter(op=>op.health<100&&employment(p,op.id,turn)
  &&!p.reservations.some(r=>r.operator_id===op.id&&r.kind!=='rest'))
  .sort((a,b)=>a.health-b.health||a.id.localeCompare(b.id,'en'));
 for(const op of candidates){
  if(slots<=0||cash<config.treatmentCostCents)break;
  const requestId='auto-treatment:'+op.id+':'+turn;
  const minimum=injurySeverity(op.health)==='serious'?config.seriousRecoveryTurns:0;
  const duration=Math.max(minimum,Math.ceil((100-op.health)/facilityHealingRate(l)));
  for(const activity of l.activities)if(activity.operator_id===op.id&&activity.status==='active')activity.status='cancelled';
  p.reservations=p.reservations.filter(r=>r.operator_id!==op.id);
  p.reservations.push({operator_id:op.id,kind:'recovery',source_id:requestId,start_turn:turn,end_turn:turn+duration});
  const activity={operator_id:op.id,request_id:requestId,kind:'recovery',attribute:'combat',started_turn:turn,minimum_end_turn:turn+minimum,status:'active'};
  const previous=l.activities.find(a=>a.operator_id===op.id);
  if(previous)Object.assign(previous,activity);else l.activities.push(activity);
  cash-=config.treatmentCostCents;slots--;
  ledger.push({sourceId:'facility:'+requestId,entryType:'operator_treatment',turn,amountCents:-config.treatmentCostCents});
  events.push({type:'automatic_treatment',title:'Entrada automática na enfermaria',description:JSON.parse(op.profile_json).name+' · tratamento iniciado.',important:false});
  history.push({id:requestId,turn,event_type:'activity',title:'Tratamento automático iniciado',data_json:JSON.stringify({operatorId:op.id,command:{type:'recovery'},automatic:true})});
 }
 return {cash,ledger,events,history};
}
export function facilityTurn(l:Logistics,p:Personnel,turn:number){const managed:string[]=[];
 for(const a of l.activities.filter(a=>a.status==='active')){const r=p.reservations.find(r=>r.operator_id===a.operator_id&&r.source_id===a.request_id),op=p.operators.find(o=>o.id===a.operator_id);if(!r||!op){a.status='cancelled';continue;}managed.push(op.id);
  if(a.kind==='rest'||a.kind==='recovery')op.fatigue=fatigueAfterRest(op.fatigue,facilityRestRate(l));
  if(a.kind==='recovery')op.health=Math.min(100,op.health+facilityHealingRate(l));
  if(a.kind==='rest')r.end_turn=turn+(op.fatigue>0?restTurns(op.fatigue,facilityRestRate(l)):0);
  if(a.kind==='recovery')r.end_turn=Math.max(a.minimum_end_turn??turn,turn+Math.ceil((100-op.health)/facilityHealingRate(l)));
  if(r.end_turn<=turn)a.status='completed';
 }return managed;
}
// Saves from the 28-day cycle may have paid days before the first; that payment also covers the coming month.
export function nextHeadquartersBill(headquarters:{activated_turn:number;last_bill_turn:number},turn:number,calendar=defaultCalendar){
 const {activated_turn,last_bill_turn}=headquarters;
 const day=(value:number)=>campaignTimeAt(calendar.startDate,0,value,calendar.dailyFromTurn).getTime()/86_400_000;
 let next=nextMonthTurn(calendar,turn);
 while(next<=activated_turn||next<=last_bill_turn||(last_bill_turn>0&&day(next)-day(last_bill_turn)<config.minimumBillingDays))next=nextMonthTurn(calendar,next);
 return next;
}
export function facilitiesFinance(l:Logistics,turn:number,cash:number,calendar=defaultCalendar){const ledger:any[]=[],events:any[]=[];const h=l.headquarters;
 const monthStart=isMonthStart(calendar,turn);
 if(monthStart&&nextHeadquartersBill(h,turn-1,calendar)===turn){h.arrears_cents+=monthlyMaintenance(l);h.last_bill_turn=turn;}
 if(h.arrears_cents>0&&cash>=h.arrears_cents){const cost=h.arrears_cents;cash-=cost;h.arrears_cents=0;ledger.push({sourceId:'hq:'+turn,entryType:'headquarters_maintenance',turn,amountCents:-cost});events.push({type:'hq_maintenance_paid',title:'Manutenção da sede paga',description:'Custos de infraestrutura quitados.',important:false})}
 else if(monthStart&&h.arrears_cents>0)events.push({type:'hq_maintenance_unpaid',title:'Manutenção da sede em atraso',description:'Dívida acumulada. Novos investimentos e missões suspensos; retornos e tratamento preservados.',important:false});
 return {cash,ledger,events};
}
export function logisticsCanonical(l:Logistics){return {headquarters:l.headquarters,...Object.fromEntries(['modules','equipment','assignments','progress','activities',...(l.vehicles.length?['vehicles']:[])].map(k=>[k,[...(l as any)[k]].filter((a:any)=>k!=='assignments'||a.status==='assigned').sort((a:any,b:any)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'))]))}}
