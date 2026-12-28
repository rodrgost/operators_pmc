import type {ReturnObjective} from '../packages/engine/return-transport.ts';
import {missionKitRequirements} from '../packages/engine/mission-kits.ts';
import {z} from 'zod';
import {ApiError,getGame,mutate,projection,type Database,type Campaign} from './persistence.ts';
import {ensurePersonnel} from './personnel.ts';
import {config,purchasableKits,itemType,seedLogistics,ensureLogisticsModules,moduleUpgradeScale,moduleLevel,moduleCapacity,facilitySpeed,equipmentLoad,monthlyMaintenance,ready,missionLoad,transportLoadCapacity,isEquipmentService,serviceCost,depotServiceCapacity,nextDepotServiceCapacity,equipmentServiceSlots,occupiedDepotSlots,occupiedGarageSlots,kitServiceRates,equipmentServiceTurns,logisticsServiceEstimate,facilityRestRate,startEquipmentService,type Logistics} from '../packages/engine/logistics.ts';
import {clientReturnVehicle,vehicleCatalog,vehicleType,vehicleMaintenanceCost,vehicleAvailable,supportsMission,startVehicleMaintenance,vehicleMinimumCondition} from '../packages/engine/garage.ts';
import recoveryRules from '../packages/rules/recovery.json' with {type:'json'};
import {liveStatuses} from '../packages/engine/operations.ts';
import type {Digest} from '../packages/engine/personnel.ts';
export const purchaseSchema=z.object({requestId:z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/),expectedVersion:z.number().int().nonnegative(),catalogId:z.string().max(40),quantity:z.number().int().min(1).max(10).default(1)}).strict();
export const vehiclePurchaseSchema=purchaseSchema.omit({quantity:true});
const tables={vehicles:{table:'online_vehicles',columns:['id','catalog_id','condition','status','due_turn','mission_id','service_json'],keys:['id']},modules:{table:'online_hq_modules',columns:['type','level','target_level','due_turn'],keys:['type']},equipment:{table:'online_equipment',columns:['id','catalog_id','condition','supplies','status','mission_id','due_turn','task','service_json'],keys:['id']},assignments:{table:'online_mission_equipment',columns:['mission_id','equipment_id','snapshot_json','status','returned_turn'],keys:['mission_id','equipment_id']},progress:{table:'online_training_progress',columns:['operator_id','attribute','progress'],keys:['operator_id','attribute']},activities:{table:'online_facility_activities',columns:['operator_id','request_id','kind','attribute','started_turn','minimum_end_turn','status'],keys:['operator_id']}};
export async function readLogistics(db:Database,id:string):Promise<Logistics>{if(db.planning)return db.planning.l;const entries=Object.entries(tables),rows=await db.batch([db.prepare('SELECT * FROM online_headquarters WHERE game_id=?').bind(id),...entries.map(([key,v])=>db.prepare('SELECT * FROM '+v.table+' WHERE game_id=?'+(key==='assignments'?" AND status='assigned'":'')+(key==='equipment'||key==='vehicles'?" AND NOT EXISTS (SELECT 1 FROM online_actions a WHERE a.game_id="+v.table+".game_id AND json_extract(a.payload_json,'$.kind')='"+(key==='equipment'?'equipment_sale':'vehicle_sale')+"' AND json_extract(a.payload_json,'$.target')="+v.table+".id)":'')+' ORDER BY '+v.keys.join(',')).bind(id))]);const clean=({game_id,...r}:any)=>r;const logistics={headquarters:rows[0].results[0]?clean(rows[0].results[0]):null,...Object.fromEntries(entries.map(([k],i)=>[k,rows[i+1].results.map(clean)]))} as Logistics;ensureLogisticsModules(logistics);return logistics;}
export function logisticsWrites(db:Database,g:Campaign,l:Logistics,guard:string,args:any[]){return [db.prepare(`INSERT INTO online_headquarters SELECT ?,?,?,?,? WHERE ${guard} ON CONFLICT(game_id) DO UPDATE SET arrears_cents=excluded.arrears_cents,last_bill_turn=excluded.last_bill_turn`).bind(g.id,l.headquarters.name,l.headquarters.activated_turn,l.headquarters.arrears_cents,l.headquarters.last_bill_turn,...args),...Object.entries(tables).map(([key,v])=>{const updates=v.columns.filter(c=>!v.keys.includes(c)&&!(key==='assignments'&&c==='snapshot_json')).map(c=>c+'=excluded.'+c).join(',');return db.prepare(`INSERT INTO ${v.table}(game_id,${v.columns.join(',')}) SELECT ?,${v.columns.map(c=>"json_extract(value,'$."+c+"')").join(',')} FROM json_each(?) WHERE ${guard} ON CONFLICT(game_id,${v.keys.join(',')}) DO UPDATE SET ${updates}`).bind(g.id,JSON.stringify((l as any)[key]),...args)})];}
export async function ensureLogistics(db:Database,id:string,owner:string,digest:Digest){await ensurePersonnel(db,id,owner,digest);for(let i=0;i<30;i++){const g=await getGame(db,id,owner);if(g.logisticsVersion!==config.version)throw new ApiError(422,'LOGISTICS_RULES_MISMATCH','Regras de logística indisponíveis.');if(g.logisticsInitialized)return;if(g.activeRequest)throw new ApiError(409,'LOCKED','Conclua o lote antes de abrir a sede.');const l=seedLogistics(g.state.turn,g);if(await mutate(db,g,{...g,logisticsInitialized:true},(guard,args)=>logisticsWrites(db,g,l,guard,args)))return;}throw new ApiError(409,'BUSY','Tente novamente.');}
function assert(c:unknown,code:string,message:string):asserts c{if(!c)throw new ApiError(422,code,message)}
export function equipmentPlan(l:Logistics,type:string,ids:string[],vehicleId?:string|null,objective?:ReturnObjective|null){
 assert(!l.headquarters.arrears_cents,'HEADQUARTERS_ARREARS','Quite a manutenção da sede antes de iniciar nova missão.');
 assert(new Set(ids).size===ids.length,'DUPLICATE_KIT','Não repita kits na formação.');
 const kits=ids.map(id=>{
  const kit=l.equipment.find(k=>k.id===id);
  assert(kit&&ready(kit)&&itemType(kit).category!=='logistics','KIT_UNAVAILABLE','Kit indisponível para novas missões.');
  return kit;
 });
 const clientVehicle=clientReturnVehicle(objective);
 assert(!vehicleId||!clientVehicle,'CLIENT_TRANSPORT_ASSIGNED','O transporte deste contrato é fornecido pelo cliente.');
 const vehicle=vehicleId?l.vehicles.find(item=>item.id===vehicleId):undefined;
 assert(!vehicleId||(vehicle&&vehicleAvailable(vehicle)),'VEHICLE_UNAVAILABLE','Veículo indisponível para a missão.');
 if(vehicle)assert(supportsMission(vehicleType(vehicle.catalog_id)!,type,objective),'VEHICLE_INCOMPATIBLE','Este veículo não é compatível com o tipo de missão.');
 const requirements=missionKitRequirements(type,objective).required;
 assert(requirements.every(category=>kits.some(k=>itemType(k).category===category)),'EQUIPMENT_REQUIRED','Selecione o equipamento obrigatório: '+requirements.map(id=>config.categories.find(c=>c.id===id)!.name).join(', '));
 const load=missionLoad(kits),loadCapacity=transportLoadCapacity(vehicle?.catalog_id??clientVehicle?.id);
 assert(load<=loadCapacity,'MISSION_LOAD','Carga acima do limite logístico da formação.');
 return {kits,vehicle,load,loadCapacity,requiredEquipment:requirements};
}
export async function facilityOccupancy(db:Database,id:string){
 return db.prepare(`SELECT
  (SELECT COUNT(*) FROM online_employment WHERE game_id=? AND status='active') AS administration,
  (SELECT COUNT(*) FROM online_missions WHERE game_id=? AND status IN (${liveStatuses.map(()=>'?').join(',')})) AS operations,
  (SELECT COUNT(*) FROM online_reservations WHERE game_id=? AND kind='training') AS training,
  (SELECT COUNT(*) FROM online_reservations WHERE game_id=? AND kind='recovery') AS infirmary
 `).bind(id,id,...liveStatuses,id,id).first();
}
function recoveryRateMetrics(l:Logistics,type:string,level:number){
 const speed=config.facilitySpeedPercent[level-1]/100;
 const points=(base:number)=>Math.round(base*speed*10)/10;
 const r=recoveryRules.active;
 if(type==='administration')return [{label:'Fadiga recuperada',rate:points(r.restFatiguePerDay)}];
 if(type==='infirmary')return [{label:'Saúde recuperada',rate:points(r.infirmaryHealingPerDay)},{label:'Fadiga durante tratamento',rate:facilityRestRate(l)}];
 if(type==='depot'){const rates=kitServiceRates(speed);return [{label:'Reparo de kits',rate:rates.condition},{label:'Reposição de suprimentos',rate:rates.supplies}];}
 if(type==='garage')return Object.entries(r.vehicleRepairConditionPerDay).map(([family,base])=>({label:({car:'Carros',helicopter:'Helicópteros',airplane:'Aviões'} as Record<string,string>)[family],rate:points(base)}));
 return [];
}
export function logisticsView(g:Campaign,l:Logistics){return {stateVersion:g.stateVersion,currentTurn:g.state.turn,garage:{
 catalog:vehicleCatalog,
 minimumCondition:vehicleMinimumCondition,
 level:moduleLevel(l,'garage'),
 serviceCapacity:moduleCapacity(l,'garage'),
 occupiedServiceSlots:occupiedGarageSlots(l),
 repairSpeed:facilitySpeed(l,'garage'),
 fleet:l.vehicles.map(vehicle=>({
  ...vehicleType(vehicle.catalog_id)!,id:vehicle.id,condition:vehicle.condition,
  status:vehicle.mission_id?'in_mission':vehicle.status,ready:vehicleAvailable(vehicle),missionId:vehicle.mission_id,catalogId:vehicle.catalog_id,dueTurn:vehicle.due_turn,maintenanceCostCents:vehicleMaintenanceCost(vehicle),serviceEstimate:logisticsServiceEstimate(l,vehicle,true,g.state.turn,g.state.cashCents),
 })),
 },headquarters:{name:l.headquarters.name,activatedTurn:l.headquarters.activated_turn,arrearsCents:l.headquarters.arrears_cents,monthlyMaintenanceCents:monthlyMaintenance(l)},modules:l.modules.map(m=>{const rule=config.modules.find(c=>c.id===m.type)!;return {type:m.type,name:rule.name,level:m.level,recoveryRates:recoveryRateMetrics(l,m.type,m.level),nextRecoveryRates:m.level<5?recoveryRateMetrics(l,m.type,m.level+1):[],speedRateBase:m.type==='administration'?config.restFatiguePerTurn:m.type==='infirmary'?config.infirmaryHealing[0]:['depot','garage'].includes(m.type)?1:null,speedPercent:['administration','infirmary','depot','garage'].includes(m.type)?config.facilitySpeedPercent[m.level-1]-100:null,nextSpeedPercent:['administration','infirmary','depot','garage'].includes(m.type)&&m.level<5?config.facilitySpeedPercent[m.level]-100:null,capacity:moduleCapacity(l,m.type),targetLevel:m.target_level,dueTurn:m.due_turn,nextCapacity:m.level<5?rule.capacities[m.level+(m.type==='intelligence'?1:0)]:null,nextMonthlyCostCents:m.level<5?rule.monthlyBaseCents*(m.level+1):null,upgradeCostCents:m.level<5?rule.upgradeBaseCents*moduleUpgradeScale(m.type,m.level):null,upgradeTurns:m.level<5?rule.upgradeTurns*moduleUpgradeScale(m.type,m.level):null,monthlyCostCents:rule.monthlyBaseCents*m.level}}),catalog:purchasableKits,kitServiceRates:kitServiceRates(facilitySpeed(l,'depot')),inventory:l.equipment.filter(k=>itemType(k).category!=='logistics'||k.mission_id).map(k=>({...itemType(k),id:k.id,catalogId:k.catalog_id,condition:k.condition,supplies:k.supplies,status:k.status,missionId:k.mission_id,dueTurn:k.due_turn,task:k.task,ready:ready(k),maintenanceCostCents:serviceCost(k,'maintenance'),resupplyCostCents:serviceCost(k,'resupply'),refurbishCostCents:serviceCost(k,'refurbish'),serviceEstimate:logisticsServiceEstimate(l,k,false,g.state.turn,g.state.cashCents),serviceDays:{maintenance:equipmentServiceTurns(k,'maintenance',facilitySpeed(l,'depot')),resupply:equipmentServiceTurns(k,'resupply',facilitySpeed(l,'depot')),refurbish:equipmentServiceTurns(k,'refurbish',facilitySpeed(l,'depot'))}})),load:equipmentLoad(l),loadCapacity:moduleCapacity(l,'depot'),preparationCapacity:depotServiceCapacity(l),nextPreparationCapacity:nextDepotServiceCapacity(l),trainingProgress:l.progress.map(p=>({operatorId:p.operator_id,attribute:p.attribute,progress:p.progress})),activities:l.activities,requirements:config.requirements,minimumCondition:config.minimumCondition,minimumSupplies:config.minimumSupplies};}
