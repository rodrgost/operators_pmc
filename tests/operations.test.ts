import {decisionBrief} from '../apps/web/utils/decisionBrief.ts';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {it,expect,vi} from 'vitest';
import {setupImmediate as setup,setup as setupQueued} from './online-helpers.ts';
import {config as opsConfig,emptyOperations,operationsTurn,type Operations} from "../packages/engine/operations.ts";
import {emptyPersonnel,shockTurnsRemaining,type Personnel} from "../packages/engine/personnel.ts";
import {contractReturnScope} from '../packages/engine/return-transport.ts';
async function fixture(hook?:(sql:string,args:any[])=>void,type='security',db?:DatabaseSync,legacyExtraction=type==='extraction'){
 const s=setup(hook,db),g=(await s.call('/games',{requestId:'create',name:'Mission PMC',seed:'missions'})).data,path='/games/'+g.id;
 async function data(){return (await s.call(path+'/personnel')).data}
 for(let i=0;i<3;i++){const p=await data();expect((await s.call(path+'/recruitment/hire',{requestId:'hire-'+i,expectedVersion:p.stateVersion,candidateId:p.candidates[0].id,weeks:4})).status).toBe(201)}
 const p=await data(),ids=p.operators.map((o:any)=>o.id);
 const view=(await s.call(path+'/operations')).data;
 const contract=view.contracts.find((c:any)=>c.type===type);
 if(legacyExtraction)s.db.prepare("UPDATE online_contracts SET intel_json=json_remove(intel_json,'$.returnObjective') WHERE id=?").run(contract.id);
 s.db.prepare('UPDATE online_contracts SET difficulty=1,risk=1 WHERE game_id=? AND id=?').run(g.id,contract.id);
 async function action(url:string,requestId:string,extra:any={}){const state=(await s.call(path)).data;return s.call(path+url,{requestId,expectedVersion:state.stateVersion,...extra});}
 async function advance(turns:number,requestId='advance'){return action('/advance',requestId,{turns,stopOnImportant:false})}
 expect((await s.call(path+'/logistics')).status).toBe(200);
 const vehicleId='test-car',kitId='test-kit';
 s.db.prepare("INSERT INTO online_vehicles (game_id,id,catalog_id,condition,status) VALUES (?,?,'car-1',100,'available')").run(g.id,vehicleId);
 s.db.prepare("INSERT INTO online_equipment (game_id,id,catalog_id,condition,supplies,status) VALUES (?,?,'combat-1',100,100,'available')").run(g.id,kitId);
 const plan={memberIds:ids,leaderId:ids[0],deputyId:ids[1],vehicleId,equipmentIds:[kitId]};
 async function start(){expect((await action('/contracts/'+contract.id+'/accept','accept')).status).toBe(200);return action('/contracts/'+contract.id+'/start','start',plan)}
 return {...s,g,path,ids,contract,plan,action,advance,start};
}
it('operações: seis tipos, estimativas estáveis e projeções sem segredos',async()=>{
 const s=await fixture();try{
  const a=await s.call(s.path+'/contracts'),b=await s.call(s.path+'/contracts');expect(a.data).toEqual(b.data);expect(new Set(a.data.map((c:any)=>c.type)).size).toBe(6);
  expect(JSON.stringify(a.data)).not.toMatch(/"(difficulty|risk|seed|audit_json|rng)"/);
  expect((await s.call(s.path+'/operations',undefined,'intruder')).status).toBe(404);
 }finally{s.db.close()}
});
it('especialidade aparece no relatório de etapa separada do efeito do kit',async()=>{
 const s=await fixture();try{
  s.db.prepare("UPDATE online_operators SET profile_json=json_set(profile_json,'$.specialization','assault') WHERE id=?").run(s.ids[0]);
  const started=await s.start();expect(started.status).toBe(201);
  await s.advance(4,'specialty-report');
  const reports=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data;
  const stage=reports.find((r:any)=>r.assessment?.specialtyContributions?.some((item:any)=>item.specialization==='assault'));
  expect(stage.assessment.specialtyContributions).toEqual(expect.arrayContaining([expect.objectContaining({specialization:'assault',label:'Combatente'})]));
  expect(stage.assessment.kitImpact).toBeGreaterThan(0);
 }finally{s.db.close()}
});
it('recuperação com ameaça explosiva exige kit no contrato e no planejamento',async()=>{
 const s=await fixture(undefined,'recovery');try{
  const objective={kind:'cargo',name:'Unidade industrial',units:19,explosiveHazard:true,modes:['airplane']};
  s.db.prepare("UPDATE online_contracts SET intel_json=json_set(intel_json,'$.returnObjective',json(?)) WHERE id=?").run(JSON.stringify(objective),s.contract.id);
  s.db.prepare("INSERT INTO online_vehicles (game_id,id,catalog_id,condition,status) VALUES (?,'cargo-plane','airplane-3',100,'available')").run(s.g.id);
  s.db.prepare("INSERT INTO online_equipment (game_id,id,catalog_id,condition,supplies,status) VALUES (?,'explosive-kit','explosives-1',100,100,'available')").run(s.g.id);
  const contract=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.id===s.contract.id);
  expect(contract.requiredEquipment).toEqual(['explosives']);
  expect((await s.action('/contracts/'+contract.id+'/accept','accept-hazard')).status).toBe(200);
  const plan={...s.plan,vehicleId:'cargo-plane',equipmentIds:[]};
  expect((await s.call(s.path+'/contracts/'+contract.id+'/plan',plan)).data.code).toBe('EQUIPMENT_REQUIRED');
  expect((await s.call(s.path+'/contracts/'+contract.id+'/plan',{...plan,equipmentIds:['explosive-kit']})).status).toBe(200);
 }finally{s.db.close()}
});
it('operações: aceitar, planejar sem reservar e executar gera relatório e ledger único',async()=>{
 const s=await fixture();try{
  const initial=(await s.call(s.path)).data.cashCents;
  const {operators:before}=(await s.call(s.path+'/personnel')).data;
  for(const operator of before){
   const row=s.db.prepare('SELECT profile_json FROM online_operators WHERE game_id=? AND id=?').get(s.g.id,operator.id);
   const profile=JSON.parse(String(row?.profile_json));
   const level=before.indexOf(operator)+1;
   profile.level=level;
   profile.xp=[240,540,1200][level-1]-(level===1?60:1);
   s.db.prepare('UPDATE online_operators SET profile_json=? WHERE game_id=? AND id=?').run(JSON.stringify(profile),s.g.id,operator.id);
  }
  await s.action('/contracts/'+s.contract.id+'/accept','accept');
  const preview=await s.call(s.path+'/contracts/'+s.contract.id+'/plan',s.plan);expect(preview.status).toBe(200);expect(preview.data.operatorIds).toHaveLength(3);
  expect((s.db.prepare('SELECT count(*) AS n FROM online_reservations').get() as any).n).toBe(0);
  const command={requestId:'start',expectedVersion:(await s.call(s.path)).data.stateVersion,...s.plan};
  const started=await s.call(s.path+'/contracts/'+s.contract.id+'/start',command);expect(started.status).toBe(201);
  expect((await s.call(s.path+'/contracts/'+s.contract.id+'/start',command)).data).toEqual(started.data);
  const missionId=started.data.missionId;
  expect((await s.call(s.path+'/command-center')).data.navigationNews['operations.missions:'+missionId]).toBeUndefined();
  expect((await s.action('/advance','finish',{turns:5,stopOnImportant:true})).data).toMatchObject({status:'interrupted',reason:'important_event',currentTurn:4});
  const news=(await s.call(s.path+'/command-center')).data.navigationNews;
  expect(news['operations.missions:'+missionId]).toBeUndefined();
  expect(news['operations.history:'+missionId]).toBe(5);
  const mission=(await s.call(s.path+'/missions/'+started.data.missionId)).data;expect(mission.status).toBe('completed');expect(mission.crew.map((a:any)=>a.assignmentType)).toEqual(['member','member','member']);
  const reports=(await s.call(s.path+'/missions/'+mission.id+'/reports')).data;expect(reports.some((r:any)=>r.outcome==='completed')).toBe(true);expect(JSON.stringify(reports)).not.toMatch(/difficulty|complicationDraw|capacity|audit_json/);
  const ledger=(await s.call(s.path+'/finances/ledger')).data;expect(ledger.reduce((n:number,e:any)=>n+e.amountCents,0)).toBe((await s.call(s.path)).data.cashCents);
  const serviceCosts=ledger.filter((entry:any)=>entry.sourceId.startsWith('service:')||entry.sourceId.startsWith('auto-kit:')||entry.sourceId.startsWith('auto-vehicle:'))
   .reduce((sum:number,entry:any)=>sum+entry.amountCents,0);
  expect((await s.call(s.path)).data.cashCents).toBe(initial+s.contract.rewardCents-60000+serviceCosts);
  expect((await s.call(s.path)).data.reputation).toBe(12);
  const {operators:after}=(await s.call(s.path+'/personnel')).data;
  for(const operator of before){
   const promoted=after.find((o:any)=>o.id===operator.id);
   expect(promoted.level).toBe(before.indexOf(operator)+2);
   expect(promoted.xp).toBe(before.indexOf(operator)===0?0:59);
   expect(reports.find((r:any)=>r.outcome==='completed').promotions).toContainEqual({operatorId:operator.id,name:operator.name,level:promoted.level});
   expect(promoted.attributes).toEqual(Object.fromEntries(Object.entries<number>(operator.attributes).map(([attribute,value])=>[attribute,value+3])));
  }
  expect(reports.find((r:any)=>r.outcome==='completed').progression).toEqual(expect.arrayContaining(before.map((operator:any)=>expect.objectContaining({operatorId:operator.id,xpGained:60}))));
  expect(reports.find((r:any)=>r.outcome==='completed').familiarityGain).toBe(3);
  expect((s.db.prepare('SELECT count(*) AS n FROM online_reservations').get() as any).n).toBe(0);
  await s.advance(1,'after');
  const operation=(await s.call(s.path+'/operations')).data.missions.find((m:any)=>m.id===mission.id);
  expect(operation.recentReports.map((r:any)=>r.turn)).toEqual([4,4,3]);
  expect(operation.recentReports[0]).toMatchObject({totalPaidCents:s.contract.rewardCents,reputationDelta:2,reputationAfter:12});
  expect(operation.recentReports[1].assessment).toMatchObject({baseOutcome:'success',rolledOutcome:'success'});
  expect(Object.values(operation.recentReports[1].assessment.skillSpecialists)).toHaveLength(3);
  expect(JSON.stringify(operation.recentReports)).not.toMatch(/difficulty|complicationDraw|capacity|audit_json/);
  expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='mission_completion')).toHaveLength(1);
 }finally{s.db.close()}
});
it('promoção preserva XP excedente mesmo ao subir vários níveis e chegar ao nível máximo',async()=>{
 const s=await fixture();try{
  const id=s.ids[0];
  s.db.prepare("UPDATE online_operators SET profile_json=json_set(profile_json,'$.level',1,'$.xp',2020) WHERE game_id=? AND id=?").run(s.g.id,id);
  const before=(await s.call(s.path+'/personnel')).data.operators.find((o:any)=>o.id===id);
  const started=await s.start();expect(started.status).toBe(201);
  await s.advance(4,'finish-overflow');
  const after=(await s.call(s.path+'/personnel')).data.operators.find((o:any)=>o.id===id);
  expect(after).toMatchObject({level:4,xp:100});
  expect(after.attributes).toEqual(Object.fromEntries(Object.entries<number>(before.attributes).map(([key,value])=>[key,Math.min(100,value+9)])));
  const closing=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data.find((r:any)=>r.outcome==='completed');
  expect(closing.progression).toContainEqual(expect.objectContaining({operatorId:id,xpGained:60,level:4,xp:100}));
  expect(closing.promotions.filter((r:any)=>r.operatorId===id)).toHaveLength(1);
 }finally{s.db.close()}
});
it('operações: Elite mantém nível e XP depois de participar de outra missão',async()=>{
 const s=await fixture();try{
  const operatorId=s.ids[0];
  s.db.prepare("UPDATE online_operators SET profile_json=json_set(profile_json,'$.level',4,'$.xp',0) WHERE game_id=? AND id=?").run(s.g.id,operatorId);
  const started=await s.start();
  expect(started.status).toBe(201);
  await s.advance(1,'first-stage');
  const first=(await s.call(s.path+'/personnel')).data.operators;
  expect(first.find((o:any)=>o.id===operatorId)).toMatchObject({level:4,xp:0});
  expect(first.find((o:any)=>o.id===s.ids[1]).xp).toBe(10);
  await s.advance(3,'close-mission');
  const after=(await s.call(s.path+'/personnel')).data.operators;
  expect(after.find((o:any)=>o.id===operatorId)).toMatchObject({level:4,xp:0});
  expect(after.find((o:any)=>o.id===s.ids[1]).xp).toBe(60);
  const reports=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data;
  const closing=reports.find((report:any)=>report.outcome==='completed');
  expect(closing).toBeDefined();
  expect(closing).not.toHaveProperty('promotions');
 }finally{s.db.close()}
});
it('operações: decisão crítica interrompe mesmo sem preferência e fallback ocorre uma vez',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_contracts SET risk=100 WHERE id=?').run(s.contract.id);
  const m=(await s.start()).data.missionId;
  expect((await s.advance(10)).data).toMatchObject({status:'interrupted',currentTurn:3,reason:'critical_decision'});
  let pending=(await s.call(s.path+'/decisions')).data;expect(pending).toHaveLength(1);expect(pending[0].expiresTurn).toBe(5);
  expect((await s.call(s.path+'/command-center')).data.agenda).toContainEqual(expect.objectContaining({
   id:pending[0].id,targetId:pending[0].id,title:'Decidir · '+s.contract.title,dueTurn:5,requiresAction:true,
  }));
  await s.advance(2,'deadline');expect((await s.call(s.path+'/decisions')).data).toHaveLength(0);
  await s.advance(1,'return');expect((await s.call(s.path+'/missions/'+m)).data.status).toBe('withdrawn');
  await s.advance(2,'later');expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='advance_refund')).toHaveLength(1);
  expect((await s.call(s.path)).data.reputation).toBe(8);
 }finally{s.db.close()}
});
it('operações: resolução explícita é idempotente e permite concluir',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_contracts SET risk=100 WHERE id=?').run(s.contract.id);const mission=(await s.start()).data.missionId;await s.advance(4);
  const d=(await s.call(s.path+'/decisions')).data[0],g=(await s.call(s.path)).data;
  const cmd={requestId:'resolve',expectedVersion:g.stateVersion,choice:'safer'};
  const first=await s.call(s.path+'/decisions/'+d.id+'/resolve',cmd);expect(first.status).toBe(200);expect((await s.call(s.path+'/decisions/'+d.id+'/resolve',cmd)).data).toEqual(first.data);
  await s.advance(2,'finish');expect((await s.call(s.path+'/missions/'+mission)).data.status).toBe('completed');
 }finally{s.db.close()}
});
it('operações: snapshots permanecem imutáveis e reserva impede atividade e segunda operação',async()=>{
 const s=await fixture();try{
  const mission=(await s.start()).data.missionId;const snapshot=s.db.prepare('SELECT snapshot_json FROM online_mission_assignments WHERE mission_id=? ORDER BY operator_id').all(mission);
  expect((await s.action('/operators/'+s.ids[0]+'/activities','rest',{type:'rest'})).data.code).toBe('OPERATOR_BUSY');
  expect((await s.action('/operators/'+s.ids[0]+'/dismiss','dismiss')).data.code).toBe('OPERATOR_BUSY');
  expect(s.db.prepare('SELECT snapshot_json FROM online_mission_assignments WHERE mission_id=? ORDER BY operator_id').all(mission)).toEqual(snapshot);
  expect((await s.call(s.path+'/missions/'+mission)).data.crew).toHaveLength(3);
  const other=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.id!==s.contract.id);await s.action('/contracts/'+other.id+'/accept','accept-other');
  expect((await s.action('/contracts/'+other.id+'/start','start-other',s.plan)).status).toBe(422);
 }finally{s.db.close()}
});
it('operações: retirada devolve adiantamento, mantém custo e não permite novo pagamento',async()=>{
 const s=await fixture();try{
  const initial=(await s.call(s.path)).data.cashCents,mission=(await s.start()).data.missionId;
  await s.action('/missions/'+mission+'/withdraw','withdraw');await s.advance(1);
  expect((await s.call(s.path)).data.cashCents).toBe(initial-60000);
  expect((await s.action('/missions/'+mission+'/withdraw','again')).status).toBe(422);
  const c=(await s.call(s.path+'/contracts/'+s.contract.id)).data;expect(c.status).toBe('withdrawn');
 }finally{s.db.close()}
});
it('operações: rollback de término e retomada não duplicam recompensa',async()=>{
 let fail=false;const s=await fixture((sql,args)=>{if(fail&&sql.startsWith('INSERT INTO online_turn_summaries')&&args[1]===4)throw Error('final turn fault')});
 try{
  const mission=(await s.start()).data.missionId;fail=true;expect((await s.advance(4,'batch')).data).toMatchObject({status:'failed',processedTurns:3});
  expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='mission_completion')).toHaveLength(0);
  fail=false;const g=(await s.call(s.path)).data;expect((await s.call(s.path+'/advances/batch/resume',{expectedVersion:g.stateVersion})).data.status).toBe('completed');
  expect((await s.call(s.path+'/missions/'+mission)).data.status).toBe('completed');expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='mission_completion')).toHaveLength(1);
 }finally{s.db.close()}
});
it('operações: lote e turnos individuais têm os mesmos relatórios e hash',async()=>{
 const a=await fixture(),b=await fixture();try{
  const am=(await a.start()).data.missionId,bm=(await b.start()).data.missionId;
  await a.advance(4,'batch');for(let i=0;i<4;i++)await b.advance(1,'single-'+i);
  expect((await a.call(a.path+'/turns/4/summary')).data).toEqual((await b.call(b.path+'/turns/4/summary')).data);
  expect((await a.call(a.path+'/missions/'+am+'/reports')).data).toEqual((await b.call(b.path+'/missions/'+bm+'/reports')).data);
 }finally{a.db.close();b.db.close()}
});

