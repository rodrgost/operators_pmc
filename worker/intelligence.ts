import {z} from 'zod';
import {ApiError,getGame,mutate,projection,type Database,type Campaign} from './persistence.ts';
import {ensureWorld,readWorld} from './world.ts';
import {readOperations} from './operations.ts';
import {config,contactAnalysisPrefix,isContactAnalysis,operationalReport,operationalAnalysisTurns,analysisJobId,isOperationalAnalysis,emptyIntelligence,collectSources,dossier,topicsFor,recordProjection,type Intelligence} from '../packages/engine/intelligence.ts';
import {moduleCapacity} from '../packages/engine/logistics.ts';
import {rules} from '../packages/rules/index.ts';
import {readLogistics} from './logistics.ts';
import type {Digest} from '../packages/engine/personnel.ts';
export const analysisSchema=z.object({requestId:z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/),expectedVersion:z.number().int().nonnegative(),targetType:z.enum(['region','contract']),targetId:z.string().min(1).max(180),topic:z.enum(['stability','security','economy','tension','difficulty','risk','operational']),operational:z.literal(true).optional(),payment:z.enum(['cash','contact']).optional()}).strict();
// Keep old scheduled commands replayable while routing new contract requests to one report.
export function normalizeAnalysis(command: z.infer<typeof analysisSchema>) {
 if(command.targetType!=='contract')return command;
 const {requestId,expectedVersion,targetType,targetId,payment}=command;
 return {requestId,expectedVersion,targetType,targetId,topic:'operational' as const,operational:true as const,...(payment?{payment}:{})};
}
const currentFilter="(target_id IN (SELECT value FROM json_each(?)) OR target_type='region' OR target_id IN (SELECT id FROM online_contracts WHERE game_id=? AND (expires_turn>? OR status IN ('accepted','active','rival_active'))) OR target_id IN (SELECT target_id FROM online_intel_analyses WHERE game_id=? AND status='pending'))";
export async function readIntelligence(db:Database,g:Campaign,visibleContractIds:string[]=[]):Promise<Intelligence>{if(db.planning)return db.planning.i;const args=[JSON.stringify(visibleContractIds),g.id,g.state.turn,g.id],rows=await db.batch([
 db.prepare('SELECT * FROM online_intel_current WHERE game_id=? AND '+currentFilter+' ORDER BY record_id').bind(g.id,...args),
 db.prepare('SELECT r.* FROM online_intel_records r WHERE r.game_id=? AND r.id IN (SELECT record_id FROM online_intel_current WHERE game_id=? AND '+currentFilter+') ORDER BY r.id').bind(g.id,g.id,...args),
 db.prepare("SELECT * FROM online_intel_analyses WHERE game_id=? AND status='pending' ORDER BY id").bind(g.id),
 db.prepare("SELECT s.* FROM online_mission_intelligence s JOIN online_missions m ON m.game_id=s.game_id AND m.id=s.mission_id WHERE s.game_id=? AND m.status IN ('active','awaiting_decision','returning') ORDER BY s.mission_id").bind(g.id),
 ]);const clean=(r:any[])=>r.map(({game_id,...row})=>row);return {records:clean(rows[1].results),current:clean(rows[0].results),jobs:clean(rows[2].results),snapshots:clean(rows[3].results),newRecords:[]};}
