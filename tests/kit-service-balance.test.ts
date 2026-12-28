import {describe,expect,it} from 'vitest';
import {automaticLogisticsServices,equipmentServiceTurns,facilitySpeed,interruptService,logisticsServiceTurn,occupiedDepotSlots,seedLogistics,serviceCost,startEquipmentService} from '../packages/engine/logistics.ts';

function kit(condition:number,supplies:number,id='kit'){
 return {id,catalog_id:'combat-1',condition,supplies,status:'available',task:null,mission_id:null,due_turn:null,service_json:null} as any;
}

describe('balanceamento de serviços de kits — fase 3',()=>{
 it.each([[97,92,1],[88,68,1],[79,44,2],[40,20,4],[10,10,6]])('condição %i / suprimentos %i: restauração em %i dias', (condition,supplies,days)=>{
  const l=seedLogistics(0),item=kit(condition,supplies);
  l.equipment.push(item);
  const quote=serviceCost(item,'refurbish');
  startEquipmentService(item,'refurbish',0);
  expect(item.due_turn).toBe(days);
  expect(occupiedDepotSlots(l)).toBe(1);
  let cash=quote;
  for(let day=1;day<=days;day++){
   const result=logisticsServiceTurn(l,day,cash);
   cash=result.cash;
   expect(item.condition).toBe(Math.min(100,condition+15*day));
   expect(item.supplies).toBe(Math.min(100,supplies+35*day));
   expect(item.status).toBe(day<days?'maintenance':'available');
  }
  expect(cash).toBe(0);
  expect(occupiedDepotSlots(l)).toBe(0);
 });
 it('calcula a disponibilidade nos cinco níveis e acelera no dia de melhoria',()=>{
  const l=seedLogistics(0),item=kit(40,20);
  l.equipment.push(item);
  const depot=l.modules.find(m=>m.type==='depot');
  for(let level=1;level<=5;level++){
   depot.level=level;
   expect(equipmentServiceTurns(item,'refurbish',facilitySpeed(l,'depot'))).toBe([4,3,3,2,2][level-1]);
  }
  depot.level=1;
  startEquipmentService(item,'refurbish',0);
  let cash=serviceCost(item,'refurbish');
  cash=logisticsServiceTurn(l,1,cash).cash;
  expect(item).toMatchObject({condition:55,supplies:55,due_turn:4});
  depot.level=5;
  cash=logisticsServiceTurn(l,2,cash).cash;
  expect(item).toMatchObject({condition:100,supplies:100,status:'available',due_turn:null});
  expect(cash).toBe(0);
 });
 it('pausa por caixa, interrompe para missão e cobra apenas desgaste novo ao retomar',()=>{
  const l=seedLogistics(0),item=kit(40,20);
  l.equipment.push(item);
  const originalQuote=serviceCost(item,'refurbish');
  startEquipmentService(item,'refurbish',0);
  let cash=1000000;
  const first=logisticsServiceTurn(l,1,cash);cash=first.cash;
  expect(item).toMatchObject({condition:55,supplies:55});
  const remaining=serviceCost(item,'refurbish');
  expect(cash).toBe(1000000-originalQuote+remaining);
  expect(logisticsServiceTurn(l,2,0).ledger).toEqual([]);
  expect(item).toMatchObject({condition:55,supplies:55,due_turn:5});
  expect(interruptService(item,2,remaining)).toBe(0);
  expect(occupiedDepotSlots(l)).toBe(0);
  item.mission_id='m';
  expect(logisticsServiceTurn(l,3,cash).ledger).toEqual([]);
  automaticLogisticsServices(l,3,cash);
  expect(item.status).toBe('available');
  item.condition-=3;item.supplies-=8;
  item.mission_id=null;
  const newQuote=serviceCost(item,'refurbish');
  automaticLogisticsServices(l,4,cash);
  expect(item).toMatchObject({status:'maintenance',task:'refurbish'});
  for(let day=5;day<=8;day++)cash=logisticsServiceTurn(l,day,cash).cash;
  expect(item).toMatchObject({status:'available',condition:100,supplies:100});
  expect(1000000-cash).toBe(originalQuote+(newQuote-remaining));
 });
 it('prioriza serviço combinado quando há uma vaga e usa serviço isolado se o caixa não cobre o combinado',()=>{
  const l=seedLogistics(0),item=kit(88,68),other=kit(97,92,'other');
  l.equipment.push(item,other);
  automaticLogisticsServices(l,0,serviceCost(item,'resupply'));
  expect(item).toMatchObject({status:'maintenance',task:'resupply',due_turn:1});
  expect(other.status).toBe('available');
  expect(occupiedDepotSlots(l)).toBe(1);
  logisticsServiceTurn(l,1,serviceCost(item,'resupply'));
  expect(item).toMatchObject({condition:88,supplies:100,status:'available'});
  automaticLogisticsServices(l,1,100000);
  expect(item).toMatchObject({status:'maintenance',task:'maintenance',due_turn:2});
 });
 it('preserva job de duração fixa em andamento, sem recalcular orçamento já contratado',()=>{
  const l=seedLogistics(0),item=kit(60,60);
  l.equipment.push(item);
  item.status='maintenance';item.task='refurbish';item.due_turn=8;
  item.service_json=JSON.stringify({remaining:2,budget:12345,prepaid:false});
  let cash=12345;
  cash=logisticsServiceTurn(l,7,cash).cash;
  expect(item).toMatchObject({condition:80,supplies:80,due_turn:8,status:'maintenance'});
  expect(cash).toBe(6172);
  cash=logisticsServiceTurn(l,8,cash).cash;
  expect(item).toMatchObject({condition:100,supplies:100,status:'available'});
  expect(cash).toBe(0);
 });
});
