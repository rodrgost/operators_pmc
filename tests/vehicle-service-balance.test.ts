import {it,expect} from 'vitest';
import {seedLogistics,facilitySpeed,logisticsServiceTurn,automaticLogisticsServices,interruptService,occupiedGarageSlots} from '../packages/engine/logistics.ts';
import {startVehicleMaintenance,vehicleMaintenanceCost,vehicleMaintenanceTurns,vehicleAvailable,useMissionVehicle,type Vehicle} from '../packages/engine/garage.ts';

function fixture(catalog_id='car-1',condition=40,level=1){
 const l=seedLogistics(0);
 l.modules.find(m=>m.type==='garage')!.level=level;
 const v:Vehicle={id:'v',catalog_id,condition,status:'available',due_turn:null,mission_id:null};
 l.vehicles.push(v);
 return {l,v,speed:facilitySpeed(l,'garage')};
}

it.each([
 ['car-1',1,[1,2,4,6]],
 ['helicopter-1',2,[1,3,5,6]],
 ['airplane-1',4,[1,2,4,5]],
] as const)('prevê reparo proporcional de %s no primeiro nível elegível',(model,level,days)=>{
 for(const [i,condition] of [90,70,40,20].entries()){
  const {l,v,speed}=fixture(model,condition,level);
  const quote=vehicleMaintenanceCost(v);
  startVehicleMaintenance(v,0,speed);
  expect(v.due_turn).toBe(days[i]);
  let cash=quote;
  for(let day=1;day<=days[i];day++){
   const before=v.condition;
   cash=logisticsServiceTurn(l,day,cash).cash;
   expect(v.condition).toBeGreaterThan(before);
   if(day<days[i])expect(v.status).toBe('maintenance');
  }
  expect(cash).toBe(0);
  expect(v).toMatchObject({condition:100,status:'available',due_turn:null,service_json:null});
  expect(occupiedGarageSlots(l)).toBe(0);
 }
});

it('cobra o orçamento original uma única vez, incluindo o mínimo e o último dia parcial',()=>{
 const {l,v}=fixture('car-1',80);
 const quote=vehicleMaintenanceCost(v);
 startVehicleMaintenance(v,0);
 const first=logisticsServiceTurn(l,1,quote);
 expect(first.ledger[0].amountCents).toBe(-18750);
 expect(v.condition).toBe(95);
 const last=logisticsServiceTurn(l,2,first.cash);
 expect(last.ledger[0].amountCents).toBe(-6250);
 expect(last.cash).toBe(0);
 expect(vehicleMaintenanceCost(v)).toBe(0);
 expect(vehicleMaintenanceTurns(v)).toBe(0);
 v.condition=99;
 expect(vehicleMaintenanceCost(v)).toBe(5000);
 startVehicleMaintenance(v,3);
 expect(logisticsServiceTurn(l,4,5000).cash).toBe(0);
 expect(v.condition).toBe(100);
});

it('pausa sem caixa ou com inadimplência, atualiza previsão e aproveita melhoria de garagem',()=>{
 const {l,v,speed}=fixture('airplane-1',40,4);
 const quote=vehicleMaintenanceCost(v);
 startVehicleMaintenance(v,0,speed);
 expect(logisticsServiceTurn(l,1,0).ledger).toEqual([]);
 expect(v).toMatchObject({condition:40,due_turn:5});
 l.headquarters.arrears_cents=1;
 expect(logisticsServiceTurn(l,2,quote).ledger).toEqual([]);
 expect(v).toMatchObject({condition:40,due_turn:6});
 l.headquarters.arrears_cents=0;
 const first=logisticsServiceTurn(l,3,quote);
 expect(v.condition).toBe(59.2);
 l.modules.find(m=>m.type==='garage')!.level=5;
 const second=logisticsServiceTurn(l,4,first.cash);
 expect(v).toMatchObject({condition:83.2,due_turn:5});
 expect(logisticsServiceTurn(l,5,second.cash).cash).toBe(0);
 expect(v.condition).toBe(100);
});

it('mantém aptidão, progresso e desgaste na interrupção; reinicia com o déficit atualizado',()=>{
 const {l,v,speed}=fixture('airplane-1',19,4);
 const quote=vehicleMaintenanceCost(v);
 expect(vehicleAvailable(v)).toBe(false);
 startVehicleMaintenance(v,0,speed);
 const first=logisticsServiceTurn(l,1,quote);
 expect(v.condition).toBe(38.2);
 expect(vehicleAvailable(v)).toBe(true);
 expect(interruptService(v,1,vehicleMaintenanceCost(v))).toBe(0);
 v.mission_id='mission';
 expect(occupiedGarageSlots(l)).toBe(0);
 expect(automaticLogisticsServices(l,2,first.cash).events).toEqual([]);
 expect(logisticsServiceTurn(l,2,first.cash).ledger).toEqual([]);
 useMissionVehicle(l.vehicles,'mission',0,3,10);
 expect(v.condition).toBe(33.2);
 v.mission_id=null;
 const resumedQuote=vehicleMaintenanceCost(v);
 const start=automaticLogisticsServices(l,3,resumedQuote);
 expect(start.events).toHaveLength(1);
 expect(v.due_turn).toBe(7);
 expect(JSON.parse(v.service_json!).budget).toBe(resumedQuote);
});

it('recupera veículo com condição zero e mantém serviços legados pagos e não pagos',()=>{
 const {l,v}=fixture('car-1',0);
 expect(automaticLogisticsServices(l,0,1000000).events).toHaveLength(1);
 expect(v.due_turn).toBe(7);
 v.condition=60;v.due_turn=4;v.service_json=null;
 const quote=vehicleMaintenanceCost(v);
 expect(logisticsServiceTurn(l,1,0).ledger).toEqual([]);
 expect(v.condition).toBe(70);
 expect(interruptService(v,1,vehicleMaintenanceCost(v))).toBe(quote-Math.ceil(quote/4));
 v.condition=60;v.status='maintenance';v.due_turn=4;
 v.service_json=JSON.stringify({remaining:4,budget:quote,prepaid:false});
 const step=logisticsServiceTurn(l,1,quote);
 expect(v.condition).toBe(70);
 expect(step.cash).toBe(quote-Math.ceil(quote/4));
});