it('operações: cancelar antes do início não movimenta caixa; requisitos inválidos não reservam',async()=>{
 const s=await fixture();try{
  const initial=(await s.call(s.path)).data.cashCents;
  await s.action('/contracts/'+s.contract.id+'/accept','accept');
  expect((await s.action('/contracts/'+s.contract.id+'/start','bad-leader',{...s.plan,leaderId:'outside'})).data.code).toBe('INVALID_LEADER');
  expect((await s.action('/contracts/'+s.contract.id+'/start','duplicate',{...s.plan,memberIds:[...s.plan.memberIds,s.ids[0]]})).data.code).toBe('DUPLICATE_OPERATOR');
  expect((s.db.prepare('SELECT count(*) AS n FROM online_reservations').get() as any).n).toBe(0);
  await s.action('/contracts/'+s.contract.id+'/cancel','cancel');expect((await s.call(s.path)).data.cashCents).toBe(initial);
  expect((await s.call(s.path+'/contracts/'+s.contract.id)).data.status).toBe('cancelled');
 }finally{s.db.close()}
});
it('operações: postura altera a ação autônoma e não revela utilidade ou sorteios',async()=>{
 const a=await fixture(),b=await fixture();try{
  for(const [s,posture] of [[a,'cautious'],[b,'aggressive']] as const){
   await s.action('/contracts/'+s.contract.id+'/accept','accept');
   await s.action('/contracts/'+s.contract.id+'/start','start',{...s.plan,directives:{posture,priority:'objective',riskTolerance:'high',withdrawalPolicy:'normal'}});
   await s.advance(1);
  }
  const ar=(await a.call(a.path+'/missions/mission-start/reports')).data,br=(await b.call(b.path+'/missions/mission-start/reports')).data;
  expect(ar[0].description).toContain('cautelosa');expect(br[0].description).toContain('acelerado');expect(JSON.stringify(ar)).not.toContain('utility');
 }finally{a.db.close();b.db.close()}
});

