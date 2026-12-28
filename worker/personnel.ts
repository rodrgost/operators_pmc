import {readLogistics,logisticsWrites} from './logistics.ts';
import {moduleCapacity,moduleLevel,facilityHealingRate,facilityRestRate,config as logisticsConfig,type Logistics} from '../packages/engine/logistics.ts';
import { z } from 'zod';
import { ApiError, type Database,type Statement,type Campaign,rowGame,mutate,getGame,projection } from './persistence.ts';
import { balance,recruitmentCycleOffset,nextRecruitmentTurn,restTurns,restFatiguePerTurn,recoveryHealthPerTurn,market,maximumCandidateLevel,uniqueCandidateNames,emptyPersonnel,employment,availability,missionEligible,injurySeverity,shockTurnsRemaining,baseRoutine,type Personnel,type Digest } from '../packages/engine/personnel.ts';
const requestId=z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const id=z.string().min(1).max(180);
import {rules} from '../packages/rules/index.ts';
const weeks=z.union([z.literal(4),z.literal(8),z.literal(12)]);
const base={requestId,expectedVersion:z.number().int().nonnegative()};
export const hireSchema=z.object({...base,candidateId:id,weeks:weeks.optional()}).strict();
export const renewSchema=z.object({...base,weeks:weeks.optional()}).strict();
export const activitySchema=z.object({...base,type:z.enum(['rest','training','recovery']),attribute:z.enum(['combat','stealth','technical','perception','endurance','leadership']).default('combat')}).strict();
export const commandSchema=z.object(base).strict();
export const directives=z.object({posture:z.enum(['cautious','balanced','aggressive']),priority:z.enum(['objective','team_safety','deadline']),riskTolerance:z.enum(['low','medium','high']),withdrawalPolicy:z.enum(['conservative','normal','persistent'])}).strict();
const clean=(rows:any[])=>rows.map(({game_id,...r})=>r);
export async function readPersonnel(db:Database,id:string,owner:string):Promise<{g:Campaign;p:Personnel}>{
 if(db.planning)return {g:db.planning.g,p:db.planning.p};
 const rows=await db.batch([
  db.prepare('SELECT * FROM online_games WHERE id=? AND owner=?').bind(id,owner),
  db.prepare('SELECT * FROM online_operators WHERE game_id=? ORDER BY id').bind(id),
  db.prepare("SELECT * FROM online_employment WHERE game_id=? AND (status='active' OR arrears_cents>0 OR rowid IN(SELECT max(rowid) FROM online_employment WHERE game_id=? GROUP BY operator_id)) ORDER BY id").bind(id,id),
  db.prepare(`SELECT * FROM online_recruitment WHERE game_id=? AND week=(SELECT MAX(week) FROM online_recruitment WHERE game_id=?) ORDER BY id`).bind(id,id),
  db.prepare('SELECT * FROM online_familiarity WHERE game_id=? ORDER BY operator_low,operator_high').bind(id),
  db.prepare('SELECT * FROM online_reservations WHERE game_id=? ORDER BY operator_id').bind(id),
 ]);
 if(!rows[0].results[0])throw new ApiError(404,'NOT_FOUND','Partida não encontrada.');
 const g=rowGame(rows[0].results[0]);
 const p:Personnel={operators:clean(rows[1].results),contracts:clean(rows[2].results),candidates:clean(rows[3].results),familiarity:clean(rows[4].results),reservations:clean(rows[5].results)};
 for(const contract of p.contracts)if(contract.status==='active')contract.next_pay_turn=nextRecruitmentTurn(g.startDate,g.state.turn,g.dailyFromTurn);
 p.candidates=uniqueCandidateNames(p.candidates,p.operators);
 return {g,p};
}
// Bounded roster snapshots are small; bulk SQL avoids one D1 round trip per operator.
export function personnelWrites(db:Database,g:Campaign,p:Personnel,guard:string,args:any[],ledger:any[]=[],history:any[]=[]):Statement[]{
 function bulk(table:string,columns:string[],keys:string[],rows:any[]){
  const fields=columns.map(c=>`json_extract(value,'$.${c}')`).join(',');
  const updates=columns.filter(c=>!keys.includes(c)).map(c=>`${c}=excluded.${c}`).join(',');
  return db.prepare(`INSERT INTO ${table}(game_id,${columns.join(',')}) SELECT ?,${fields} FROM json_each(?) WHERE ${guard} ON CONFLICT(game_id,${keys.join(',')}) DO ${updates?'UPDATE SET '+updates:'NOTHING'}`).bind(g.id,JSON.stringify(rows),...args);
 }
 return [
  bulk('online_operators',['id','profile_json','health','fatigue','morale','loyalty','hired_turn'],['id'],p.operators),
  bulk('online_employment',['id','operator_id','salary_cents','start_turn','end_turn','next_pay_turn','arrears_cents','status'],['id'],p.contracts),
  bulk('online_recruitment',['id','week','profile_json','salary_cents','bonus_cents','hired'],['id'],p.candidates),
  bulk('online_familiarity',['operator_low','operator_high','score'],['operator_low','operator_high'],p.familiarity),
  db.prepare(`DELETE FROM online_reservations WHERE game_id=? AND operator_id NOT IN(SELECT json_extract(value,'$.operator_id') FROM json_each(?)) AND ${guard}`).bind(g.id,JSON.stringify(p.reservations),...args),
  bulk('online_reservations',['operator_id','kind','source_id','start_turn','end_turn'],['operator_id'],p.reservations),
  ...ledger.map(e=>db.prepare(`INSERT INTO online_ledger SELECT ?,?,?,?,? WHERE ${guard}`).bind(g.id,e.sourceId,e.entryType,e.turn,e.amountCents,...args)),
  ...history.map(h=>db.prepare(`INSERT INTO online_personnel_history SELECT ?,?,?,?,?,? WHERE ${guard}`).bind(g.id,h.id,h.turn,h.event_type,h.title,h.data_json,...args)),
 ];
}
export async function ensurePersonnel(db:Database,id:string,owner:string,digest:Digest){
 for(let i=0;i<30;i++){
  const g=await getGame(db,id,owner);if(g.personnelVersion!==balance.version)throw new ApiError(422,'PERSONNEL_RULES_MISMATCH','Regras de pessoal indisponíveis.');
  if(g.personnelInitialized)return;
  if(g.activeRequest)throw new ApiError(409,'LOCKED','Conclua ou retome o lote antes de abrir pessoal.');
  const p=emptyPersonnel();p.candidates=await market(g.seed,recruitmentCycleOffset+g.state.turn,g.state.reputation,digest);
  if(await mutate(db,g,{...g,personnelInitialized:true},(guard,args)=>personnelWrites(db,g,p,guard,args)))return;
 }throw new ApiError(409,'BUSY','Tente novamente.');
}
export function personnelProjection(g:Campaign,p:Personnel,l?:Logistics){
 const routine=baseRoutine(p,g.state.turn+1);
 const resting=new Set(routine.resting);
 const restRate=l?facilityRestRate(l):restFatiguePerTurn,healingRate=l?facilityHealingRate(l):recoveryHealthPerTurn;
 const operators=p.operators.map(op=>{
  const contract=employment(p,op.id,g.state.turn);
  const reservation=p.reservations.find(r=>r.operator_id===op.id);
  const minimumEnd=l?.activities.find(a=>a.operator_id===op.id&&a.status==='active'&&a.kind==='recovery')?.minimum_end_turn??null;
  const operatorHealingRate=reservation?.kind==='recovery'&&minimumEnd===null?recoveryHealthPerTurn:healingRate;
  const healthDays=Math.ceil((100-op.health)/operatorHealingRate);
  const minimumDays=reservation?.kind==='recovery'?Math.max(0,(minimumEnd??g.state.turn)-g.state.turn):l&&injurySeverity(op.health)==='serious'?logisticsConfig.seriousRecoveryTurns:0;
  const treatmentDays=Math.max(healthDays,minimumDays);
  const fatigueAfterTreatment=Math.max(0,Math.round((op.fatigue-restRate*treatmentDays)*10)/10);
  const fatigueReadyDays=op.fatigue<balance.exhaustionFatigue?0:Math.floor((op.fatigue-balance.exhaustionFatigue)/restRate)+1;
  const healthReadyDays=Math.max(0,Math.ceil((balance.minimumHealth-op.health)/operatorHealingRate));
  const readyInDays=Math.max(minimumDays,healthReadyDays,fatigueReadyDays);
  const recoveryEstimate={treatmentDays,healthDays,minimumDays,readyInDays,fatigueReadyDays,healingRate:operatorHealingRate,restRate,fatigueAfterTreatment,restAfterTreatmentDays:fatigueAfterTreatment>0?restTurns(fatigueAfterTreatment,restRate):0};
  return {id:op.id,recoveryEstimate,baseActivity:resting.has(op.id)?'rest':null,...JSON.parse(op.profile_json),health:op.health,injurySeverity:injurySeverity(op.health),shakenTurns:shockTurnsRemaining(JSON.parse(op.profile_json),g.state.turn),fatigue:op.fatigue,recoveryTurns:Math.ceil((100-op.health)/(l?facilityHealingRate(l):recoveryHealthPerTurn)),restTurns:op.fatigue>0?restTurns(op.fatigue,l?facilityRestRate(l):undefined):0,morale:op.morale,loyalty:op.loyalty,hiredTurn:op.hired_turn,availability:availability(p,op,g.state.turn),missionAvailable:missionEligible(p,op,g.state.turn,l?.activities),employment:contract?{...contract,end_turn:null}:null,lastEmployment:p.contracts.filter(c=>c.operator_id===op.id).sort((a,b)=>b.start_turn-a.start_turn)[0]??null,arrearsCents:p.contracts.filter(c=>c.operator_id===op.id).reduce((n,c)=>n+c.arrears_cents,0),minimumTreatmentEndTurn:l?.activities.find(a=>a.operator_id===op.id&&a.status==='active'&&a.kind==='recovery')?.minimum_end_turn??null,reservation:p.reservations.find(r=>r.operator_id===op.id)??null};
 });
 const nextRecruitment=nextRecruitmentTurn(g.startDate,g.state.turn,g.dailyFromTurn);
 return {nextRecruitmentTurn:nextRecruitment,restFatiguePerTurn:l?facilityRestRate(l):restFatiguePerTurn,recoveryHealthPerTurn:l?facilityHealingRate(l):recoveryHealthPerTurn,stateVersion:g.stateVersion,currentTurn:g.state.turn,operators,candidates:p.candidates.filter(c=>!c.hired).map(c=>({id:c.id,...JSON.parse(c.profile_json),salaryCents:c.salary_cents,signingBonusCents:c.bonus_cents,expiresTurn:nextRecruitment})),familiarity:p.familiarity,capacity:moduleCapacity(l,'administration'),facilityRules:l?{trainingCostCents:logisticsConfig.trainingCostCents,treatmentCostCents:logisticsConfig.treatmentCostCents,activityTurns:logisticsConfig.trainingTurns,seriousRecoveryTurns:logisticsConfig.seriousRecoveryTurns}:null,recoveryCapacity:l?moduleCapacity(l,'infirmary'):null,trainingProgress:l?.progress??[],headquartersArrearsCents:l?.headquarters.arrears_cents??0,employed:operators.filter(o=>o.employment).length,monthlySalaryCents:p.contracts.filter(c=>c.status==='active'&&c.start_turn<=g.state.turn).reduce((n,c)=>n+c.salary_cents,0),arrearsCents:p.contracts.reduce((n,c)=>n+c.arrears_cents,0),nextMarketTurn:(Math.floor(g.state.turn/rules.turnsPerMonth)+1)*rules.turnsPerMonth};
}
function assert(condition:unknown,code:string,message:string):asserts condition{if(!condition)throw new ApiError(422,code,message);}
export async function personnelAction(db:Database,id:string,owner:string,kind:string,target:string|undefined,command:any,digest:Digest){
 await ensurePersonnel(db,id,owner,digest);
 const payload=JSON.stringify({kind,target:target??null,command});
 for(let attempt=0;attempt<30;attempt++){
  const {g,p}=await readPersonnel(db,id,owner),l=g.logisticsInitialized?await readLogistics(db,id):undefined;
  const old=await db.prepare('SELECT * FROM online_actions WHERE game_id=? AND request_id=?').bind(id,command.requestId).first();
  if(old){if(old.payload_json!==payload)throw new ApiError(409,'REQUEST_REUSED','Identificador já utilizado com outros dados.');return JSON.parse(old.result_json);}
  if(await db.prepare('SELECT request_id FROM online_commands WHERE game_id=? AND request_id=?').bind(id,command.requestId).first())throw new ApiError(409,'REQUEST_REUSED','Identificador já utilizado em outro comando.');
  if(g.activeRequest)throw new ApiError(409,'LOCKED','Existe um lote em andamento.');
  if(g.stateVersion!==command.expectedVersion)throw new ApiError(409,'VERSION_CONFLICT','A partida mudou. Atualize os dados.');
  const next={...g,state:{...g.state},stateVersion:g.stateVersion+1};const ledger:any[]=[],history:any[]=[];let entityId=target;
  if(kind==='activity'&&command.type==='training')throw new ApiError(422,'TRAINING_REMOVED','O treinamento foi removido. Os operadores evoluem em missões.');
  let activityUndone=false,refundedCents=0,dueTurn:number|undefined;
  const op=(operatorId:string)=>{const found=p.operators.find(o=>o.id===operatorId);assert(found,'OPERATOR_NOT_FOUND','Operador não encontrado nesta campanha.');return found;};
  const active=(operatorId:string)=>{op(operatorId);assert(employment(p,operatorId,g.state.turn),'EMPLOYMENT_REQUIRED','Operador sem vínculo ativo.');};
  // Legacy SQL requires end_turn > start_turn; active employment is governed by status.
  if(kind==='hire'){
   const c=p.candidates.find(c=>c.id===command.candidateId&&!c.hired);assert(c,'CANDIDATE_UNAVAILABLE','Candidato indisponível ou oferta expirada.');
   assert(p.contracts.filter(c=>c.status==='active').length<moduleCapacity(l,'administration'),'CAPACITY','Capacidade do alojamento atingida.');
   assert(g.state.cashCents>=c.bonus_cents,'INSUFFICIENT_CASH','Caixa insuficiente para o bônus de assinatura.');
   c.hired=1;entityId='operator-'+c.id;
   const profile=JSON.parse(c.profile_json);
   profile.level=Math.min(profile.level,maximumCandidateLevel);
   profile.xp=0;
   p.operators.push({id:entityId,profile_json:JSON.stringify(profile),health:balance.initialHealth,fatigue:balance.initialFatigue,morale:balance.initialMorale,loyalty:balance.initialLoyalty,hired_turn:g.state.turn});
   p.contracts.push({id:'employment-'+command.requestId,operator_id:entityId,salary_cents:c.salary_cents,start_turn:g.state.turn,end_turn:g.state.turn+1,next_pay_turn:nextRecruitmentTurn(g.startDate,g.state.turn,g.dailyFromTurn),arrears_cents:0,status:'active'});
   next.state.cashCents-=c.bonus_cents;ledger.push({sourceId:'hire:'+command.requestId,entryType:'signing_bonus',turn:g.state.turn,amountCents:-c.bonus_cents});
  }else if(kind==='renew'){
   op(target!);assert(!p.contracts.some(c=>c.operator_id===target&&c.arrears_cents>0),'SALARY_ARREARS','Quite as dívidas salariais antes de renovar.');
   const existing=employment(p,target!,g.state.turn);
   if(!existing){const previous=p.contracts.filter(c=>c.operator_id===target).sort((a,b)=>b.start_turn-a.start_turn)[0];assert(previous?.status==='expired','EMPLOYMENT_REQUIRED','Somente vínculos expirados no sistema anterior podem ser reativados.');
    assert(p.contracts.filter(c=>c.status==='active').length<moduleCapacity(l,'administration'),'CAPACITY','Capacidade do alojamento atingida.');
    p.contracts.push({id:'employment-'+command.requestId,operator_id:target,salary_cents:previous.salary_cents,start_turn:g.state.turn,end_turn:g.state.turn+1,next_pay_turn:nextRecruitmentTurn(g.startDate,g.state.turn,g.dailyFromTurn),arrears_cents:0,status:'active'});
   }
  }else if(kind==='dismiss'){
   active(target!);
   assert(!p.reservations.some(r=>r.operator_id===target),'OPERATOR_BUSY','Conclua a missão ou encerre a atividade antes de dispensar o operador.');
   const pending=await db.prepare(`SELECT 1 FROM online_pending_orders
    WHERE game_id=? AND status='pending' AND (
     (scope='personnel' AND target=?) OR
     EXISTS (SELECT 1 FROM json_each(command_json,'$.memberIds') WHERE value=?)
    ) LIMIT 1`).bind(id,target,target).first();
   assert(!pending,'PENDING_ORDER_CONFLICT','Remova as ordens agendadas que envolvem este operador antes de dispensá-lo.');
   const contract=employment(p,target!,g.state.turn);
   contract.status='dismissed';
   contract.end_turn=Math.max(contract.start_turn+1,g.state.turn);
  }else if(kind==='activity_cancel'){
   const r=p.reservations.find(r=>r.operator_id===target);
   assert(r&&r.kind!=='mission','ACTIVITY_UNAVAILABLE','Nenhuma atividade cancelável para este operador.');
   activityUndone=!db.planning&&r.start_turn===g.state.turn;
   const a=l?.activities.find(a=>a.operator_id===target&&a.status==='active');
   assert(activityUndone||!a||a.kind!=='recovery'||a.minimum_end_turn<=g.state.turn,'MINIMUM_TREATMENT','Ferimento grave exige o período mínimo de tratamento.');
   // A joint session is billed once and is undone for every original participant.
   const cancelled=activityUndone?p.reservations.filter(x=>x.source_id===r.source_id&&x.kind===r.kind&&x.start_turn===r.start_turn):[r];
   for(const activity of l?.activities??[]){
    if(activity.status==='active'&&cancelled.some(x=>x.operator_id===activity.operator_id))activity.status='cancelled';
   }
   p.reservations=p.reservations.filter(x=>!cancelled.includes(x));
   if(activityUndone&&r.kind!=='rest'){
    const charge=await db.prepare("SELECT amount_cents FROM online_ledger WHERE game_id=? AND source_id=? AND entry_type IN ('operator_training','operator_treatment')").bind(id,'facility:'+r.source_id).first();
    refundedCents=-(charge?.amount_cents??0);
    if(refundedCents){
     next.state.cashCents+=refundedCents;
     ledger.push({sourceId:'facility:'+r.source_id,entryType:'operator_activity_refund',turn:g.state.turn,amountCents:refundedCents});
    }
   }
  }else if(kind==='activity'){
   const ids=[target!],type=command.type;
   if(l){if(type==='training')assert(!l.headquarters.arrears_cents,'HEADQUARTERS_ARREARS','Manutenção da sede em atraso.');if(type!=='rest')assert(p.reservations.filter(r=>r.kind===type).length+ids.length<=moduleCapacity(l,type==='training'?'training':'infirmary'),'FACILITY_CAPACITY','Vagas insuficientes para todos os operadores selecionados.');const cost=ids.length*(type==='training'?logisticsConfig.trainingCostCents:type==='recovery'?logisticsConfig.treatmentCostCents:0);assert(g.state.cashCents>=cost,'INSUFFICIENT_CASH','Caixa insuficiente para iniciar a atividade.');next.state.cashCents-=cost;if(cost)ledger.push({sourceId:'facility:'+command.requestId,entryType:type==='training'?'operator_training':'operator_treatment',turn:g.state.turn,amountCents:-cost});}
   for(const operatorId of ids){active(operatorId);const o=op(operatorId);
    assert(!p.reservations.some(r=>r.operator_id===operatorId),'OPERATOR_BUSY','Operador já possui uma atividade ou missão.');
    assert(type!=='training'||(o.health>=balance.minimumHealth&&o.fatigue<balance.exhaustionFatigue),'OPERATOR_UNFIT','Operador sem condições para treinamento.');
    assert(type!=='rest'||o.fatigue>0,'REST_UNNECESSARY','O operador já está sem fadiga.');
    assert(type!=='recovery'||o.health<100,'TREATMENT_UNNECESSARY','O operador já está totalmente recuperado.');
    const minimum=type==='recovery'&&l&&injurySeverity(o.health)==='serious'?logisticsConfig.seriousRecoveryTurns:0;
    const healing=l?facilityHealingRate(l):recoveryHealthPerTurn;
    const duration=type==='rest'?restTurns(o.fatigue,l?facilityRestRate(l):undefined):type==='recovery'?Math.max(minimum,Math.ceil((100-o.health)/healing)):l?logisticsConfig.trainingTurns:balance.activityTurns;
    p.reservations.push({operator_id:operatorId,kind:type,source_id:command.requestId,start_turn:g.state.turn,end_turn:g.state.turn+duration});
    dueTurn=g.state.turn+duration;
    if(l){const previous=l.activities.find(a=>a.operator_id===operatorId);const activity={operator_id:operatorId,request_id:command.requestId,kind:type,attribute:command.attribute??'combat',started_turn:g.state.turn,minimum_end_turn:g.state.turn+minimum,status:'active'};if(previous)Object.assign(previous,activity);else l.activities.push(activity);}
   }
  }else throw new ApiError(404,'NOT_FOUND','Comando não encontrado.');
  const actionResult={...projection(next),action:kind,operatorId:['hire','renew','dismiss','activity','activity_cancel'].includes(kind)?entityId:undefined,dueTurn,...(kind==='activity_cancel'?{activityUndone,refundedCents}:{})};
  const title=kind==='hire'?'Operador contratado':kind==='renew'?'Vínculo por prazo indeterminado':kind==='dismiss'?'Operador dispensado':kind==='activity_cancel'?(activityUndone?'Atividade desfeita':'Atividade interrompida'):'Atividade iniciada';
  history.push({id:'action:'+command.requestId,turn:g.state.turn,event_type:kind,title,data_json:JSON.stringify({operatorId:actionResult.operatorId,command})});
  if(await mutate(db,g,next,(guard,args)=>[
   ...personnelWrites(db,g,p,guard,args,ledger,history),...(l?logisticsWrites(db,g,l,guard,args):[]),
   db.prepare(`INSERT INTO online_actions SELECT ?,?,?,? WHERE ${guard}`).bind(id,command.requestId,payload,JSON.stringify(actionResult),...args),
  ]))return actionResult;
 }
 throw new ApiError(409,'BUSY','Concorrência elevada. Tente novamente com a mesma requisição.');
}
