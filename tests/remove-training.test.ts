import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {setupImmediate as setup} from './online-helpers.ts';

it('remove treinos antigos sem afetar descanso, tratamento e histórico',async()=>{
 const s=setup();
 try{
  const g=(await s.call('/games',{requestId:'create',name:'Teste PMC',seed:'teste'})).data,path='/games/'+g.id;
  await s.call(path+'/logistics');
  const view=async()=>(await s.call(path+'/personnel')).data;
  for(let i=0;i<3;i++){
   const p=await view();
   expect((await s.call(path+'/recruitment/hire',{requestId:'hire-'+i,expectedVersion:p.stateVersion,candidateId:p.candidates[0].id,weeks:4})).status).toBe(201);
  }
  const p=await view(),ids=p.operators.map((op:any)=>op.id);
  const insertReservation=s.db.prepare('INSERT INTO online_reservations VALUES(?,?,?,?,?,?)');
  for(const [i,kind] of ['training','rest','recovery'].entries())insertReservation.run(g.id,ids[i],kind,'old-'+i,0,4);
  const insertActivity=s.db.prepare('INSERT INTO online_facility_activities VALUES(?,?,?,?,?,?,?,?)');
  for(const [i,kind] of ['training','rest','recovery'].entries())insertActivity.run(g.id,ids[i],'old-'+i,kind,'combat',0,0,'active');
  s.db.prepare("INSERT INTO online_hq_modules VALUES(?, 'training',2,3,10)").run(g.id);
  s.db.prepare("INSERT INTO online_training_progress VALUES(?,?,?,?)").run(g.id,ids[0],'combat',52);
  const pending=s.db.prepare('INSERT INTO online_pending_orders VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');
  for(const [id,kind,target,command] of [['team','squad_training','squad',{}],['training','activity',ids[0],{type:'training'}],['upgrade','upgrade','training',{}],['rest','activity',ids[1],{type:'rest'}]] as const)
   pending.run(g.id,id,'personnel',kind,target,JSON.stringify(command),'{}',id,0,0,'pending',null,'{}');
  const before=s.db.prepare('SELECT profile_json FROM online_operators WHERE id=?').get(ids[0]);
  s.db.exec(readFileSync('drizzle/0017_remove_training.sql','utf8').replaceAll('--> statement-breakpoint',''));
  expect(s.db.prepare('SELECT kind FROM online_reservations ORDER BY kind').all()).toEqual([{kind:'recovery'},{kind:'rest'}]);
  expect(s.db.prepare('SELECT kind,status FROM online_facility_activities ORDER BY kind').all()).toEqual([{kind:'recovery',status:'active'},{kind:'rest',status:'active'},{kind:'training',status:'cancelled'}]);
  expect(s.db.prepare("SELECT type FROM online_hq_modules WHERE type='training'").get()).toBeUndefined();
  expect(s.db.prepare('SELECT id,status FROM online_pending_orders ORDER BY id').all()).toEqual([
   {id:'rest',status:'pending'},{id:'team',status:'cancelled'},{id:'training',status:'cancelled'},{id:'upgrade',status:'cancelled'}]);
  expect(s.db.prepare('SELECT profile_json FROM online_operators WHERE id=?').get(ids[0])).toEqual(before);
  expect((await s.call(path+'/logistics')).data.modules.some((m:any)=>m.type==='training')).toBe(false);
  const current=(await s.call(path)).data;
  expect((await s.call(path+'/operators/'+ids[0]+'/activities',{requestId:'train',expectedVersion:current.stateVersion,type:'training'})).data.code).toBe('TRAINING_REMOVED');
 }finally{s.db.close()}
});

it('não aumenta entrosamento com o tempo fora de missões',async()=>{
 const s=setup();try{
  const g=(await s.call('/games',{requestId:'create',name:'Teste PMC',seed:'teste'})).data,path='/games/'+g.id;
  await s.call(path+'/logistics');
  for(let i=0;i<2;i++){const p=(await s.call(path+'/personnel')).data;await s.call(path+'/recruitment/hire',{requestId:'hire-'+i,expectedVersion:p.stateVersion,candidateId:p.candidates[0].id,weeks:4});}
  const p=(await s.call(path+'/personnel')).data,ids=p.operators.map((op:any)=>op.id);
  const squad=await s.call(path+'/squads',{requestId:'team',expectedVersion:p.stateVersion,name:'Alfa',memberIds:ids,leaderId:ids[0],deputyId:ids[1]});
  expect(squad.status).toBe(201);
  const current=(await s.call(path)).data;
  expect((await s.call(path+'/advance',{requestId:'advance',expectedVersion:current.stateVersion,turns:3,stopOnImportant:false})).data.status).toBe('completed');
  const after=(await s.call(path+'/personnel')).data;
  expect(after.squads[0].familiarity).toBe(0);
  expect(after.operators.every((op:any)=>op.baseActivity===null)).toBe(true);
 }finally{s.db.close()}
});

it('reembolsa uma vez treinos e melhoria pagos em andamento, sem alterar o restante',async()=>{
 const s=setup();try{
  const g=(await s.call('/games',{requestId:'refund-game',name:'Reembolso PMC',seed:'teste'})).data,path='/games/'+g.id;
  await s.call(path+'/logistics');
  for(let i=0;i<2;i++){const p=(await s.call(path+'/personnel')).data;await s.call(path+'/recruitment/hire',{requestId:'hire-'+i,expectedVersion:p.stateVersion,candidateId:p.candidates[0].id,weeks:4});}
  const people=(await s.call(path+'/personnel')).data,ids=people.operators.map((op:any)=>op.id);
  for(const id of ids){
   s.db.prepare('INSERT INTO online_reservations VALUES(?,?,?,?,?,?)').run(g.id,id,'training','team-session',0,4);
   s.db.prepare('INSERT INTO online_facility_activities VALUES(?,?,?,?,?,?,?,?)').run(g.id,id,'team-session','training','combat',0,0,'active');
  }
  s.db.prepare("INSERT INTO online_hq_modules VALUES(?, 'training',2,3,10)").run(g.id);
  s.db.prepare('INSERT INTO online_actions VALUES(?,?,?,?)').run(g.id,'upgrade',JSON.stringify({kind:'upgrade',target:'training',command:{}}),'{}');
  const ledger=s.db.prepare('INSERT INTO online_ledger VALUES(?,?,?,?,?)');
  ledger.run(g.id,'facility:team-session','operator_training',0,-4000);
  ledger.run(g.id,'logistics:upgrade','headquarters_upgrade',0,-500000);
  s.db.prepare('UPDATE online_games SET cash_cents=cash_cents-504000 WHERE id=?').run(g.id);
  const prior=s.db.prepare('SELECT cash_cents,state_version FROM online_games WHERE id=?').get(g.id) as any;
  const migrate=()=>s.db.exec(readFileSync('drizzle/0017_remove_training.sql','utf8').replaceAll('--> statement-breakpoint',''));
  migrate();migrate();
  const after=s.db.prepare('SELECT cash_cents,state_version FROM online_games WHERE id=?').get(g.id) as any;
  expect(after.cash_cents).toBe(prior.cash_cents+504000);
  expect(after.state_version).toBe(prior.state_version+1);
  expect(s.db.prepare("SELECT source_id,amount_cents FROM online_ledger WHERE entry_type='training_removal_refund' ORDER BY source_id").all()).toEqual([
   {source_id:'facility:team-session',amount_cents:4000},{source_id:'logistics:upgrade',amount_cents:500000}]);
  expect((await s.call(path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='training_removal_refund')).toHaveLength(2);
 }finally{s.db.close()}
});