it('operações: fracasso devolve adiantamento e mantém custo, sem recompensa',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_contracts SET difficulty=100,risk=1 WHERE id=?').run(s.contract.id);
  const initial=(await s.call(s.path)).data.cashCents,m=(await s.start()).data.missionId;
  await s.advance(8);const decision=(await s.call(s.path+'/decisions')).data[0];
  if(decision)await s.action('/decisions/'+decision.id+'/resolve','continue-failure',{choice:'proceed'});
  await s.advance(5,'finish-failure');expect((await s.call(s.path+'/missions/'+m)).data.status).toBe('failed');
  const ledger=(await s.call(s.path+'/finances/ledger')).data;
  const serviceCosts=ledger.filter((entry:any)=>entry.sourceId.startsWith('service:')||entry.sourceId.startsWith('auto-kit:')||entry.sourceId.startsWith('auto-vehicle:'))
   .reduce((sum:number,entry:any)=>sum+entry.amountCents,0);
  expect((await s.call(s.path)).data.cashCents).toBe(initial-60000+serviceCosts);
  expect(ledger.filter((e:any)=>e.entryType==='mission_completion')).toHaveLength(0);
  const failed=(await s.call(s.path+'/missions/'+m+'/reports')).data.find((report:any)=>report.outcome==='failed');
  const people=(await s.call(s.path+'/personnel')).data;
  expect(failed.familiarityGain).toBe(3);
  expect(people.familiarity).toHaveLength(3);
  expect(people.familiarity.every((pair:any)=>pair.score===3)).toBe(true);
  for(const op of people.operators)expect(failed.progression.find((item:any)=>item.operatorId===op.id).xpGained).toBe(op.xp);
 }finally{s.db.close()}
});
it('operações: inícios concorrentes com mesmo ID criam somente uma missão e um adiantamento',async()=>{
 const s=await fixture();try{
  await s.action('/contracts/'+s.contract.id+'/accept','accept');const version=(await s.call(s.path)).data.stateVersion;
  const command={...s.plan,requestId:'race',expectedVersion:version};
  const [a,b]=await Promise.all([s.call(s.path+'/contracts/'+s.contract.id+'/start',command),s.call(s.path+'/contracts/'+s.contract.id+'/start',command)]);
  expect(a.data).toEqual(b.data);expect(a.status).toBe(201);
  expect((s.db.prepare('SELECT count(*) AS n FROM online_missions').get() as any).n).toBe(1);
  expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='mission_advance')).toHaveLength(1);
 }finally{s.db.close()}
});
it('operações: incapacidade dos líderes força retorno e libera os demais operadores',async()=>{
 const s=await fixture();try{
  const m=(await s.start()).data.missionId;
  s.db.prepare('UPDATE online_operators SET health=20 WHERE game_id=? AND id IN (?,?)').run(s.g.id,s.ids[0],s.ids[1]);
  await s.advance(2);expect((await s.call(s.path+'/missions/'+m)).data.status).toBe('withdrawn');
  expect((await s.call(s.path+'/personnel')).data.operators.find((op:any)=>op.id===s.ids[2]).reservation).toBeNull();
  expect(s.db.prepare("SELECT count(*) AS n FROM online_reservations WHERE kind='mission'").get()).toEqual({n:0});
  expect(s.db.prepare("SELECT count(*) AS n FROM online_reservations WHERE kind='recovery'").get()).toEqual({n:2});
 }finally{s.db.close()}
});
it('operações: ofertas renovam no fechamento e aceite expira sem iniciar missão',async()=>{
 const s=await fixture();try{
  const old=(await s.call(s.path+'/contracts')).data.map((c:any)=>c.id);await s.action('/contracts/'+s.contract.id+'/accept','accept');
  await s.advance(28);const current=(await s.call(s.path+'/contracts')).data;expect(current).toHaveLength(6);expect(current.every((c:any)=>!old.includes(c.id))).toBe(true);
  expect((await s.call(s.path+'/contracts/'+s.contract.id)).data.status).toBe('expired');
 }finally{s.db.close()}
});

