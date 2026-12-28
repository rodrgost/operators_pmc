import {describe,expect,it} from 'vitest';
import recoveryRules from '../packages/rules/recovery.json' with {type:'json'};
import {restFatiguePerTurn,recoveryHealthPerTurn,restTurns,emptyPersonnel} from '../packages/engine/personnel.ts';
import {seedLogistics,facilityRestRate,facilityHealingRate,facilitySpeed,config,equipmentServiceTurns,equipmentServiceSlots,startEquipmentService,facilityTurn,automaticOperatorTreatment} from '../packages/engine/logistics.ts';
import {vehicleCatalog,startVehicleMaintenance} from '../packages/engine/garage.ts';

describe('balanceamento de recuperação (fase 4)',()=>{
 it('ativa a fadiga aprovada e preserva as taxas de cura e a escala das instalações',()=>{
  const l=seedLogistics(0);
  expect(restFatiguePerTurn).toBe(12);
  expect(recoveryHealthPerTurn).toBe(4);
  expect(restTurns(27)).toBe(3);
  expect(recoveryRules.active.restFatiguePerDay).toBe(12);
  expect(config.seriousRecoveryTurns).toBe(8);
  for(let level=1;level<=5;level++){
   for(const module of l.modules.filter(m=>['administration','infirmary','depot','garage'].includes(m.type)))module.level=level;
   expect(facilityRestRate(l)).toBe([12,16.8,21.6,28.8,36][level-1]);
   expect(facilityHealingRate(l)).toBe([5,7,9,12,15][level-1]);
   expect(facilitySpeed(l,'depot')).toBe([1,1.4,1.8,2.4,3][level-1]);
   expect(facilitySpeed(l,'garage')).toBe([1,1.4,1.8,2.4,3][level-1]);
  }
 });
 it.each(['maintenance','resupply','refurbish'] as const)('calcula o prazo proporcional e uma vaga para %s',task=>{
  const kit={catalog_id:'combat-1',condition:88,supplies:68,status:'available',task:null,due_turn:null,service_json:null};
  expect(equipmentServiceTurns(kit,task)).toBe(1);
  expect(equipmentServiceSlots(task)).toBe(1);
  startEquipmentService(kit,task,10);
  expect(kit.due_turn).toBe(11);
  expect(JSON.parse(kit.service_json!)).toMatchObject({remaining:1,prepaid:false,mode:'kit-points'});
 });
 it('ativa as taxas proporcionais por categoria de veículo',()=>{
  for(const vehicle of vehicleCatalog){
   const rate={car:15,helicopter:10,airplane:8}[vehicle.type];
   const days=Math.ceil(10/rate);
   expect(vehicle.repairConditionPerDay).toBe(rate);
   const item={id:vehicle.id,catalog_id:vehicle.id,condition:90,status:'available' as const,due_turn:null,mission_id:null,service_json:null};
   startVehicleMaintenance(item,10);
   expect(item.due_turn).toBe(10+days);
   expect(JSON.parse(item.service_json!)).toMatchObject({remaining:days,prepaid:false,mode:'vehicle-points'});
  }
 });
 it('recupera fadiga e saúde simultaneamente na enfermaria',()=>{
  const l=seedLogistics(0),p=emptyPersonnel();
  p.operators.push({id:'op',health:80,fatigue:48,profile_json:JSON.stringify({name:'Operador'})});
  p.contracts.push({operator_id:'op',status:'active',start_turn:0});
  automaticOperatorTreatment(l,p,0,100000);
  facilityTurn(l,p,1);
  expect(p.operators[0]).toMatchObject({health:85,fatigue:36});
 });
});
