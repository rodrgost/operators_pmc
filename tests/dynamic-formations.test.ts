import {expect,it} from 'vitest';
import {setup,setupImmediate} from './online-helpers.ts';
import {emptyPersonnel,formationFamiliarity,gainFamiliarity,baseRoutine} from '../packages/engine/personnel.ts';

it('entrosamento contabiliza todas as duplas, inclusive as desconhecidas, sem duplicar operadores',()=>{
 const p=emptyPersonnel();
 gainFamiliarity(p,['b','a','a'],90);
 expect(formationFamiliarity(p,['a','b','c'])).toBe(30);
 expect(formationFamiliarity(p,['c','b','a'])).toBe(30);
 expect(formationFamiliarity(p,['a'])).toBe(0);
 gainFamiliarity(p,['c','a','b'],20);
 expect(p.familiarity).toHaveLength(3);
 expect(p.familiarity.find(f=>f.operator_low==='a'&&f.operator_high==='b').score).toBe(100);
 expect(formationFamiliarity(p,['a','b','c'])).toBeCloseTo(140/3);
});

it('rotina automática atende operadores livres sem equipe e exclui reservados, feridos e desligados',()=>{
 const p=emptyPersonnel();
 p.operators=['free','busy','wounded','dismissed','fresh'].map(id=>({id,health:id==='wounded'?1:100,fatigue:id==='fresh'?0:50}));
 p.contracts=p.operators.filter(op=>op.id!=='dismissed').map(op=>({operator_id:op.id,status:'active',start_turn:0}));
 p.reservations=[{operator_id:'busy',kind:'mission'}];
 expect(baseRoutine(p,1).resting).toEqual(['free']);
});