it('operações: demanda vinculada a evento usa o mesmo motor e preserva origem',async()=>{
 const s=await fixture();try{
  s.db.prepare("UPDATE online_contracts SET source='world_event',origin_event_id='fixture-crisis' WHERE id=?").run(s.contract.id);
  const c=(await s.call(s.path+'/contracts/'+s.contract.id)).data;expect(c.originEventId).toBe('fixture-crisis');expect(c.source).toBe('world_event');
  const m=(await s.start()).data.missionId;await s.advance(4);expect((await s.call(s.path+'/missions/'+m)).data.status).toBe('completed');
 }finally{s.db.close()}
});

it.each([
 ['complete_partial',4,true],
 ['wait_transport',7,false],
 [null,5,true],
])('evacuação: escolha %s termina no turno %s',async(choice,endedTurn,partial)=>{
 const s=await fixture(undefined,'extraction');
 try{
  const {missionId}= (await s.start()).data;
  const nextOffer=(await s.call(s.path+'/contracts')).data.find((contract:any)=>contract.type==='security');
  s.db.prepare('UPDATE online_contracts SET expires_turn=6 WHERE id=?').run(nextOffer.id);
  expect((await s.advance(8)).data).toMatchObject({currentTurn:3,reason:'critical_decision'});
  const queued=setupQueued(undefined,s.db);
  const [decision]=(await queued.call(s.path+'/decisions')).data;
  expect(decision).toMatchObject({title:'Atraso no transporte',expiresTurn:5,fallbackAction:'complete_partial'});
  expect(decision.options.map((option:any)=>option.id)).toEqual(['wait_transport','complete_partial']);
  if(choice){
   const path=s.path+'/decisions/'+decision.id+'/resolve';
   if(choice==='wait_transport')await s.advance(1,'last-chance');
   const current=(await queued.call(s.path)).data;
   const command={requestId:'choice',expectedVersion:current.stateVersion,choice};
   expect((await queued.call(path,{...command,requestId:'invalid-choice',choice:'proceed'})).data.code).toBe('INVALID_DECISION_CHOICE');
   const response=await queued.call(path,command);
   expect(response.data).toMatchObject({action:'decision',currentTurn:current.currentTurn});
   expect((await queued.call(path,command)).data).toEqual(response.data);
   expect((await queued.call(s.path+'/decisions')).data).toHaveLength(0);
   expect((await queued.call(s.path+'/missions/'+missionId)).data.status).toBe('active');
  }
  const current=(await queued.call(s.path)).data;
  await queued.call(s.path+'/advance',{requestId:'finish',expectedVersion:current.stateVersion,turns:endedTurn-current.currentTurn,stopOnImportant:false});
  const mission=(await queued.call(s.path+'/missions/'+missionId)).data;
  expect(mission).toMatchObject({status:'completed',endedTurn,paidCents:partial?Math.round(s.contract.rewardCents/2):s.contract.rewardCents});
  expect((s.db.prepare("SELECT COUNT(*) AS n FROM online_reservations WHERE source_id=?").get(missionId) as any).n).toBe(0);
  const reports=(await queued.call(s.path+'/missions/'+missionId+'/reports')).data;
  expect(reports.some((report:any)=>report.title==='Missão encerrada com sucesso parcial')).toBe(partial);
  const finalReport=reports.find((report:any)=>report.outcome==='completed');
  expect(finalReport.evacuationChoice).toEqual({
   label:partial?'Encerrar com sucesso parcial':'Aguardar mais 1 dia',
   turn:choice==='wait_transport'?4:choice?3:5,
   automatic:choice===null,
  });
  expect(finalReport.advanceCents+finalReport.paymentCents).toBe(finalReport.totalPaidCents);
  expect(finalReport.crewAtReturn).toHaveLength(3);
  expect(finalReport.crewAtReturn.every((operator:any)=>operator.availability==='available')).toBe(true);
  const nextContract=(await queued.call(s.path+'/contracts/'+nextOffer.id)).data;
  expect(nextContract.status).toBe(partial?'available':'expired');
  const ledger=(await queued.call(s.path+'/finances/ledger')).data;
  expect(ledger.filter((entry:any)=>entry.entryType==='mission_completion')).toHaveLength(1);
 }finally{s.db.close()}
});


