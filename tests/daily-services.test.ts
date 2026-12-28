import {it,expect} from 'vitest';
import {seedLogistics,startEquipmentService,logisticsServiceTurn,automaticLogisticsServices,occupiedDepotSlots,ready,serviceCost,interruptService} from '../packages/engine/logistics.ts';
import {startVehicleMaintenance,vehicleAvailable,vehicleMinimumCondition,vehicleMaintenanceCost} from '../packages/engine/garage.ts';

it('cobra apenas os dias trabalhados, melhora gradualmente e pausa sem caixa',()=>{
 const l=seedLogistics(0),kit={id:'kit',catalog_id:'combat-1',status:'available',condition:50,supplies:50,mission_id:null,due_turn:null,task:null,service_json:null} as any;
 l.equipment.push(kit);
 const quote=serviceCost(kit,'refurbish');
 startEquipmentService(kit,'refurbish',0);
 expect(ready(kit)).toBe(true);
 expect(occupiedDepotSlots(l)).toBe(1);
 const noCash=logisticsServiceTurn(l,1,0);
 expect(noCash.ledger).toEqual([]);expect(kit.condition).toBe(50);expect(kit.due_turn).toBe(5);
 let cash=quote,total=0;
 for(let day=2;day<=5;day++){
  const result=logisticsServiceTurn(l,day,cash);cash=result.cash;total+=result.ledger.reduce((n,e)=>n-e.amountCents,0);
  if(day===2)expect(kit).toMatchObject({condition:65,supplies:85});
  if(day===3)expect(kit).toMatchObject({condition:80,supplies:100,status:'maintenance'});
 }
 expect(total).toBe(quote);expect(cash).toBe(0);
 expect(kit).toMatchObject({condition:100,supplies:100,status:'available',due_turn:null,service_json:null});
 expect(occupiedDepotSlots(l)).toBe(0);
});

it('interrompe manutenção de veículo apto, não cobra na missão e retoma ao voltar',()=>{
 const l=seedLogistics(0),vehicle={id:'car',catalog_id:'car-1',condition:40,status:'available' as const,due_turn:null,mission_id:null} as any;
 l.vehicles.push(vehicle);startVehicleMaintenance(vehicle,0);
 expect(vehicleAvailable(vehicle)).toBe(true);
 expect(vehicleAvailable({...vehicle,condition:vehicleMinimumCondition-1})).toBe(false);
 const first=logisticsServiceTurn(l,1,100000);
 expect(first.cash).toBeLessThan(100000);expect(vehicle.condition).toBe(55);
 expect(interruptService(vehicle,1,vehicleMaintenanceCost(vehicle))).toBe(0);
 vehicle.mission_id='mission';
 expect(vehicleAvailable(vehicle)).toBe(false);
 expect(logisticsServiceTurn(l,2,first.cash).ledger).toEqual([]);
 vehicle.mission_id=null;vehicle.condition=45;
 const resumed=automaticLogisticsServices(l,3,first.cash);
 expect(resumed.cash).toBe(first.cash);expect(vehicle.status).toBe('maintenance');
 expect(logisticsServiceTurn(l,4,first.cash).cash).toBeLessThan(first.cash);
});

it('preserva o crédito de serviços antigos pagos antecipadamente',()=>{
 const l=seedLogistics(0),kit={id:'legacy',catalog_id:'combat-1',status:'maintenance',condition:60,supplies:100,mission_id:null,due_turn:4,task:'maintenance'} as any;
 l.equipment.push(kit);
 const quote=serviceCost(kit,'maintenance');
 const first=logisticsServiceTurn(l,1,0);
 expect(first.ledger).toEqual([]);expect(kit.condition).toBe(70);
 expect(interruptService(kit,1,serviceCost(kit,'maintenance'))).toBe(quote-Math.ceil(quote/4));
 expect(kit).toMatchObject({status:'available',condition:70,due_turn:null,task:null});
});