export function intelligenceWrites(db:Database,g:Campaign,i:Intelligence,guard:string,args:any[]){
 const bulk=(table:string,columns:string[],keys:string[],rows:any[],immutable=false)=>db.prepare(`INSERT INTO ${table}(game_id,${columns.join(',')}) SELECT ?,${columns.map(c=>"json_extract(value,'$."+c+"')").join(',')} FROM json_each(?) WHERE ${guard} ON CONFLICT(game_id,${keys.join(',')}) DO ${immutable?'NOTHING':'UPDATE SET '+columns.filter(c=>!keys.includes(c)).map(c=>c+'=excluded.'+c).join(',')}`).bind(g.id,JSON.stringify(rows),...args);
 const updatedContracts=[...new Set(i.newRecords
  .filter(r=>r.target_type==='contract'&&r.source==='analysis'&&isOperationalAnalysis(r.origin_id??''))
  .map(r=>r.target_id))];
 const finishedCashJobs=i.jobs.filter(job=>job.status==='completed'&&isOperationalAnalysis(job.id)&&!isContactAnalysis(job.id));
 const finishedIds=new Set(finishedCashJobs.map(job=>job.id));
 return [
  bulk('online_intel_records',['id','target_type','target_id','topic','level','estimate_json','confidence','source','collected_turn','valid_until_turn','supersedes_id','origin_id'],['id'],i.newRecords,true),
  bulk('online_intel_current',['target_type','target_id','topic','source','record_id'],['target_type','target_id','topic','source'],i.current),
  ...(updatedContracts.length?[db.prepare(`DELETE FROM online_intel_records AS r
   WHERE r.game_id=? AND r.target_type='contract' AND r.source='analysis'
   AND r.target_id IN (SELECT value FROM json_each(?))
   AND NOT EXISTS (SELECT 1 FROM online_intel_current c WHERE c.game_id=r.game_id AND c.record_id=r.id)
   AND ${guard}`).bind(g.id,JSON.stringify(updatedContracts),...args)]:[]),
  bulk('online_intel_analyses',['id','target_type','target_id','topic','requested_turn','due_turn','cost_cents','status','completed_turn'],['id'],i.jobs.filter(job=>!finishedIds.has(job.id))),
  ...(finishedIds.size?[db.prepare(`DELETE FROM online_intel_analyses WHERE game_id=? AND id IN (SELECT value FROM json_each(?)) AND ${guard}`).bind(g.id,JSON.stringify([...finishedIds]),...args)]:[]),
  bulk('online_mission_intelligence',['mission_id','snapshot_json'],['mission_id'],i.snapshots,true),
 ];
}
export async function ensureIntelligence(db:Database,id:string,owner:string,digest:Digest){await ensureWorld(db,id,owner,digest);for(let n=0;n<30;n++){const g=await getGame(db,id,owner);if(g.intelligenceVersion!==config.version)throw new ApiError(422,'INTELLIGENCE_RULES_MISMATCH','Regras de inteligência indisponíveis.');if(g.intelligenceInitialized)return;if(g.activeRequest)throw new ApiError(409,'LOCKED','Conclua o lote antes de abrir a inteligência.');const i=emptyIntelligence();await collectSources(i,await readWorld(db,id),await readOperations(db,id),g.state.turn,digest,true);if(await mutate(db,g,{...g,intelligenceInitialized:true},(guard,args)=>intelligenceWrites(db,g,i,guard,args)))return;}throw new ApiError(409,'BUSY','Tente novamente.');}
export async function targetExists(db:Database,g:Campaign,type:string,id:string,active=false){if(type==='region')return !!await db.prepare('SELECT id FROM online_world_regions WHERE game_id=? AND id=?').bind(g.id,id).first();return !!await db.prepare('SELECT id FROM online_contracts WHERE game_id=? AND id=?'+(active?" AND (expires_turn>? OR status IN ('accepted','active'))":'')).bind(g.id,id,...(active?[g.state.turn]:[])).first();}
export async function intelligenceContacts(db:Database,g:Campaign,scheduled=0){
 const monthStart=Math.floor(g.state.turn/rules.turnsPerMonth)*rules.turnsPerMonth;
 const total=g.logisticsInitialized?moduleCapacity(await readLogistics(db,g.id),'intelligence'):0;
 const ids=new Set<string>();
 if(total){
  const rows=await db.prepare('SELECT id FROM online_intel_analyses WHERE game_id=? AND requested_turn>=? AND requested_turn<? AND id GLOB ?').bind(g.id,monthStart,monthStart+rules.turnsPerMonth,contactAnalysisPrefix+'*').all();
  for(const row of rows.results)ids.add(row.id);
  for(const job of db.planning?.i?.jobs??[])if(isContactAnalysis(job.id)&&job.requested_turn>=monthStart&&job.requested_turn<monthStart+rules.turnsPerMonth)ids.add(job.id);
 }
 return {total,remaining:Math.max(0,total-ids.size-scheduled),renewalTurn:monthStart+rules.turnsPerMonth};
}
// Completed operational jobs funded by headquarters still count toward its monthly quota.
export const visibleAnalysesFilter="(status='pending' OR (id NOT GLOB 'analysis-operational/*' AND id NOT GLOB 'analysis-contact/*'))";
export async function intelligenceView(db:Database,g:Campaign,type:string,id:string,offset=0,limit=20,topic?:string){if(!['region','contract'].includes(type)||!await targetExists(db,g,type,id))throw new ApiError(404,'NOT_FOUND','Alvo de inteligência não encontrado.');if(topic&&!topicsFor(type).includes(topic))throw new ApiError(400,'INVALID_TOPIC','Assunto inválido para o alvo.');
 // Specific target queries also cover expired contracts, without scanning old history.
 const rows=await db.prepare('SELECT r.* FROM online_intel_records r JOIN online_intel_current c ON c.game_id=r.game_id AND c.record_id=r.id WHERE c.game_id=? AND c.target_type=? AND c.target_id=? ORDER BY r.id').bind(g.id,type,id).all();const i=emptyIntelligence();i.records=rows.results.map(({game_id,...r})=>r);i.current=i.records.map(r=>({target_type:type,target_id:id,topic:r.topic,source:r.source,record_id:r.id}));const history=await db.prepare('SELECT * FROM online_intel_records WHERE game_id=? AND target_type=? AND target_id=?'+(type==='contract'?" AND source<>'analysis'":'')+(topic?' AND topic=?':'')+' ORDER BY collected_turn DESC,id LIMIT ? OFFSET ?').bind(g.id,type,id,...(topic?[topic]:[]),limit,offset).all();const jobs=await db.prepare('SELECT id,topic,requested_turn AS requestedTurn,due_turn AS dueTurn,cost_cents AS costCents,status,completed_turn AS completedTurn FROM online_intel_analyses WHERE game_id=? AND target_type=? AND target_id=? AND '+visibleAnalysesFilter+' ORDER BY requested_turn DESC,id LIMIT 20').bind(g.id,type,id).all();const offer=type==='contract'?await db.prepare('SELECT status,offered_turn,expires_turn,intel_json FROM online_contracts WHERE game_id=? AND id=?').bind(g.id,id).first():null;
 const report=offer?operationalReport(offer):null;
 const offerOpen=offer?.status==='available'&&offer.expires_turn>g.state.turn&&!JSON.parse(offer.intel_json).diplomacy?.restricted;
 return {...dossier(i,type,id,g.state.turn),operational:offer?{report,logisticsEnabled:g.logisticsInitialized,available:offerOpen&&!report&&offer.expires_turn>g.state.turn+operationalAnalysisTurns,turns:operationalAnalysisTurns,costCents:config.operationalAnalysisCostCents}:null,stateVersion:g.stateVersion,history:history.results.map(r=>recordProjection(r,g.state.turn)),analyses:jobs.results.map(job=>({...job,operational:isOperationalAnalysis(job.id),payment:isContactAnalysis(job.id)?'contact':job.costCents===0?'free':'cash'})),analysis:{costCents:config.analysisCostCents,turns:config.analysisTurns},pagination:{offset,limit,hasMore:history.results.length===limit}};}