it('evacuação: partida reaberta preserva decisão e produz o mesmo resultado em lote ou turno a turno',async()=>{
 const directory=mkdtempSync(join(tmpdir(),'operators-evacuation-'));
 async function play(mode:'batch'|'single'){
  const file=join(directory,mode+'.sqlite');
  const fixtureDb=new DatabaseSync(file);
  let db=fixtureDb;
  try{
   const s=await fixture(undefined,'extraction',db);
   let api=setupQueued(undefined,db);
   async function command(path:string,requestId:string,body:Record<string,unknown>={}){
    const game=(await api.call(s.path)).data;
    return api.call(s.path+path,{requestId,expectedVersion:game.stateVersion,...body});
   }
   const contract='/contracts/'+s.contract.id;
   expect((await command(contract+'/accept','accept')).status).toBe(200);
   expect((await api.call(s.path+contract+'/plan',s.plan)).status).toBe(200);
   const start=await command(contract+'/start','start',s.plan);
   expect(start.data.queued).toBe(true);
   const advance=(turns:number,id:string)=>command('/advance',id,{turns,stopOnImportant:false});
   if(mode==='single'){
    await advance(1,'stage-1');
    await advance(1,'stage-2');
   }
   expect((await advance(mode==='batch'?8:1,'until-decision')).data).toMatchObject({status:'interrupted',reason:'critical_decision',currentTurn:3});
   const pending=(await api.call(s.path+'/decisions')).data;
   expect(pending).toHaveLength(1);
   db.close();
   db=new DatabaseSync(file);
   api=setupQueued(undefined,db);
   expect((await api.call(s.path+'/decisions')).data).toEqual(pending);
   const response=await command('/decisions/'+pending[0].id+'/resolve','decision',{choice:'wait_transport'});
   expect(response.status).toBe(200);
   const version=response.data.stateVersion;
   const [mission]=(await api.call(s.path+'/missions')).data;
   const finishCommand={requestId:'finish',expectedVersion:version,turns:mode==='batch'?3:1,stopOnImportant:false};
   const completed=await api.call(s.path+'/advance',finishCommand);
   expect(completed.status).toBe(200);
   expect((await api.call(s.path+'/advance',finishCommand)).data).toEqual(completed.data);
   if(mode==='single'){
    await advance(1,'stage-resumed');
    await advance(1,'stage-final');
   }
   const result=(await api.call(s.path+'/missions/'+mission.id)).data;
   expect(result).toMatchObject({status:'completed',endedTurn:6});
   const reports=(await api.call(s.path+'/missions/'+mission.id+'/reports')).data;
   const ledger=(await api.call(s.path+'/finances/ledger')).data;
   expect(ledger.filter((entry:any)=>entry.entryType==='mission_completion')).toHaveLength(1);
   const game=(await api.call(s.path)).data;
   return {result,reports,ledger,cash:game.cashCents,reputation:game.reputation};
  }finally{db.close()}
 }
 try{expect(await play('batch')).toEqual(await play('single'));}
 finally{rmSync(directory,{recursive:true,force:true});}
});

it('operações: abalo gera decisão de retirada e expira nos turnos seguintes',async()=>{
 const p=emptyPersonnel(),o=emptyOperations();
 const attributes={combat:90,stealth:90,technical:90,perception:90,endurance:90,leadership:90};
 for(const id of ['a','b']){
  const profile={name:id,level:1,xp:0,specialization:'assault',attributes,traits:[]};
  p.operators.push({id,profile_json:JSON.stringify(profile),health:100,fatigue:0,morale:100});
  p.contracts.push({operator_id:id,status:'active',start_turn:0,end_turn:100});
  p.reservations.push({operator_id:id,kind:'mission',source_id:'m',end_turn:10});
  o.assignments.push({mission_id:'m',operator_id:id,snapshot_json:JSON.stringify(profile)});
 }
 o.contracts.push({id:'c',type:'security',title:'Teste',difficulty:1,risk:50,status:'active',reward_cents:10000});
 o.missions.push({
  id:'m',contract_id:'c',leader_id:'a',status:'active',stage_due_turn:1,stage_index:0,
  delays:0,success_points:0,completed_stages:0,advance_cents:0,
  directives_json:JSON.stringify({posture:'balanced',priority:'objective',riskTolerance:'high',withdrawalPolicy:'normal'}),
 });
 const fixed=async()=>('80000000'+'00000000'+'0001'+'0000'+'0'.repeat(40));
 const run=(turn:number,operations:Operations,personnel:Personnel)=>operationsTurn(operations,personnel,turn,0,0,'seed',fixed);
 const hit=await run(1,o,p);
 expect(JSON.parse(hit.reports[0].summary_json)).toMatchObject({
  injury:{operatorId:'b',severity:'serious',damage:32},
  shock:[{operatorId:'a',turns:4}],
  conditions:[{fatigueGained:5},{fatigueGained:5}],
 });
 const leader=hit.personnel.operators[0];
 expect(leader.morale).toBe(92);
 expect(shockTurnsRemaining(JSON.parse(leader.profile_json),5)).toBe(0);
 const pending=await run(2,hit.operations,hit.personnel);
 expect(pending.critical).toBe(true);
 expect(pending.operations.decisions[0]).toMatchObject({status:'pending',fallback_action:'withdraw'});
 const retiring=await run(4,pending.operations,pending.personnel);
 expect(retiring.operations.missions[0].status).toBe('returning');
 const closed=await run(5,retiring.operations,retiring.personnel);
 expect(JSON.parse(closed.reports[0].summary_json)).toMatchObject({outcome:'withdrawn',shockWithdrawal:true});
});