for(const queued of [false,true])it('formação sem equipe permanente: planejamento, reserva e histórico (fila='+queued+')',async()=>{
 const s=queued?setup():setupImmediate();
 try{
  const game=(await s.call('/games',{requestId:'create',name:'Dynamic PMC',seed:'dynamic'})).data;
  const path='/games/'+game.id;
  const action=async(url:string,requestId:string,body:any={})=>s.call(path+url,{requestId,expectedVersion:(await s.call(path)).data.stateVersion,...body});
  const personnel=(await s.call(path+'/personnel')).data;
  const ids=personnel.candidates.slice(0,3).map((c:any)=>'operator-'+c.id);
  for(let i=0;i<3;i++)expect((await action('/recruitment/hire','hire-'+i,{candidateId:personnel.candidates[i].id})).status).toBeLessThan(300);
  if(queued)expect((await action('/advance','hire-turn',{turns:1,stopOnImportant:false})).data.status).toBe('completed');
  const people=(await s.call(path+'/personnel')).data;
  expect(people.operators).toHaveLength(3);expect(people).not.toHaveProperty('squads');
  for(const op of people.operators)expect(op).toMatchObject({currentMission:null,pendingMission:null});
  expect((await s.call(path+'/operators/'+ids[0]+'/participations')).data).toEqual([]);
  expect((await s.call(path+'/operators/'+ids[0]+'/familiarity')).data).toEqual([]);
  await s.call(path+'/logistics');
  s.db.prepare("INSERT INTO online_equipment (game_id,id,catalog_id,condition,supplies,status) VALUES (?,?,'combat-1',100,100,'available')").run(game.id,'kit');
  const contract=(await s.call(path+'/contracts')).data.find((c:any)=>c.type==='security'&&c.minimumOperators===2);
  expect(contract).toBeDefined();
  s.db.prepare('UPDATE online_contracts SET risk=1,difficulty=1 WHERE id=?').run(contract.id);
  const route='/contracts/'+contract.id;
  expect((await action(route+'/accept','accept')).status).toBe(200);
  const acceptedCenter=(await s.call(path+'/command-center')).data;
  expect(acceptedCenter.firstMission).toEqual({acceptedContractId:contract.id,queuedContractId:null});
  expect(acceptedCenter.agenda.find((entry:any)=>entry.targetId===contract.id)).toMatchObject({requiresAction:true});
  expect(acceptedCenter.steps.find((step:any)=>step.id==='mission').done).toBe(false);
  const pair=[ids[0],ids[1]].sort();
  s.db.prepare('INSERT INTO online_familiarity (game_id,operator_low,operator_high,score) VALUES (?,?,?,?)').run(game.id,...pair,90);
  const plan={memberIds:ids,leaderId:ids[2],deputyId:ids[0],equipmentIds:['kit'],directives:{posture:'cautious',priority:'objective',riskTolerance:'low',withdrawalPolicy:'conservative'}};
  const review=await s.call(path+route+'/plan',plan);
  expect(review.status,JSON.stringify(review.data)).toBe(200);
  expect(review.data).not.toHaveProperty('squadId');
  for(const outdated of [{...plan,squadId:'legacy'},{...plan,reinforcementIds:[]},{...plan,leaderId:undefined}]){
   expect((await s.call(path+route+'/plan',outdated)).data.code).toBe('INVALID_REQUEST');
   expect((await action(route+'/start','invalid',outdated)).data.code).toBe('INVALID_REQUEST');
  }
  expect(review.data).toMatchObject({operatorIds:ids,leaderId:ids[2],deputyId:ids[0],familiarity:30,directives:plan.directives});
  expect((await s.call(path+route+'/plan',{...plan,memberIds:[ids[0],ids[0]]})).data.code).toBe('DUPLICATE_OPERATOR');
  expect((await s.call(path+route+'/plan',{...plan,leaderId:'absent'})).data.code).toBe('INVALID_LEADER');
  expect((await s.call(path+route+'/plan',{...plan,deputyId:ids[2]})).data.code).toBe('INVALID_DEPUTY');
  expect((await s.call(path+route+'/plan',{...plan,memberIds:[ids[0],ids[1],'absent']})).data.code).toBe('OPERATOR_UNAVAILABLE');
  const started=await action(route+'/start','start',plan);
  expect(started.status,JSON.stringify(started.data)).toBeLessThan(300);
  if(queued){
   const queuedCenter=(await s.call(path+'/command-center')).data;
   expect(queuedCenter.firstMission.queuedContractId).toBe(contract.id);
   expect(queuedCenter.planningError).toBeNull();
   expect(queuedCenter.agenda.find((entry:any)=>entry.targetId===contract.id)).toMatchObject({requiresAction:false,title:expect.stringContaining('Mobilização agendada')});
   const oldFatigue=s.db.prepare('SELECT fatigue FROM online_operators WHERE game_id=? AND id=?').get(game.id,ids[0]) as {fatigue:number};
   s.db.prepare('UPDATE online_operators SET fatigue=100 WHERE game_id=? AND id=?').run(game.id,ids[0]);
   const blockedCenter=(await s.call(path+'/command-center')).data;
   expect(blockedCenter.planningError).toBeTruthy();
   expect(blockedCenter.agenda.find((entry:any)=>entry.targetId===contract.id)).toMatchObject({requiresAction:true});
   s.db.prepare('UPDATE online_operators SET fatigue=? WHERE game_id=? AND id=?').run(oldFatigue.fatigue,game.id,ids[0]);
   const planned=(await s.call(path+'/personnel')).data.operators;
   expect(planned.find((op:any)=>op.id===ids[2])).toMatchObject({currentMission:null,pendingMission:{contractId:contract.id,title:contract.title,role:'leader'}});
   expect(planned.find((op:any)=>op.id===ids[0]).pendingMission.role).toBe('deputy');
   expect((await s.call(path+'/operators/'+ids[0]+'/participations')).data).toEqual([]);
   expect((await action('/operators/'+ids[0]+'/dismiss','pending-dismiss')).data.code).toBe('PENDING_ORDER_CONFLICT');
   expect((await action('/operators/'+ids[1]+'/activities','pending-rest',{type:'rest'})).data.code).toBe('PENDING_ORDER_CONFLICT');
   expect((await action('/advance','start-turn',{turns:1,stopOnImportant:false})).data.status).toBe('completed');
  }
  const activeCenter=(await s.call(path+'/command-center')).data;
  expect(activeCenter.firstMission.queuedContractId).toBeNull();
  expect(activeCenter.steps.find((step:any)=>step.id==='mission').done).toBe(true);
  expect(activeCenter.agenda.find((entry:any)=>entry.targetId===contract.id)).toBeUndefined();
  const mission=(await s.call(path+'/missions/mission-start')).data;
  expect(mission).toMatchObject({leaderId:ids[2],deputyId:ids[0],directives:plan.directives});
  expect(mission).not.toHaveProperty('squadId');
  expect(mission.crew).toHaveLength(3);
  expect(mission.crew.every((a:any)=>a.assignmentType==='member')).toBe(true);
  expect(s.db.prepare('SELECT count(*) AS n FROM online_reservations WHERE kind=\'mission\'').get()).toMatchObject({n:3});
  const mobilized=(await s.call(path+'/personnel')).data.operators;
  expect(mobilized.every((o:any)=>o.availability==='mission'&&o.currentMission?.missionId==='mission-start'&&o.pendingMission===null)).toBe(true);
  expect(mobilized.find((op:any)=>op.id===ids[2]).currentMission).toMatchObject({title:contract.title,currentRole:'leader',initialRole:'leader'});
  const operatorPath=path+'/operators/'+ids[0];
  const activeHistory=await s.call(operatorPath+'/participations');
  expect(activeHistory.data).toMatchObject([{missionId:mission.id,title:contract.title,initialRole:'deputy',currentRole:'deputy',endedTurn:null,companions:expect.arrayContaining([{operatorId:ids[2],name:expect.any(String),role:'leader'},{operatorId:ids[1],name:expect.any(String),role:'member'}])}]);
  expect((await s.call(operatorPath+'/familiarity')).data).toMatchObject([{operatorId:ids[1],score:90,jointMissions:0,lastMissionTurn:null}]);
  expect((await s.call(operatorPath+'/participations',undefined,'intruder')).status).toBe(404);
  expect((await s.call(operatorPath+'/familiarity',undefined,'intruder')).status).toBe(404);
  expect((await s.call(path+'/personnel')).data).not.toHaveProperty('squads');
  if(!queued)expect((await action('/advance','stage',{turns:1,stopOnImportant:false})).data.status).toBe('completed');
  const stage=(await s.call(path+'/missions/mission-start/reports')).data.find((r:any)=>r.assessment);
  expect(stage.assessment.familiarityImpact).toBeGreaterThan(0);
  // Make room for a second mission, so the same operators are rejected for their reservation rather than capacity.
  s.db.prepare("UPDATE online_hq_modules SET level=2 WHERE game_id=? AND type='operations'").run(game.id);
  const second=(await s.call(path+'/contracts')).data.find((c:any)=>c.id!==contract.id&&c.status==='available'&&c.minimumOperators<=3);
  expect(second).toBeDefined();
  expect((await action('/contracts/'+second.id+'/accept','accept-second')).status).toBe(200);
  expect((await s.call(path+'/contracts/'+second.id+'/plan',plan)).data.code).toBe('OPERATOR_UNAVAILABLE');
  expect((await action('/missions/mission-start/withdraw','withdraw')).status).toBe(200);
  expect((await action('/advance','return',{turns:2,stopOnImportant:false})).data.status).toBe('completed');
  const returned=(await s.call(path+'/personnel')).data;
  expect(returned.operators.every((o:any)=>o.availability!=='mission'&&o.currentMission===null&&o.pendingMission===null)).toBe(true);
  expect((await s.call(operatorPath+'/participations')).data).toMatchObject([{missionId:mission.id,status:'withdrawn',endedTurn:expect.any(Number)}]);
  const relationships=(await s.call(operatorPath+'/familiarity')).data;
  expect(relationships).toMatchObject([{operatorId:ids[1],score:93,jointMissions:1,lastMissionTurn:expect.any(Number)},{operatorId:ids[2],score:3,jointMissions:1,lastMissionTurn:expect.any(Number)}]);
  expect((await s.call(operatorPath+'/familiarity?limit=1&offset=1')).data).toEqual([relationships[1]]);
  expect((await s.call(operatorPath+'/participations?limit=1&offset=1')).data).toEqual([]);
  expect((await s.call(operatorPath+'/history')).data.some((event:any)=>event.type==='mission_withdrawn')).toBe(true);
  expect((await s.call(path+'/operators/unknown/participations')).status).toBe(404);
  // Leadership can change while the original formation snapshot stays immutable.
  s.db.prepare('UPDATE online_missions SET leader_id=? WHERE game_id=? AND id=?').run(ids[0],game.id,mission.id);
  expect((await s.call(operatorPath+'/participations')).data[0]).toMatchObject({initialRole:'deputy',currentRole:'leader'});
  s.db.prepare('UPDATE online_missions SET leader_id=? WHERE game_id=? AND id=?').run(ids[2],game.id,mission.id);
  expect(returned.familiarity.map((p:any)=>p.score).sort((a:number,b:number)=>a-b)).toEqual([3,3,93]);
  expect((await s.call(path+'/missions/mission-start')).data.crew).toEqual(mission.crew);
  expect(s.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
 }finally{s.db.close();}
});

for(const queued of [false,true])it('API não aceita gestão de equipes permanentes (fila='+queued+')',async()=>{
 const s=queued?setup():setupImmediate();
 try{
  const game=(await s.call('/games',{requestId:'create',name:'API PMC',seed:'api'})).data;
  const path='/games/'+game.id,body={requestId:'removed',expectedVersion:game.stateVersion};
  const before=(await s.call(path)).data;
  for(const [suffix,method] of [['','GET'],['','POST'],['/legacy','PATCH'],['/legacy','DELETE'],['/legacy/history','GET'],['/legacy/members','POST'],['/legacy/training','POST']]){
   const response=await s.call(path+'/squads'+suffix,method==='GET'?undefined:{...body,name:'Legacy'},'owner',method);
   expect(response.status).toBe(404);
  }
  expect((await s.call(path)).data).toEqual(before);
  expect((await s.call(path+'/orders')).data.orders).toEqual([]);
 }finally{s.db.close()}
});

it('schema final não contém tabelas de equipe nem chave de equipe na missão',()=>{
 const s=setup();
 try{
  expect(s.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('online_squads','online_squad_members')").all()).toEqual([]);
  expect(s.db.prepare('PRAGMA table_info(online_missions)').all().map((col:any)=>col.name)).not.toContain('squad_id');
  expect(s.db.prepare('PRAGMA foreign_key_list(online_missions)').all().map((fk:any)=>fk.table)).not.toContain('online_squads');
  expect(s.db.prepare('PRAGMA foreign_keys').get()).toMatchObject({foreign_keys:1});
  expect(s.db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
 }finally{s.db.close()}
});
