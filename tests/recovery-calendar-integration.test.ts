import {it,expect} from 'vitest';
import {setupImmediate as setup} from './online-helpers.ts';

it('virada do mês preserva cura e fadiga simultâneas, reparos proporcionais e cobrança mensal',async()=>{
 const s=setup();
 try{
  const g=(await s.call('/games',{requestId:'create',name:'Recovery Calendar PMC',seed:'recovery-calendar'})).data;
  const path='/games/'+g.id;
  const action=async(route:string,requestId:string,body:any={})=>s.call(path+route,{
   requestId,expectedVersion:(await s.call(path)).data.stateVersion,...body,
  });
  const advance=(id:string,turns:number)=>action('/advance',id,{turns,stopOnImportant:false});
  await s.call(path+'/logistics');
  const candidate=(await s.call(path+'/personnel')).data.candidates[0];
  expect((await action('/recruitment/hire','hire',{candidateId:candidate.id})).status).toBe(201);
  expect((await action('/equipment/purchases','kit',{catalogId:'combat-1',quantity:1})).status).toBe(201);
  expect((await action('/garage/purchases','car',{catalogId:'car-1'})).status).toBe(201);
  expect((await advance('january',30)).data.status).toBe('completed');
  const op=(await s.call(path+'/personnel')).data.operators[0];
  s.db.prepare('UPDATE online_operators SET health=85,fatigue=50 WHERE id=?').run(op.id);
  s.db.prepare("UPDATE online_equipment SET condition=76,supplies=36 WHERE id='kit-kit-0'").run();
  s.db.prepare("UPDATE online_vehicles SET condition=70 WHERE id='vehicle-car'").run();
  const before=(await s.call(path+'/logistics')).data;
  const kitCost=before.inventory[0].refurbishCostCents;
  const vehicleCost=before.garage.fleet[0].maintenanceCostCents;
  expect((await action('/operators/'+op.id+'/activities','care',{type:'recovery'})).status).toBe(200);
  expect((await action('/equipment/kit-kit-0/refurbish','kit-service')).status).toBe(200);
  expect((await action('/garage/vehicle-car/maintenance','vehicle-service')).status).toBe(200);
  const center=(await s.call(path+'/command-center')).data;
  expect(center.advanceForecasts[0]).toMatchObject({throughTurn:31,headquartersCents:50000});
  expect(center.agenda.find((entry:any)=>entry.id==='hq-maintenance').dueTurn).toBe(31);
  expect((await advance('february',1)).data.status).toBe('completed');
  expect((await s.call(path)).data.date).toBe('2030-02-01T00:00:00.000Z');
  expect((await s.call(path+'/personnel')).data.operators[0]).toMatchObject({health:90,fatigue:38,availability:'recovery'});
  let logistics=(await s.call(path+'/logistics')).data;
  expect(logistics.inventory[0]).toMatchObject({condition:91,supplies:71,status:'maintenance'});
  expect(logistics.garage.fleet[0]).toMatchObject({condition:85,status:'maintenance'});
  expect((await advance('finish-services',2)).data.status).toBe('completed');
  logistics=(await s.call(path+'/logistics')).data;
  expect(logistics.inventory[0]).toMatchObject({condition:100,supplies:100,status:'available'});
  expect(logistics.garage.fleet[0]).toMatchObject({condition:100,status:'available'});
  expect((await s.call(path+'/personnel')).data.operators[0]).toMatchObject({health:100,fatigue:14,reservation:null});
  const ledger=(await s.call(path+'/finances/ledger')).data;
  const entries=(type:string)=>ledger.filter((row:any)=>row.entryType===type);
  expect(entries('headquarters_maintenance')).toEqual([expect.objectContaining({turn:31,amountCents:-50000})]);
  expect(entries('salary_payment')).toEqual([expect.objectContaining({turn:31})]);
  expect(entries('vehicle_maintenance').reduce((sum:number,row:any)=>sum-row.amountCents,0)).toBe(vehicleCost);
  expect(entries('equipment_refurbish').reduce((sum:number,row:any)=>sum-row.amountCents,0)).toBe(kitCost);
  expect(entries('operator_treatment')).toHaveLength(1);
  expect(ledger.reduce((sum:number,row:any)=>sum+row.amountCents,0)).toBe((await s.call(path)).data.cashCents);
  expect((await s.call(path+'/command-center')).data.agenda.find((entry:any)=>entry.id==='hq-maintenance').dueTurn).toBe(59);
 }finally{s.db.close();}
});