it.each(['complete_partial','wait_transport',null])('extração com transporte do cliente conta chegadas na decisão %s',async choice=>{
 const s=await fixture(undefined,'extraction',undefined,false);
 try{
  const route='/contracts/'+s.contract.id;
  expect(s.contract.returnObjective).toMatchObject({people:3,clientVehicleCatalogId:'car-3'});
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  expect((await s.call(s.path+route+'/plan',s.plan)).data.code).toBe('CLIENT_TRANSPORT_ASSIGNED');
  const plan={...s.plan,vehicleId:null};
  const preview=await s.call(s.path+route+'/plan',plan);
  expect(preview.data.returnPlan).toMatchObject({
   vehicleId:null,transport:'car',capacity:{seats:{used:3,reserved:3,limit:6,free:0}},
  });
  const requestId=Array.from({length:100},(_,i)=>'client-delay-'+i).find(id=>{
   const hash=createHash('sha256').update(JSON.stringify(['missions',opsConfig.version,'mission-'+id,'client-transport-delay'])).digest('hex');
   return parseInt(hash.slice(0,8),16)/0x100000000<opsConfig.clientTransportDelayChance;
  })!;
  const started=await s.action(route+'/start',requestId,plan);
  expect(started.status).toBe(201);
  expect((await s.advance(8,'until-delay')).data).toMatchObject({currentTurn:4,reason:'critical_decision'});
  const [decision]=(await s.call(s.path+'/decisions')).data;
  expect(decision).toMatchObject({stageIndex:3,fallbackAction:'complete_partial',description:expect.stringContaining('1 de 3')});
  const view=(await s.call(s.path+'/operations')).data;
  const pending=view.missions.find((mission:any)=>mission.id===started.data.missionId);
  const brief=decisionBrief(decision,pending,view.contracts.find((contract:any)=>contract.id===s.contract.id),[]);
  if(choice)expect((await s.action('/decisions/'+decision.id+'/resolve','decision',{choice})).status).toBe(200);
  expect((await s.advance(2,'return')).data.status).toBe('completed');
  const missionRoute='/missions/'+started.data.missionId;
  const ending=(await s.call(s.path+missionRoute+'/reports')).data.at(-1);
  const full=choice==='wait_transport';
  expect(ending).toMatchObject({outcome:'completed',earlyPartial:!full,returnObjective:{returned:full?3:1,delivered:full}});
  if(!full)expect(ending.totalPaidCents).toBe(Math.round(s.contract.rewardCents/3));
  // The amount shown before the choice is the amount paid.
  if(!full)expect(brief.options.complete_partial).toContain(new Intl.NumberFormat('pt-BR',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(ending.totalPaidCents/100));
 }finally{s.db.close()}
});

it('extração com frota própria exige assentos para toda a equipe e os evacuados',async()=>{
 const s=await fixture(undefined,'extraction',undefined,false);
 try{
  const route='/contracts/'+s.contract.id;
  s.db.prepare("UPDATE online_contracts SET intel_json=json_set(intel_json,'$.returnObjective',json(?)) WHERE id=?")
   .run(JSON.stringify({kind:'passengers',people:5,modes:['helicopter','airplane']}),s.contract.id);
  s.db.prepare("INSERT INTO online_vehicles (game_id,id,catalog_id,condition,status) VALUES (?,?,'helicopter-2',100,'available'),(?,?,'airplane-3',100,'available')")
   .run(s.g.id,'small',s.g.id,'large');
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  expect((await s.call(s.path+route+'/plan',s.plan)).data.code).toBe('VEHICLE_INCOMPATIBLE');
  expect((await s.call(s.path+route+'/plan',{...s.plan,vehicleId:'small'})).data.code).toBe('RETURN_SEATS');
  const plan={...s.plan,vehicleId:'large'};
  const preview=await s.call(s.path+route+'/plan',plan);
  expect(preview.data.returnPlan.capacity.seats).toEqual({used:3,reserved:5,limit:8,free:0});
  const started=await s.action(route+'/start','own-transport',plan);
  expect(started.status).toBe(201);
  expect((await s.advance(4,'return')).data).toMatchObject({status:'completed',currentTurn:4});
  expect((await s.call(s.path+'/decisions')).data).toHaveLength(0);
  const ending=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data.at(-1);
  expect(ending).toMatchObject({outcome:'completed',returnObjective:{returned:5,delivered:true}});
 }finally{s.db.close()}
});

it('escolta de comboio confirma a entrega sem contar a carga do cliente nos kits da equipe',async()=>{
 const s=await fixture(undefined,'escort');
 try{
  const route='/contracts/'+s.contract.id;
  expect(s.contract.returnObjective).toMatchObject({escortCarrier:'client',units:8});
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  const plan={...s.plan,vehicleId:null};
  const preview=await s.call(s.path+route+'/plan',plan);
  expect(preview.status).toBe(200);
  expect(preview.data.returnPlan).toMatchObject({
   transport:'foot',capacity:{load:{used:3,reserved:0,limit:4,free:1}},
  });
  const started=await s.action(route+'/start','client-convoy',plan);
  expect(started.status).toBe(201);
  await s.advance(4,'delivery');
  const reports=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data;
  expect(reports.at(-1)).toMatchObject({outcome:'completed',returnObjective:{escortCarrier:'client',delivered:true}});
 }finally{s.db.close()}
});

it.each([true,false])('escolta em frota própria exige carga na partida e registra a entrega (%s)',async delivered=>{
 const s=await fixture(undefined,'escort');
 try{
  const route='/contracts/'+s.contract.id;
  s.db.prepare("UPDATE online_contracts SET intel_json=json_set(intel_json,'$.returnObjective',json(?)) WHERE id=?")
   .run(JSON.stringify({kind:'cargo',name:'Equipamento de infraestrutura',units:12,modes:['car'],escortCarrier:'company'}),s.contract.id);
  s.db.prepare("INSERT INTO online_vehicles (game_id,id,catalog_id,condition,status) VALUES (?,?,'car-3',100,'available')")
   .run(s.g.id,'escort-suv');
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  expect((await s.call(s.path+route+'/plan',{...s.plan,vehicleId:null})).data.code).toBe('ESCORT_TRANSPORT_REQUIRED');
  expect((await s.call(s.path+route+'/plan',s.plan)).data).toMatchObject({code:'DEPARTURE_LOAD',message:expect.stringContaining('15 unidades')});
  expect((await s.action(route+'/start','undersized',s.plan)).data.code).toBe('DEPARTURE_LOAD');
  const plan={...s.plan,vehicleId:'escort-suv'};
  const preview=await s.call(s.path+route+'/plan',plan);
  expect(preview.data.returnPlan.capacity.load).toEqual({used:3,reserved:12,limit:18,free:3});
  const started=await s.action(route+'/start','company-convoy',plan);
  expect(started.status).toBe(201);
  await s.advance(3,'journey');
  if(!delivered)s.db.prepare("UPDATE online_vehicles SET condition=0 WHERE id='escort-suv'").run();
  await s.advance(1,'delivery');
  const reports=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data;
  expect(reports.at(-1)).toMatchObject({
   outcome:delivered?'completed':'failed',returnObjective:{escortCarrier:'company',delivered},
  });
  if(!delivered)expect(reports.at(-1).totalPaidCents).toBe(0);
 }finally{s.db.close()}
});

it('reconhecimento especializado valida acesso e permite mobilização sem kit específico',async()=>{
 const s=await fixture(undefined,'reconnaissance');
 try{
  const route='/contracts/'+s.contract.id;
  expect(s.contract.returnObjective).toMatchObject({kind:'survey',sites:1,minimumKitQuality:1});
  const objective={kind:'survey',sites:5,detail:'especializado',minimumKitQuality:3,minimumPerception:65,modes:['helicopter']};
  s.db.prepare("UPDATE online_contracts SET intel_json=json_set(intel_json,'$.returnObjective',json(?)) WHERE id=?")
   .run(JSON.stringify(objective),s.contract.id);
  s.db.prepare("UPDATE online_equipment SET catalog_id='drone-1' WHERE id='test-kit'").run();
  s.db.prepare("INSERT INTO online_equipment (game_id,id,catalog_id,condition,supplies,status) VALUES (?,'recon-advanced','drone-3',100,100,'available')").run(s.g.id);
  s.db.prepare("INSERT INTO online_vehicles (game_id,id,catalog_id,condition,status) VALUES (?,'survey-aircraft','helicopter-1',100,'available')").run(s.g.id);
  s.db.prepare("UPDATE online_operators SET profile_json=json_set(profile_json,'$.specialization','assault','$.attributes.perception',64)").run();
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  expect((await s.call(s.path+route+'/plan',s.plan)).data.code).toBe('VEHICLE_INCOMPATIBLE');
  const air={...s.plan,vehicleId:'survey-aircraft'};
  const withoutKit=await s.call(s.path+route+'/plan',{...air,equipmentIds:[]});
  expect(withoutKit.status).toBe(200);
  expect(withoutKit.data.surveyPreparation).toMatchObject({perception:{recommended:65,met:false},kit:{recommendedQuality:3,best:null,met:false}});
  s.db.prepare("UPDATE online_operators SET profile_json=json_set(profile_json,'$.attributes.perception',65) WHERE id=?").run(s.ids[2]);
  const plan={...air,equipmentIds:['recon-advanced']};
  const preview=await s.call(s.path+route+'/plan',plan);
  expect(preview.data.surveyPreparation).toMatchObject({perception:{met:true},kit:{met:true,best:{id:'recon-advanced',category:'drone',quality:3}}});
  expect(preview.data.returnPlan).toMatchObject({objective,capacity:{load:{used:4,reserved:0}}});
  const started=await s.action(route+'/start','survey',plan);
  expect(started.status).toBe(201);
  await s.advance(4,'survey-report');
  const reports=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data;
  const observation=reports.find((report:any)=>report.assessment?.kitImpact>0);
  const drone=observation.equipment.find((kit:any)=>kit.id==='recon-advanced');
  expect(drone.effect.points).toBeGreaterThan(0);
  expect(drone.effect.points).toBeCloseTo(observation.assessment.kitImpact);
  expect(observation.assessment.skillSpecialists.perception.length).toBeGreaterThan(0);
  expect(reports.at(-1)).toMatchObject({outcome:'completed',returnObjective:{sites:5,surveyedSites:5,delivered:true}});
 }finally{s.db.close()}
});

it('levantamentos aceitam diferentes composições e mantêm os efeitos coerentes até o relatório',async()=>{
 for(const variant of [0,1,2])for(const scenario of ['ideal','percepcao_baixa','sem_kit','precisao','sem_ambos']){
  const s=await fixture(undefined,'reconnaissance');try{
   const objective=contractReturnScope('reconnaissance',variant)!.objective;
   if(objective.kind!=='survey')throw Error('Objetivo inesperado');
   s.db.prepare("UPDATE online_contracts SET intel_json=json_set(intel_json,'$.returnObjective',json(?)) WHERE id=?").run(JSON.stringify(objective),s.contract.id);
   s.db.prepare("INSERT INTO online_vehicles (game_id,id,catalog_id,condition,status) VALUES (?,'survey-heli','helicopter-1',100,'available')").run(s.g.id);
   const perception=['percepcao_baixa','sem_ambos'].includes(scenario)?20:80;
   s.db.prepare("UPDATE online_operators SET profile_json=json_set(profile_json,'$.specialization','assault','$.attributes.perception',?)").run(perception);
   const category=scenario==='precisao'?'sniper':'drone',hasKit=!['sem_kit','sem_ambos'].includes(scenario);
   s.db.prepare('UPDATE online_equipment SET catalog_id=? WHERE id=?').run(category+'-'+objective.minimumKitQuality,'test-kit');
   const route='/contracts/'+s.contract.id;
   expect((await s.action(route+'/accept','accept')).status).toBe(200);
   const plan={...s.plan,vehicleId:'survey-heli',equipmentIds:hasKit?['test-kit']:[]};
   const preview=await s.call(s.path+route+'/plan',plan);
   expect(preview.status,scenario+' nível '+variant).toBe(200);
   expect(preview.data.surveyPreparation.perception.met).toBe(objective.minimumPerception===0?null:perception>=objective.minimumPerception);
   expect(preview.data.surveyPreparation.kit.met).toBe(hasKit);
   const started=await s.action(route+'/start','start-survey',plan);expect(started.status).toBe(201);
   await s.advance(4,'complete-survey');
   const reports=(await s.call(s.path+'/missions/'+started.data.missionId+'/reports')).data;
   const observation=reports.find((report:any)=>report.assessment?.skillSpecialists?.perception);
   expect(observation).toBeDefined();
   if(hasKit){
    const effects=reports.flatMap((report:any)=>report.equipment??[]).filter((kit:any)=>kit.id==='test-kit'&&kit.effect?.points>0);
    expect(effects.length).toBeGreaterThan(0);
   }else expect(reports.flatMap((report:any)=>report.equipment??[])).toHaveLength(0);
   expect(reports.at(-1)).toMatchObject({outcome:'completed',returnObjective:{sites:objective.sites,delivered:true}});
  }finally{s.db.close()}
 }
},30000);

it('reconhecimento parcial registra os locais levantados e limita o pagamento à cobertura',async()=>{
 const p=emptyPersonnel(),o=emptyOperations();
 const profile={name:'Operador',level:1,xp:0,specialization:'recon',traits:[],
  attributes:{combat:70,stealth:70,technical:70,perception:70,endurance:70,leadership:70}};
 for(const id of ['a','b']){
  p.operators.push({id,profile_json:JSON.stringify(profile),health:100,fatigue:0,morale:100});
  p.contracts.push({operator_id:id,status:'active',start_turn:0,end_turn:100});
  o.assignments.push({mission_id:'m',operator_id:id,snapshot_json:JSON.stringify(profile)});
 }
 const c={id:'c',type:'reconnaissance',title:'Levantamento',difficulty:1,risk:1,status:'active',reward_cents:900000};
 o.contracts.push(c);
 o.missions.push({id:'m',contract_id:'c',leader_id:'a',status:'active',stage_index:2,stage_due_turn:3,
  delays:0,success_points:4,completed_stages:2,advance_cents:180000,
  directives_json:JSON.stringify({posture:'balanced',priority:'objective',riskTolerance:'high',withdrawalPolicy:'normal'}),
  return_plan_json:JSON.stringify({objective:{kind:'survey',sites:3,detail:'detalhado',minimumKitQuality:2,minimumPerception:55,modes:['foot']},vehicleId:null}),
 });
 const digest=async()=> '80000000ffffffff'+'0'.repeat(48);
 const measure=await operationsTurn(o,p,3,0,0,'survey',digest);
 c.difficulty=Math.ceil(JSON.parse(measure.reports[0].audit_json).capacity+1);
 const partial=await operationsTurn(o,p,3,0,0,'survey',digest);
 expect(JSON.parse(partial.reports[0].summary_json).outcome).toBe('partial');
 partial.operations.contracts[0].difficulty=1;
 const closed=await operationsTurn(partial.operations,partial.personnel,4,partial.cash,0,'survey',digest);
 expect(JSON.parse(closed.reports.at(-1)!.summary_json)).toMatchObject({
  outcome:'completed',returnObjective:{sites:3,surveyedSites:2,delivered:false},totalPaidCents:600000,
 });
});

it.each([false,true])('segurança estendida reserva a equipe e registra toda a cobertura ou a retirada (%s)',async withdraw=>{
 const s=await fixture();
 try{
  const route='/contracts/'+s.contract.id;
  expect(s.contract.securityCoverage).toEqual({turns:2,minimumOperators:2});
  s.db.prepare("UPDATE online_contracts SET minimum_operators=3,intel_json=json_set(intel_json,'$.securityCoverage',json(?)) WHERE id=?")
   .run(JSON.stringify({turns:5,minimumOperators:3}),s.contract.id);
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  expect((await s.call(s.path+route+'/plan',{...s.plan,memberIds:s.ids.slice(0,2)})).data.code).toBe('FORMATION_TOO_SMALL');
  const preview=await s.call(s.path+route+'/plan',s.plan);
  expect(preview.data).toMatchObject({securityCoverage:{turns:5,minimumOperators:3},maxTurns:opsConfig.maxMissionTurns+3});
  const started=await s.action(route+'/start','long-guard',s.plan);
  expect(started.status).toBe(201);
  const missionId=started.data.missionId;
  const missionRoute=s.path+'/missions/'+missionId;
  await s.advance(4,'on-duty');
  expect((await s.call(missionRoute)).data).toMatchObject({
   status:'active',totalStages:7,completedStages:4,securityCoverage:{turns:5,completed:3},
  });
  const personnel=(await s.call(s.path+'/personnel')).data.operators;
  expect(personnel.every((op:any)=>op.availability==='mission')).toBe(true);
  if(withdraw)expect((await s.action('/missions/'+missionId+'/withdraw','withdraw')).status).toBe(200);
  await s.advance(withdraw?1:3,'hand-over');
  expect((await s.call(missionRoute)).data.status).toBe(withdraw?'withdrawn':'completed');
  const reports=(await s.call(missionRoute+'/reports')).data;
  expect(reports.at(-1)).toMatchObject({
   coverage:{required:5,completed:withdraw?3:5},maximumSuccessPoints:14,
   totalPaidCents:withdraw?0:s.contract.rewardCents,
  });
  const reservations=s.db.prepare('SELECT * FROM online_reservations WHERE source_id=?').all(missionId);
  expect(reservations).toHaveLength(0);
 }finally{s.db.close()}
});

it('mobilização interrompe descanso e tratamento aptos, liberando vagas',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_operators SET fatigue=10,health=90 WHERE game_id=?').run(s.g.id);
  for(const [i,type] of ['rest','recovery'].entries()){
   expect((await s.action('/operators/'+s.ids[i]+'/activities','activity-'+i,{type,attribute:'combat'})).status).toBe(200);
  }
  const before=(await s.call(s.path+'/personnel')).data;
  expect(before.operators.every((o:any)=>o.missionAvailable)).toBe(true);
  s.db.prepare("INSERT INTO online_training_progress VALUES(?,?,?,?)").run(s.g.id,s.ids[1],'combat',45);
  s.db.prepare("UPDATE online_equipment SET condition=60,supplies=60,status='maintenance',task='resupply',due_turn=4,service_json=? WHERE id=?")
   .run(JSON.stringify({remaining:4,budget:400,prepaid:false}),s.plan.equipmentIds[0]);
  s.db.prepare("UPDATE online_vehicles SET condition=40,status='maintenance',due_turn=4,service_json=? WHERE id=?")
   .run(JSON.stringify({remaining:4,budget:400,prepaid:false}),s.plan.vehicleId);
  expect((await s.start()).status).toBe(201);
  expect(s.db.prepare("SELECT kind FROM online_reservations WHERE game_id=?").all(s.g.id)).toEqual(s.ids.map(()=>({kind:'mission'})));
  expect(s.db.prepare("SELECT status FROM online_facility_activities WHERE game_id=?").all(s.g.id)).toEqual([0,1].map(()=>({status:'cancelled'})));
  expect(s.db.prepare("SELECT progress FROM online_training_progress WHERE game_id=?").get(s.g.id)).toEqual({progress:45});
  expect(s.db.prepare('SELECT condition,supplies,service_json FROM online_equipment WHERE id=?').get(s.plan.equipmentIds[0])).toEqual({condition:60,supplies:60,service_json:null});
  expect(s.db.prepare('SELECT condition,service_json FROM online_vehicles WHERE id=?').get(s.plan.vehicleId)).toEqual({condition:40,service_json:null});
  const occupancy=(await s.call(s.path+'/logistics')).data.facilityOccupancy;
  expect(occupancy).toMatchObject({training:0,infirmary:0});
 }finally{s.db.close()}
});

