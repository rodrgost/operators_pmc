import {supportsMission} from '../packages/engine/garage.ts';
import {transportLoadCapacity,transportOperatorCapacity} from '../packages/engine/logistics.ts';
import {returnCapacity,surveySpecialistReady} from '../packages/engine/return-transport.ts';
import {it,expect} from 'vitest';
import {setupImmediate as setup} from './online-helpers.ts';
async function fixture(seed='quality-336'){
 const s=setup(),g=(await s.call('/games',{requestId:'create',name:'Quality PMC',seed})).data,path='/games/'+g.id;
 async function state(){return (await s.call(path)).data}async function action(url:string,id:string,extra:any={}){return s.call(path+url,{requestId:id,expectedVersion:(await state()).stateVersion,...extra})}return {...s,g,path,state,action};
}
it('salário e sede vencem juntos no primeiro dia do mês; contratos renovam semanalmente',async()=>{
 const s=await fixture();
 try{
  await s.call(s.path+'/logistics');
  const {candidates}= (await s.call(s.path+'/personnel')).data;
  await s.action('/recruitment/hire','salary',{candidateId:candidates[0].id});
  const market=(await s.call(s.path+'/contracts')).data;
  expect(market.every((offer:any)=>offer.expiresTurn===7)).toBe(true);
  const center=(await s.call(s.path+'/command-center')).data;
  expect(center.advanceForecasts[6]).toMatchObject({throughTurn:7,salaryCents:0,headquartersCents:0});
  expect(center.advanceForecasts[29]).toMatchObject({throughTurn:30,salaryCents:0,headquartersCents:0});
  expect(center.advanceForecasts[30]).toMatchObject({throughTurn:31,headquartersCents:50000});
  expect(center.advanceForecasts[30].salaryCents).toBeGreaterThan(0);
  expect(center.advanceForecasts).toHaveLength(31);
  await s.action('/advance','first-week',{turns:7});
  expect((await s.state()).date).toBe('2030-01-08T00:00:00.000Z');
  expect((await s.call(s.path+'/personnel')).data.nextMarketTurn).toBe(31);
  expect((await s.call(s.path+'/finances/ledger')).data.map((entry:any)=>entry.entryType)).not.toContain('salary_payment');
  await s.action('/advance','month-end',{turns:21});
  expect((await s.state()).date).toBe('2030-01-29T00:00:00.000Z');
  expect((await s.call(s.path+'/personnel')).data.nextMarketTurn).toBe(31);
  await s.action('/advance','next-month',{turns:3});
  expect((await s.call(s.path+'/finances/ledger')).data).toEqual(expect.arrayContaining([
   expect.objectContaining({turn:31,entryType:'salary_payment'}),
   expect.objectContaining({turn:31,entryType:'headquarters_maintenance'}),
  ]));
 }finally{s.db.close()}
});
it('comando: leitura inicial não ativa módulos ou altera campanha e respeita owner',async()=>{const s=await fixture();try{const before=s.db.prepare('SELECT * FROM online_games').get();const v=await s.call(s.path+'/command-center');expect(v.status).toBe(200);expect(v.data.finance.monthlyTotalCents).toBe(0);expect(v.data.steps.map((step:any)=>step.id)).toEqual(['recruit','kits','mission']);expect(v.data.latestAdvance).toBeNull();expect(s.db.prepare('SELECT * FROM online_games').get()).toEqual(before);expect((await s.call(s.path+'/command-center',undefined,'intruder')).status).toBe(404);}finally{s.db.close()}});
it('comando: totais mensais, agenda e alertas de dívida vêm do estado real autorizado',async()=>{const s=await fixture();try{await s.call(s.path+'/logistics');const p=(await s.call(s.path+'/personnel')).data;await s.action('/recruitment/hire','hire',{candidateId:p.candidates[0].id,weeks:4});await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});let v=(await s.call(s.path+'/command-center')).data;expect(v.finance.monthlyTotalCents).toBe(v.finance.monthlySalariesCents+50000);expect(v.agenda.map((a:any)=>a.dueTurn)).toEqual([...v.agenda.map((a:any)=>a.dueTurn)].sort((a,b)=>a-b));expect(v.agenda.some((a:any)=>a.title.includes('entrega'))).toBe(true);s.db.prepare('UPDATE online_games SET cash_cents=0').run();s.db.prepare('UPDATE online_employment SET arrears_cents=10000').run();s.db.prepare('UPDATE online_headquarters SET arrears_cents=60000').run();v=(await s.call(s.path+'/command-center')).data;expect(v.finance.totalArrearsCents).toBe(70000);expect(v.finance.runwayMonths).toBe(0);expect(v.alerts.map((a:any)=>a.id)).toEqual(expect.arrayContaining(['salary-debt','hq-debt','runway']));expect(JSON.stringify(v)).not.toMatch(/"(seed|resources|risk|difficulty|audit_json)":/);}finally{s.db.close()}});
it('avanço: resumo recupera intervalo e exclui compras posteriores no mesmo turno',async()=>{const s=await fixture();try{await s.call(s.path+'/logistics');await s.action('/advance','week',{turns:31,stopOnImportant:false});const before=(await s.call(s.path+'/advances/week/summary')).data;expect(before).toMatchObject({startTurn:0,endTurn:31,processedTurns:31,expensesCents:50000,cashMovementCents:-50000});await s.action('/equipment/purchases','buy-after',{catalogId:'combat-1',quantity:1});expect((await s.call(s.path+'/advances/week/summary')).data).toEqual(before);expect((await s.call(s.path+'/command-center')).data.latestAdvance).toEqual(before);expect((await s.call(s.path+'/advances/week/summary',undefined,'intruder')).status).toBe(404);}finally{s.db.close()}});
async function campaign(chunk:number){const s=await fixture();let sequence=0;const decisions=new Set<string>();
 try{await s.call(s.path+'/logistics');await s.call(s.path+'/intelligence');for(let n=0;n<3;n++){const p=(await s.call(s.path+'/personnel')).data;expect((await s.action('/recruitment/hire','hire-'+n,{candidateId:p.candidates[0].id,weeks:4})).status).toBe(201)}
 let p=(await s.call(s.path+'/personnel')).data;const ids=p.operators.map((o:any)=>o.id);const participation=new Map<string,number>(ids.map((id:string)=>[id,0]));let peakFatigue=0;
 for(const category of ['combat','drone','communication'])expect((await s.action('/equipment/purchases','buy-'+category,{catalogId:category+'-1',quantity:1})).status).toBe(201);
 for(const type of ['operations','infirmary','depot','administration'])expect((await s.action('/headquarters/modules/'+type+'/upgrade','upgrade-'+type)).status).toBe(200);
 async function invariant(){const g=await s.state(),ledger=(await s.call(s.path+'/finances/ledger')).data;expect(ledger.reduce((n:number,e:any)=>n+e.amountCents,0)).toBe(g.cashCents);expect(s.db.prepare('PRAGMA foreign_key_check').all()).toHaveLength(0);expect((s.db.prepare('SELECT count(*) n FROM online_equipment WHERE condition<0 OR condition>100 OR supplies<0 OR supplies>100').get() as any).n).toBe(0);expect((s.db.prepare('SELECT count(*) n FROM (SELECT region_id,sum(score) total FROM online_world_influences GROUP BY region_id HAVING total!=100)').get() as any).n).toBe(0);}
 async function drive(target:number){
  while((await s.state()).currentTurn<target){
   const g=await s.state(),r=await s.action('/advance','advance-'+sequence++,{turns:Math.min(chunk,target-g.currentTurn),stopOnImportant:false});
   expect(r.status).toBe(200);expect(r.data.status).not.toBe('failed');
   const pending=(await s.call(s.path+'/decisions')).data;
   for(const decision of pending){
    decisions.add(decision.id);
    const choice=decision.fallbackAction==='complete_partial'?'complete_partial':'safer';
    expect((await s.action('/decisions/'+decision.id+'/resolve','resolve-'+decision.id,{choice})).status).toBe(200);
   }
   await invariant();
  }
 }
 await drive(6);
 for(const category of ['medical','explosives'])expect((await s.action('/equipment/purchases','buy-'+category,{catalogId:category+'-1',quantity:1})).status).toBe(201);
 const car=await s.action('/garage/purchases','buy-car',{catalogId:'car-1'});
 expect(car.status).toBe(201);
 await drive(10);
 for(let week=0;week<12;week++){
  p=(await s.call(s.path+'/personnel')).data;
  for(const op of p.operators.filter((o:any)=>!o.reservation&&o.employment)){if(op.health<60||op.fatigue>=50){const r=await s.action('/operators/'+op.id+'/activities','care-'+week+'-'+op.id,{type:op.health<60?'recovery':'rest'});expect([200,422]).toContain(r.status)}}
  const carStatus=(await s.call(s.path+'/garage')).data.fleet[0];
  const vehicleId=carStatus.ready&&carStatus.condition>=65?carStatus.id:null;
  p=(await s.call(s.path+'/personnel')).data;peakFatigue=Math.max(peakFatigue,...p.operators.map((o:any)=>o.fatigue));const free=p.operators.filter((o:any)=>ids.includes(o.id)&&o.availability==='available').sort((a:any,b:any)=>(participation.get(a.id)??0)-(participation.get(b.id)??0)||a.fatigue-b.fatigue||a.id.localeCompare(b.id)).slice(0,2),kits=(await s.call(s.path+'/equipment/inventory')).data.filter((k:any)=>k.ready),offers=(await s.call(s.path+'/contracts')).data.filter((c:any)=>c.status==='available');
  const c=offers.find((c:any)=>{
   if(free.length<c.minimumOperators)return false;
   const selected=c.requiredEquipment.map((category:string)=>kits.find((k:any)=>k.category===category));
   if(selected.some((kit:any)=>!kit))return false;
   const goal=c.returnObjective;
   const vehicle=vehicleId?carStatus:null;
   if(vehicle&&!supportsMission(vehicle,c.type,goal))return false;
   const load=selected.reduce((total:number,kit:any)=>total+kit.missionWeight,0);
   const limit=transportLoadCapacity(vehicle?.catalogId);
   if(!goal)return load<=limit;
   const capacity=returnCapacity(goal,vehicle?.type??'foot',2,load,transportOperatorCapacity(vehicle?.catalogId),limit);
   return capacity.compatible&&capacity.seats.free>=0&&capacity.load.free>=0;
  });
  if(free.length===2&&c){
   const analysis=await s.action('/intelligence/analyses','analysis-'+week,{targetType:'contract',targetId:c.id,topic:'operational'});
   expect(analysis).toMatchObject({status:201,data:{costCents:50000}});
   expect((await s.action('/contracts/'+c.id+'/accept','accept-'+week)).status).toBe(200);
   const selected=c.requiredEquipment.map((category:string)=>kits.find((k:any)=>k.category===category).id);
   if(selected.length===0){const optional=kits.find((k:any)=>k.category==='communication');if(optional)selected.push(optional.id);}
   const chosen=free.map((o:any)=>o.id);const start=await s.action('/contracts/'+c.id+'/start','mission-'+week,{memberIds:chosen,leaderId:chosen[0],deputyId:chosen[1],equipmentIds:selected,vehicleId});
   if(start.status===201)for(const id of chosen)participation.set(id,(participation.get(id)??0)+1);
   expect(start.status).toBe(201);
  }
  await drive((week+1)*28);
 }
 await invariant();p=(await s.call(s.path+'/personnel')).data;const g=await s.state(),ledger=(await s.call(s.path+'/finances/ledger')).data,report={turn:g.currentTurn,cashCents:g.cashCents,reputation:g.reputation,status:g.status,missions:s.db.prepare('SELECT status,count(*) count FROM online_missions GROUP BY status ORDER BY status').all(),decisions:decisions.size,peakFatigueAtSelection:peakFatigue,peakFatigueAtReturn:Math.max(0,...s.db.prepare('SELECT summary_json FROM online_mission_reports').all().flatMap(r=>(JSON.parse(String(r.summary_json)).crewAtReturn??[]).map((o:any)=>o.fatigue))),operatorParticipation:[...participation.values()],operatorProgress:p.operators.map((o:any)=>({specialization:o.specialization,level:o.level,xp:o.xp})),familiarityPairs:p.familiarity.map((f:any)=>f.score).sort((a:number,b:number)=>a-b),salaryPayments:ledger.filter((l:any)=>l.entryType==='salary_payment').length,headquartersPayments:ledger.filter((l:any)=>l.entryType==='headquarters_maintenance').length,services:ledger.filter((l:any)=>['equipment_maintenance','equipment_resupply','equipment_refurbish'].includes(l.entryType)).length,intelRecords:(s.db.prepare('SELECT count(*) n FROM online_intel_records').get() as any).n};
 const hashes=s.db.prepare('SELECT turn,state_hash FROM online_turn_summaries ORDER BY turn').all();expect(report.turn).toBe(336);expect(report.salaryPayments).toBe(33);expect(report.headquartersPayments).toBe(11);expect(report.cashCents).toBeGreaterThan(0);expect(report.missions.length).toBeGreaterThan(0);expect(report.services).toBeGreaterThan(0);expect(report.operatorParticipation.every(n=>n>0)).toBe(true);return {report,hashes};
 }finally{s.db.close()}
}
it('qualidade: campanha de 336 dias com todos os módulos reconcilia e reproduz lote/individual',async()=>{const batch=await campaign(28),single=await campaign(1);expect(batch.hashes).toEqual(single.hashes);expect(batch.report).toEqual(single.report);console.info('QUALITY_336 '+JSON.stringify(batch.report));},60000);