export async function logisticsAction(db:Database,id:string,owner:string,kind:string,target:string,command:any,digest:Digest,replayingOrder=false){await ensureLogistics(db,id,owner,digest);const payload=JSON.stringify({kind,target,command});for(let i=0;i<30;i++){
 const g=await getGame(db,id,owner),l=await readLogistics(db,id);const old=await db.prepare('SELECT * FROM online_actions WHERE game_id=? AND request_id=?').bind(id,command.requestId).first();if(old){if(old.payload_json!==payload)throw new ApiError(409,'REQUEST_REUSED','Identificador reutilizado com outros dados.');return JSON.parse(old.result_json)}if(await db.prepare('SELECT request_id FROM online_commands WHERE game_id=? AND request_id=?').bind(id,command.requestId).first())throw new ApiError(409,'REQUEST_REUSED','Identificador utilizado em outro comando.');if(g.activeRequest)throw new ApiError(409,'LOCKED','Existe um lote em andamento.');if(g.stateVersion!==command.expectedVersion)throw new ApiError(409,'VERSION_CONFLICT','A partida mudou. Atualize os dados.');assert(['equipment_sale','vehicle_sale'].includes(kind)||!l.headquarters.arrears_cents,'HEADQUARTERS_ARREARS','Manutenção da sede em atraso. Avance o tempo com caixa suficiente para quitar.');
 const next={...g,state:{...g.state},stateVersion:g.stateVersion+1};let cost=0,entityId=target,entryType='';
 if(kind==='purchase'){const c=purchasableKits.find(c=>c.id===command.catalogId);assert(c,'CATALOG_NOT_FOUND','Kit não encontrado.');assert(equipmentLoad(l)+c.weight*command.quantity<=moduleCapacity(l,'depot'),'DEPOT_CAPACITY','Capacidade do depósito insuficiente.');cost=c.priceCents*command.quantity;entryType='equipment_purchase';for(let n=0;n<command.quantity;n++){entityId='kit-'+command.requestId+'-'+n;l.equipment.push({id:entityId,catalog_id:c.id,condition:100,supplies:100,status:'in_delivery',mission_id:null,due_turn:g.state.turn+config.deliveryTurns,task:'delivery'});}}
 else if(kind==='vehicle_purchase'){
  const model=vehicleType(command.catalogId);
  assert(model,'VEHICLE_NOT_FOUND','Modelo de veículo não encontrado.');
  // Orders saved before garage upgrades were introduced can still be confirmed.
  assert(replayingOrder||moduleLevel(l,'garage')>=model.requiredGarageLevel,'GARAGE_LEVEL_REQUIRED','Este modelo exige Garagem nível '+model.requiredGarageLevel+'.');
  cost=model.priceCents;entryType='vehicle_purchase';entityId='vehicle-'+command.requestId;
  l.vehicles.push({id:entityId,catalog_id:model.id,condition:100,status:'in_delivery',due_turn:g.state.turn+model.deliveryTurns,mission_id:null});
 }
 else if(kind==='equipment_sale'){
  const index=l.equipment.findIndex(item=>item.id===target),kit=l.equipment[index];
  assert(kit&&['available','maintenance'].includes(kit.status)&&!kit.mission_id&&itemType(kit).category!=='logistics','KIT_UNAVAILABLE','O kit precisa estar no depósito e sem missão para ser vendido.');
  cost=-Math.floor(itemType(kit).priceCents*kit.condition/200);entryType='equipment_sale';l.equipment.splice(index,1);
 }
 else if(kind==='vehicle_sale'){
  const index=l.vehicles.findIndex(item=>item.id===target),vehicle=l.vehicles[index];
  assert(vehicle&&vehicle.status==='available'&&!vehicle.mission_id,'VEHICLE_UNAVAILABLE','O veículo precisa estar na garagem, sem missão ou manutenção em andamento, para ser vendido.');
  cost=-Math.floor(vehicleType(vehicle.catalog_id)!.priceCents*vehicle.condition/200);entryType='vehicle_sale';l.vehicles.splice(index,1);
 }
 else if(kind==='vehicle_maintenance'){
  const vehicle=l.vehicles.find(vehicle=>vehicle.id===target);
  assert(vehicle&&vehicle.status==='available'&&!vehicle.mission_id,'VEHICLE_UNAVAILABLE','Veículo indisponível para manutenção.');
  assert(replayingOrder||occupiedGarageSlots(l)<moduleCapacity(l,'garage'),'GARAGE_SERVICE_CAPACITY','Todas as vagas de conserto da Garagem estão ocupadas.');
  cost=0;entryType='vehicle_maintenance';
  assert(vehicle.condition<100,'SERVICE_UNNECESSARY','O veículo já está em condição plena.');
  startVehicleMaintenance(vehicle,g.state.turn,facilitySpeed(l,'garage'));
 }
 else if(kind==='upgrade'){const m=l.modules.find(m=>m.type===target),rule=config.modules.find(m=>m.id===target);assert(m&&rule,'MODULE_NOT_FOUND','Módulo não encontrado.');assert(!m.target_level&&m.level<5,'UPGRADE_UNAVAILABLE','Melhoria em andamento ou nível máximo atingido.');cost=rule.upgradeBaseCents*moduleUpgradeScale(m.type,m.level);entryType='headquarters_upgrade';m.target_level=m.level+1;m.due_turn=g.state.turn+rule.upgradeTurns*moduleUpgradeScale(m.type,m.level);}
 else {assert(isEquipmentService(kind),'UNKNOWN_ACTION','Serviço não encontrado.');const k=l.equipment.find(k=>k.id===target);assert(k&&k.status==='available'&&k.condition>0&&itemType(k).category!=='logistics','KIT_UNAVAILABLE','Kit não está disponível para serviço.');
  assert(occupiedDepotSlots(l)+equipmentServiceSlots(kind)<=depotServiceCapacity(l),'PREPARATION_CAPACITY','Todas as vagas do Depósito para reparo e reposição de kits estão ocupadas.');
  const quote=serviceCost(k,kind);assert(quote>0,'SERVICE_UNNECESSARY','O kit já está em condição plena para este serviço.');cost=0;entryType='equipment_'+kind;startEquipmentService(k,kind,g.state.turn,facilitySpeed(l,'depot'));}
 assert(cost<=0||g.state.cashCents>=cost,'INSUFFICIENT_CASH','Caixa insuficiente para esta ação.');next.state.cashCents-=cost;const response={...projection(next),action:kind,entityId,costCents:cost};
 if(await mutate(db,g,next,(guard,args)=>[...logisticsWrites(db,g,l,guard,args),...(cost?[db.prepare(`INSERT INTO online_ledger SELECT ?,?,?,?,? WHERE ${guard}`).bind(id,'logistics:'+command.requestId,entryType,g.state.turn,-cost,...args)]:[]),db.prepare(`INSERT INTO online_actions SELECT ?,?,?,? WHERE ${guard}`).bind(id,command.requestId,payload,JSON.stringify(response),...args)]))return response;
 }throw new ApiError(409,'BUSY','Tente novamente com o mesmo comando.');}