it('mobilização interrompe tratamento automático de operador apto e libera a vaga',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_operators SET health=90 WHERE id=?').run(s.ids[0]);
  expect((await s.advance(1,'auto-admit')).data.status).toBe('completed');
  expect((await s.call(s.path+'/personnel')).data.operators.find((op:any)=>op.id===s.ids[0]))
   .toMatchObject({health:90,availability:'recovery',missionAvailable:true});
  expect((await s.call(s.path+'/logistics')).data.facilityOccupancy.infirmary).toBe(1);
  expect((await s.start()).status).toBe(201);
  expect(s.db.prepare('SELECT kind FROM online_reservations WHERE operator_id=?').get(s.ids[0])).toEqual({kind:'mission'});
  expect(s.db.prepare('SELECT status FROM online_facility_activities WHERE operator_id=?').get(s.ids[0])).toEqual({status:'cancelled'});
  expect((await s.call(s.path+'/logistics')).data.facilityOccupancy.infirmary).toBe(0);
 }finally{s.db.close()}
});

it('mobilização mantém bloqueio por período mínimo de tratamento, saúde, fadiga e veículo abaixo do mínimo',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_operators SET health=20 WHERE id=?').run(s.ids[0]);
  expect((await s.action('/operators/'+s.ids[0]+'/activities','serious',{type:'recovery'})).status).toBe(200);
  s.db.prepare('UPDATE online_operators SET health=90 WHERE id=?').run(s.ids[0]);
  await s.action('/contracts/'+s.contract.id+'/accept','accept');
  expect((await s.action('/contracts/'+s.contract.id+'/start','minimum',s.plan)).data.code).toBe('OPERATOR_UNAVAILABLE');
  expect(s.db.prepare("SELECT kind FROM online_reservations WHERE operator_id=?").get(s.ids[0])).toEqual({kind:'recovery'});
  s.db.prepare('UPDATE online_facility_activities SET minimum_end_turn=0 WHERE operator_id=?').run(s.ids[0]);
  s.db.prepare('UPDATE online_vehicles SET condition=19 WHERE id=?').run(s.plan.vehicleId);
  expect((await s.action('/contracts/'+s.contract.id+'/start','bad-vehicle',s.plan)).data.code).toBe('VEHICLE_UNAVAILABLE');
  expect(s.db.prepare("SELECT kind FROM online_reservations WHERE operator_id=?").get(s.ids[0])).toEqual({kind:'recovery'});
 }finally{s.db.close()}
});

