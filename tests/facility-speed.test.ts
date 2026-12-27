import {describe,it,expect} from 'vitest';
import {seedLogistics,facilitySpeed,facilityRestRate,facilityHealingRate,startEquipmentService,logisticsServiceTurn,serviceCost} from '../packages/engine/logistics.ts';
import {startVehicleMaintenance,vehicleMaintenanceCost} from '../packages/engine/garage.ts';

describe('velocidade das instalações',()=>{
 it('aplica a mesma escala às quatro instalações e preserva a cura existente',()=>{
  const l=seedLogistics(0);
  for(let level=1;level<=5;level++){
   for(const m of l.modules)if(['administration','infirmary','depot','garage'].includes(m.type))m.level=level;
   expect(['administration','infirmary','depot','garage'].map(t=>facilitySpeed(l,t))).toEqual(Array(4).fill([1,1.4,1.8,2.4,3][level-1]));
   expect(facilityHealingRate(l)).toBe([5,7,9,12,15][level-1]);
   expect(facilityRestRate(l)).toBe([12,16.8,21.6,28.8,36][level-1]);
  }
 });
 it('acelera serviços em andamento sem alterar seu custo total',()=>{
  const l=seedLogistics(0),kit={id:'kit',catalog_id:'combat-1',status:'available',condition:50,supplies:100,mission_id:null,due_turn:null,task:null,service_json:null};
  l.equipment.push(kit);const cost=serviceCost(kit,'maintenance');startEquipmentService(kit,'maintenance',0);
  let cash=100000;cash=logisticsServiceTurn(l,1,cash).cash;
  l.modules.find(m=>m.type==='depot').level=5;
  cash=logisticsServiceTurn(l,2,cash).cash;
  expect(kit.status).toBe('available');expect(kit.condition).toBe(100);expect(100000-cash).toBe(cost);
 });
});
