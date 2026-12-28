import {it,expect} from 'vitest';
import {setup} from './online-helpers.ts';

async function fixture(logistics=true){
 const s=setup(),g=(await s.call('/games',{requestId:'create',name:'Execution PMC',seed:'execution'})).data,path='/games/'+g.id;
 if(logistics)await s.call(path+'/logistics');
 async function action(url:string,id:string,body:any={}){const current=(await s.call(path)).data;return s.call(path+url,{requestId:id,expectedVersion:current.stateVersion,...body});}
 const pass=(id:string,turns=1)=>action('/advance',id,{turns,stopOnImportant:false});
 const people=() => s.call(path+'/personnel').then(r=>r.data);
 const p=await people();await action('/recruitment/hire','hire',{candidateId:p.candidates[0].id,weeks:4});await pass('hire-turn');
 const operatorId=(await people()).operators[0].id;
 return {...s,g,path,action,pass,people,operatorId};
}
for(const logistics of [true,false])it(`descanso progressivo conta o primeiro avanço e termina ao zerar (logística=${logistics})`,async()=>{
 const s=await fixture(logistics);try{
  s.db.prepare('UPDATE online_operators SET fatigue=27 WHERE game_id=?').run(s.g.id);
  const started=await s.action('/operators/'+s.operatorId+'/activities','rest',{type:'rest'});
  expect(started.data).toMatchObject({action:'activity',currentTurn:1,dueTurn:4});
  expect((await s.people()).operators[0]).toMatchObject({fatigue:27,reservation:{start_turn:1,end_turn:4},restTurns:3});
  const center=(await s.call(s.path+'/command-center')).data;
  expect(center.pendingOrders).toHaveLength(0);
  expect(center.agenda).toContainEqual(expect.objectContaining({id:'activity-'+s.operatorId,dueTurn:4,firstPeriodPending:true}));
  await s.pass('first');expect((await s.people()).operators[0]).toMatchObject({fatigue:15,availability:'rest',reservation:{end_turn:4}});
  await s.pass('second');expect((await s.people()).operators[0].fatigue).toBe(3);
  await s.pass('third');expect((await s.people()).operators[0]).toMatchObject({fatigue:0,availability:'available',reservation:null});
 }finally{s.db.close()}
});
it('descanso interrompe imediatamente, preserva recuperação e permite nova ordem no mesmo turno',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_operators SET fatigue=40 WHERE game_id=?').run(s.g.id);
  await s.action('/operators/'+s.operatorId+'/activities','rest',{type:'rest'});await s.pass('first');
  const g=(await s.call(s.path)).data,body={requestId:'cancel',expectedVersion:g.stateVersion};
  const stopped=await s.call(s.path+'/operators/'+s.operatorId+'/activities/cancel',body);
  expect(stopped.data).toMatchObject({action:'activity_cancel',currentTurn:2});
  // Repeating the same command must return its original result after the reservation is gone.
  expect((await s.call(s.path+'/operators/'+s.operatorId+'/activities/cancel',body)).data).toEqual(stopped.data);
  expect((await s.people()).operators[0]).toMatchObject({fatigue:28,reservation:null});
  expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(0);
  expect((await s.action('/operators/'+s.operatorId+'/activities','resume-rest',{type:'rest'})).data).toMatchObject({action:'activity',currentTurn:2});
 }finally{s.db.close()}
});
it('descanso desnecessário é recusado e descanso curto termina no primeiro avanço',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_operators SET fatigue=0 WHERE game_id=?').run(s.g.id);
  expect((await s.action('/operators/'+s.operatorId+'/activities','zero',{type:'rest'})).data.code).toBe('REST_UNNECESSARY');
  s.db.prepare('UPDATE online_operators SET fatigue=3 WHERE game_id=?').run(s.g.id);
  await s.action('/operators/'+s.operatorId+'/activities','short',{type:'rest'});await s.pass('short-turn');
  expect((await s.people()).operators[0]).toMatchObject({fatigue:0,reservation:null});
 }finally{s.db.close()}
});
it('desfazer descanso libera o operador; a rotina automática recupera fadiga no avanço',async()=>{
 const s=await fixture(false);try{
  s.db.prepare('UPDATE online_operators SET fatigue=24 WHERE game_id=?').run(s.g.id);
  const url='/operators/'+s.operatorId+'/activities';
  const started=await s.action(url,'rest',{type:'rest'});
  const undone=await s.action(url+'/cancel','undo');
  expect(undone.data).toMatchObject({activityUndone:true,refundedCents:0,cashCents:started.data.cashCents,currentTurn:1});
  await s.pass('after-undo');
  expect((await s.people()).operators[0]).toMatchObject({fatigue:12,reservation:null});
 }finally{s.db.close()}
});
it('descanso antigo estende a previsão até zerar sem perder progresso',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_operators SET fatigue=40 WHERE game_id=?').run(s.g.id);
  await s.action('/operators/'+s.operatorId+'/activities','rest',{type:'rest'});await s.pass('first');
  s.db.prepare('UPDATE online_reservations SET end_turn=3 WHERE game_id=?').run(s.g.id);
  await s.pass('old-end');expect((await s.people()).operators[0]).toMatchObject({fatigue:16,availability:'rest',reservation:{end_turn:5}});
 }finally{s.db.close()}
});
it('contratar, selecionar formação, aceitar e enviar missão no mesmo planejamento',async()=>{
 const s=await fixture();try{
  await s.action('/equipment/purchases','kit',{catalogId:'combat-1',quantity:1});await s.pass('delivery',4);
  const before=await s.people(),candidate=before.candidates[0],ids=[s.operatorId,'operator-'+candidate.id];
  await s.action('/recruitment/hire','second-hire',{candidateId:candidate.id,weeks:4});
  const p=await s.people();expect(p.operators).toHaveLength(1);expect(p.plannedPersonnel.operators.map((o:any)=>o.id)).toEqual(expect.arrayContaining(ids));
  const contract=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='security');
  s.db.prepare('UPDATE online_contracts SET risk=1,difficulty=1 WHERE id=?').run(contract.id);
  await s.action('/contracts/'+contract.id+'/accept','accept');
  const body={memberIds:ids,leaderId:ids[0],deputyId:ids[1],equipmentIds:['kit-kit-0']};
  s.db.prepare('UPDATE online_operators SET fatigue=10 WHERE id=?').run(ids[0]);
  const reviewed=await s.call(s.path+'/contracts/'+contract.id+'/plan',body);expect(reviewed.status).toBe(200);
  expect((await s.action('/contracts/'+contract.id+'/start','start',body)).data.queued).toBe(true);
  expect((await s.pass('launch')).data.status).toBe('completed');
  const launched=await s.people();
  expect(launched.operators).toHaveLength(2);
  expect(launched.familiarity).toEqual([]);
  expect(launched.operators.find((o:any)=>o.id===ids[0])).toMatchObject({availability:'mission',baseActivity:null,fatigue:expect.any(Number)});
  expect(launched.operators.find((o:any)=>o.id===ids[0]).fatigue).toBeGreaterThanOrEqual(10);
  expect(s.db.prepare('SELECT count(*) n FROM online_missions').get()).toMatchObject({n:1});
  const saved=s.db.prepare("SELECT command_json FROM online_pending_orders WHERE id='start'").get() as any;
  expect((await s.call(s.path+'/contracts/'+contract.id+'/start',JSON.parse(saved.command_json))).data).toMatchObject({queued:true,orderId:'start'});
 }finally{s.db.close()}
});
it('remover contratação dependente mantém ordens visíveis e bloqueia confirmação atômica',async()=>{
 const s=await fixture();try{
  await s.action('/equipment/purchases','kit',{catalogId:'combat-1',quantity:1});await s.pass('delivery',4);
  const candidate=(await s.people()).candidates[0],ids=[s.operatorId,'operator-'+candidate.id];
  await s.action('/recruitment/hire','second',{candidateId:candidate.id,weeks:4});
  const contract=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='security');
  await s.action('/contracts/'+contract.id+'/accept','accept');
  await s.action('/contracts/'+contract.id+'/start','dependent',{memberIds:ids,leaderId:ids[0],equipmentIds:['kit-kit-0']});
  await s.action('/orders/second/cancel','remove');
  const p=await s.people();expect(p.planningError).toBeTruthy();expect(p.pendingOrders).toHaveLength(1);expect(p.operators).toHaveLength(1);
  expect((await s.pass('invalid')).data.code).toBe('PENDING_ORDER_INVALID');
  expect((await s.call(s.path)).data.currentTurn).toBe(5);
  await s.action('/orders/dependent/cancel','remove-team');expect((await s.pass('valid')).data.status).toBe('completed');
 }finally{s.db.close()}
});