it('ordens de serviço seguidas de mobilização são interrompidas no mesmo avanço, sem cobrança duplicada',async()=>{
 const s=await fixture();try{
  s.db.prepare('UPDATE online_operators SET fatigue=10,health=90 WHERE game_id=?').run(s.g.id);
  await s.action('/operators/'+s.ids[0]+'/activities','rest',{type:'rest'});
  await s.action('/operators/'+s.ids[1]+'/activities','recovery',{type:'recovery'});
  s.db.prepare('UPDATE online_equipment SET supplies=60 WHERE id=?').run(s.plan.equipmentIds[0]);
  s.db.prepare('UPDATE online_vehicles SET condition=60 WHERE id=?').run(s.plan.vehicleId);
  const q=setupQueued(undefined,s.db);
  async function action(route:string,requestId:string,extra:any={}){
   return q.call(s.path+route,{requestId,expectedVersion:(await q.call(s.path)).data.stateVersion,...extra});
  }
  expect((await action('/equipment/'+s.plan.equipmentIds[0]+'/resupply','resupply')).data).toMatchObject({queued:true,costCents:0});
  expect((await action('/garage/'+s.plan.vehicleId+'/maintenance','maintenance')).data).toMatchObject({queued:true,costCents:0});
  await action('/contracts/'+s.contract.id+'/accept','accept-queued');
  expect((await action('/contracts/'+s.contract.id+'/start','mobilize',s.plan)).data.queued).toBe(true);
  expect((await s.call(s.path+'/logistics')).data.facilityOccupancy).toMatchObject({infirmary:1});
  const command={requestId:'commit-mobilization',expectedVersion:(await q.call(s.path)).data.stateVersion,turns:1,stopOnImportant:false};
  const first=await q.call(s.path+'/advance',command);
  expect(first.data.status).toBe('completed');
  expect((await q.call(s.path+'/advance',command)).data).toEqual(first.data);
  expect((await s.call(s.path+'/logistics')).data.facilityOccupancy).toMatchObject({infirmary:0,training:0});
  const ledger=(await s.call(s.path+'/finances/ledger')).data;
  expect(ledger.filter((e:any)=>['equipment_resupply','vehicle_maintenance'].includes(e.entryType))).toEqual([]);
  expect(s.db.prepare('SELECT service_json FROM online_vehicles WHERE id=?').get(s.plan.vehicleId)).toEqual({service_json:null});
  expect(s.db.prepare('SELECT count(*) AS count FROM online_missions WHERE game_id=?').get(s.g.id)).toEqual({count:1});
 }finally{s.db.close()}
});