export async function analysisAction(db:Database,id:string,owner:string,input:any,digest:Digest,scheduledCostCents?:number){
 await ensureIntelligence(db,id,owner,digest);
 const payload=JSON.stringify({kind:'intelligence_analysis',command:input});
 const command=scheduledCostCents===undefined?normalizeAnalysis(input):input;
 const unified=command.targetType==='contract'&&command.topic==='operational';
 const operational=unified||command.operational===true;
 const contact=command.payment==='contact';
 for(let n=0;n<30;n++){
  const g=await getGame(db,id,owner),i=await readIntelligence(db,g);
  const old=await db.prepare('SELECT payload_json,result_json FROM online_actions WHERE game_id=? AND request_id=?').bind(id,input.requestId).first();
  if(old){
   if(old.payload_json!==payload)throw new ApiError(409,'REQUEST_REUSED','Identificador reutilizado com outros dados.');
   return JSON.parse(old.result_json);
  }
  if(await db.prepare('SELECT request_id FROM online_commands WHERE game_id=? AND request_id=?').bind(id,command.requestId).first())throw new ApiError(409,'REQUEST_REUSED','Identificador utilizado em outro comando.');
  if(g.activeRequest)throw new ApiError(409,'LOCKED','Existe um lote em andamento.');
  if(g.stateVersion!==command.expectedVersion)throw new ApiError(409,'VERSION_CONFLICT','A partida mudou. Atualize os dados.');
  // Validate the requested subject before applying the unified contract rules.
  if((input.topic!=='operational'&&!topicsFor(input.targetType).includes(input.topic))||
     (input.targetType==='region'&&(input.topic==='operational'||input.operational)))throw new ApiError(422,'INVALID_TOPIC','Assunto não se aplica a este alvo.');
  if(!await targetExists(db,g,command.targetType,command.targetId,true))throw new ApiError(404,'NOT_FOUND','Alvo indisponível para análise.');
  if(contact&&!operational)throw new ApiError(422,'INVALID_PAYMENT','Contatos estão disponíveis para análises operacionais.');
  if(operational){
   const offer=db.planning?.o?.contracts.find((c:any)=>c.id===command.targetId)??await db.prepare('SELECT status,offered_turn,expires_turn,intel_json FROM online_contracts WHERE game_id=? AND id=?').bind(id,command.targetId).first();
   if(!offer||offer.status!=='available'||offer.expires_turn<=g.state.turn+operationalAnalysisTurns||JSON.parse(offer.intel_json).diplomacy?.restricted)throw new ApiError(422,'OFFER_UNAVAILABLE','A oferta precisa continuar disponível até a entrega do relatório.');
   const report=operationalReport(offer);
   if(report&&(unified||!report.stale))throw new ApiError(422,'ANALYSIS_CURRENT','Este contrato já tem um relatório operacional.');
  }
  if(i.jobs.some(j=>j.target_type===command.targetType&&j.target_id===command.targetId&&(operational?isOperationalAnalysis(j.id):j.topic===command.topic)))throw new ApiError(422,'ANALYSIS_PENDING','Já existe uma análise em andamento para este pedido.');
  if(contact&&!(await intelligenceContacts(db,g)).remaining)throw new ApiError(422,'NO_CONTACTS','Todas as vagas mensais de Inteligência da sede foram usadas.');
  const cost=scheduledCostCents??(contact?0:operational?config.operationalAnalysisCostCents:config.analysisCostCents);
  if(cost>0&&g.state.cashCents<cost)throw new ApiError(422,'INSUFFICIENT_CASH','Caixa insuficiente para contratar a análise.');
  const job={id:analysisJobId(command.requestId,operational,contact),target_type:command.targetType,target_id:command.targetId,topic:operational?'operational':command.topic,requested_turn:g.state.turn,due_turn:g.state.turn+(operational?operationalAnalysisTurns:config.analysisTurns),cost_cents:cost,status:'pending',completed_turn:null};
  i.jobs.push(job);
  const next={...g,state:{...g.state,cashCents:g.state.cashCents-cost},stateVersion:g.stateVersion+1};
  const response={...projection(next),analysisId:job.id,dueTurn:job.due_turn,costCents:cost,payment:contact?'contact':'cash'};
  if(await mutate(db,g,next,(guard,args)=>[
   ...intelligenceWrites(db,g,i,guard,args),
   ...(cost?[db.prepare(`INSERT INTO online_ledger SELECT ?,?,?,?,? WHERE ${guard}`).bind(id,job.id,'intelligence_analysis',g.state.turn,-cost,...args)]:[]),
   db.prepare(`INSERT INTO online_actions SELECT ?,?,?,? WHERE ${guard}`).bind(id,command.requestId,payload,JSON.stringify(response),...args),
  ]))return response;
 }
 throw new ApiError(409,'BUSY','Tente novamente com o mesmo comando.');
}