it('rotina recupera fadiga sem reservar operador sem treino automático',async()=>{
 const s=await fixture();try{
  const people=await s.people();
  const candidates=people.candidates.slice(0,2);
  for(const candidate of candidates)await s.action('/recruitment/hire','hire-'+candidate.id,{candidateId:candidate.id,weeks:4});
  await s.pass('hires');
  const ids=[s.operatorId,...candidates.map((c:any)=>'operator-'+c.id)];
  s.db.prepare('UPDATE online_operators SET fatigue=5 WHERE id=?').run(ids[0]);
  const before=await s.people();
  expect(before.operators.find((o:any)=>o.id===ids[0])).toMatchObject({availability:'available',baseActivity:'rest',reservation:null});
  await s.pass('routine-turn');
  const after=await s.people();
  expect(after.operators.find((o:any)=>o.id===ids[0])).toMatchObject({availability:'available',baseActivity:null,fatigue:0});
  expect(after.familiarity).toEqual([]);
  expect(after.operators.map((o:any)=>o.xp)).toEqual(before.operators.map((o:any)=>o.xp));
 }finally{s.db.close()}
});

it('tratamento manual libera vaga e persiste fadiga fracionária; descanso automático continua só no dia seguinte',async()=>{
 const s=await fixture();try{
  s.db.prepare("UPDATE online_hq_modules SET level=2 WHERE type='administration' AND game_id=?").run(s.g.id);
  s.db.prepare('UPDATE online_operators SET health=95,fatigue=50 WHERE id=?').run(s.operatorId);
  const started=await s.action('/operators/'+s.operatorId+'/activities','care',{type:'recovery'});
  expect(started.status).toBe(200);
  expect((await s.call(s.path+'/logistics')).data.facilityOccupancy.infirmary).toBe(1);
  await s.pass('discharge');
  expect((await s.people()).operators[0]).toMatchObject({health:100,fatigue:33.2,reservation:null,baseActivity:'rest',restTurns:2});
  expect((await s.call(s.path+'/logistics')).data.facilityOccupancy.infirmary).toBe(0);
  expect(s.db.prepare('SELECT fatigue FROM online_operators WHERE id=?').get(s.operatorId)).toMatchObject({fatigue:33.2});
  await s.pass('rest-next-day');
  expect((await s.people()).operators[0]).toMatchObject({health:100,fatigue:16.4,reservation:null,restTurns:1});
  await s.pass('rest-finish');
  expect((await s.people()).operators[0]).toMatchObject({health:100,fatigue:0,reservation:null,restTurns:0});
  const ledger=(await s.call(s.path+'/finances/ledger')).data;
  expect(ledger.filter((entry:any)=>entry.entryType==='operator_treatment')).toHaveLength(1);
 }finally{s.db.close()}
});
