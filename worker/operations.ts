import {securityCoverageFromIntel,coveredSecurityTurns,extraSecurityTurns} from '../packages/engine/security-coverage.ts';
import {returnCapacity,transportModeLabels,type ReturnObjective,type ReturnPlan} from '../packages/engine/return-transport.ts';
import {missionKitRequirements} from '../packages/engine/mission-kits.ts';
import {evaluateSurveyPreparation} from '../packages/engine/survey-recommendations.ts';
import {clientReturnVehicle,vehicleType,vehicleMaintenanceCost} from '../packages/engine/garage.ts';
import {operationStage} from '../packages/engine/operation-stages.ts';
import {readIntelligence,intelligenceWrites} from './intelligence.ts';
import {dossier,operationalReport,type Intelligence} from '../packages/engine/intelligence.ts';
import {readLogistics,logisticsWrites,equipmentPlan,logisticsView} from './logistics.ts';
import {itemType,interruptService,serviceCost,moduleCapacity,transportOperatorCapacity,type Logistics} from '../packages/engine/logistics.ts';
import {z} from 'zod';
import {countries,organizations} from '../packages/rules/index.ts';
import {type Database,type Statement,type Campaign,ApiError,mutate,getGame,projection} from './persistence.ts';
import {ensurePersonnel,readPersonnel,personnelWrites,directives,commandSchema} from './personnel.ts';
import {missionEligible,formationFamiliarity,type Personnel,type Digest} from '../packages/engine/personnel.ts';
import {config,contractDeadline,mobilizationTurns,offers,emptyOperations,liveStatuses,evacuationDecision,isEvacuationDecision,shockDecision,isShockDecision,type Operations} from '../packages/engine/operations.ts';
import {campaignDuration} from '../packages/rules/campaign-time.ts';
const id=z.string().min(1).max(180);
export const planSchema=z.object({squadId:id.nullable().optional(),memberIds:z.array(id).min(2).max(config.maxMembers),reinforcementIds:z.array(id).max(config.maxMembers).default([]),leaderId:id.optional(),deputyId:id.nullable().optional(),directives:directives.optional(),equipmentIds:z.array(id).max(12).default([]),vehicleId:id.nullable().optional()}).strict();
export const startSchema=planSchema.extend(commandSchema.shape).strict();
export const decisionSchema=commandSchema.extend({choice:z.enum(['proceed','safer','withdraw','wait_transport','complete_partial'])}).strict();
const clean=(rows:any[])=>rows.map(({game_id,...r})=>r);
export async function readOperations(db:Database,gameId:string):Promise<Operations>{
 if(db.planning)return db.planning.o;
 const rows=await db.batch([
  db.prepare("SELECT * FROM online_contracts WHERE game_id=? AND (expires_turn>(SELECT current_turn FROM online_games WHERE id=?) OR status IN ('accepted','active','rival_active') OR id IN (SELECT target_id FROM online_intel_analyses WHERE game_id=? AND target_type='contract' AND status='pending')) ORDER BY id").bind(gameId,gameId,gameId),
  db.prepare("SELECT * FROM online_missions WHERE game_id=? AND status IN ('active','awaiting_decision','returning') ORDER BY id").bind(gameId),
  db.prepare("SELECT a.* FROM online_mission_assignments a JOIN online_missions m ON m.game_id=a.game_id AND m.id=a.mission_id WHERE a.game_id=? AND m.status IN ('active','awaiting_decision','returning') ORDER BY a.mission_id,a.operator_id").bind(gameId),
  db.prepare("SELECT d.* FROM online_decisions d JOIN online_missions m ON m.game_id=d.game_id AND m.id=d.mission_id WHERE d.game_id=? AND m.status IN ('active','awaiting_decision','returning') ORDER BY d.id").bind(gameId),
 ]);return {contracts:clean(rows[0].results),missions:clean(rows[1].results),assignments:clean(rows[2].results),decisions:clean(rows[3].results)};
}
export function operationsWrites(db:Database,g:Campaign,o:Operations,guard:string,args:any[],reports:any[]=[]){
 function bulk(table:string,columns:string[],keys:string[],rows:any[],immutable=false){
  const updates=columns.filter(c=>!keys.includes(c)).map(c=>`${c}=excluded.${c}`).join(',');
  return db.prepare(`INSERT INTO ${table}(game_id,${columns.join(',')}) SELECT ?,${columns.map(c=>`json_extract(value,'$.${c}')`).join(',')} FROM json_each(?) WHERE ${guard} ON CONFLICT(game_id,${keys.join(',')}) DO ${immutable?'NOTHING':'UPDATE SET '+updates}`).bind(g.id,JSON.stringify(rows),...args);
 }
 return [
  bulk('online_contracts',['id','type','title','region_id','client_id','source','origin_event_id','offered_turn','expires_turn','difficulty','risk','intel_json','reward_cents','minimum_operators','status'],['id'],o.contracts),
  bulk('online_missions',['id','contract_id','squad_id','leader_id','deputy_id','directives_json','status','started_turn','ended_turn','stage_index','stage_due_turn','delays','success_points','completed_stages','advance_cents','paid_cents','return_plan_json'],['id'],o.missions),
  bulk('online_mission_assignments',['mission_id','operator_id','assignment_type','role','snapshot_json'],['mission_id','operator_id'],o.assignments,true),
  bulk('online_decisions',['id','mission_id','stage_index','created_turn','expires_turn','fallback_action','chosen_action','resolved_turn','status'],['id'],o.decisions),
  bulk('online_mission_reports',['id','mission_id','turn','summary_json','audit_json'],['id'],reports,true),
 ];
}
export async function ensureOperations(db:Database,id:string,owner:string,digest:Digest){
 await ensurePersonnel(db,id,owner,digest);
 for(let i=0;i<30;i++){
  const g=await getGame(db,id,owner);if(g.operationsVersion!==config.version)throw new ApiError(422,'OPERATIONS_RULES_MISMATCH','Regras de operações indisponíveis.');
  if(g.operationsInitialized)return;
  if(g.activeRequest)throw new ApiError(409,'LOCKED','Conclua o lote antes de abrir os contratos.');
  const o=emptyOperations();o.contracts=await offers(g.seed,Math.floor(g.state.turn/config.contractRefreshTurns),digest,g.difficultyProfile);
  if(await mutate(db,g,{...g,operationsInitialized:true},(guard,args)=>operationsWrites(db,g,o,guard,args)))return;
 }throw new ApiError(409,'BUSY','Tente novamente.');
}
const assert=(condition:unknown,code:string,message:string)=>{if(!condition)throw new ApiError(422,code,message)};
export const contractViewSelect=`SELECT c.*,
 CASE WHEN c.status IN ('rival_active','rival_completed','rival_failed') THEN (
  SELECT j.rival_id FROM online_world_rival_jobs j
  WHERE j.game_id=c.game_id AND j.contract_id=c.id
  ORDER BY j.started_turn DESC,j.id DESC LIMIT 1
 ) END AS rival_id
 FROM online_contracts c`;
export const contractBoardFilter=`AND (
 c.expires_turn>(SELECT current_turn FROM online_games WHERE id=c.game_id)
 OR c.status IN ('accepted','active','rival_active')
 OR json_extract(c.intel_json,'$.operationalReport.collectedTurn') IS NOT NULL
 OR EXISTS(
  SELECT 1 FROM online_intel_analyses a
  WHERE a.game_id=c.game_id AND a.target_type='contract' AND a.target_id=c.id AND a.status='completed'
 )
) ORDER BY c.offered_turn DESC,c.id LIMIT 50`;
export function contractProjection(c:any,logisticsEnabled=false,knowledge?:any){const intel=JSON.parse(c.intel_json);const country=countries.find(x=>c.region_id===x.id);const regionName=country?.name??c.region_id;const rival=organizations.find(x=>x.id===c.rival_id);const update=intel.offerUpdate;const report=operationalReport(c);const latestAnalysis=knowledge?.topics?.risk?.sources?.filter((source:any)=>source.source==='analysis').sort((a:any,b:any)=>b.collectedTurn-a.collectedTurn)[0];return {operationalReport:report,offerUpdate:update?{...update,analysisOutdated:report?.estimates?report.stale:!!latestAnalysis&&latestAnalysis.collectedTurn<=update.turn}:null,diplomacy:intel.diplomacy??null,rival:rival?{id:rival.id,name:rival.name}:null,previousRewardCents:intel.previousRewardCents??null,countryName:country?.name??'',regionName,clientName:organizations.find(x=>x.id===c.client_id)?.name??c.client_id,id:c.id,type:c.type,title:c.title,briefing:intel.narrative?.briefing??null,objective:intel.narrative?.objective??null,returnObjective:intel.returnObjective??null,context:intel.narrative?.context??null,catalogVersion:intel.narrative?.catalogVersion??null,regionId:c.region_id,clientId:c.client_id,source:c.source,originEventId:c.origin_event_id,status:c.status,expiresTurn:c.expires_turn,acceptedTurn:intel.acceptedTurn??null,mobilizationDueTurn:c.status==='accepted'?contractDeadline(c):null,mobilizationTurns,rewardCents:c.reward_cents,advanceCents:Math.round(c.reward_cents*config.advanceRate),minimumOperators:c.minimum_operators,securityCoverage:intel.securityCoverage??null,mobilizationPerOperatorCents:config.mobilizationPerOperatorCents,requiredEquipment:missionKitRequirements(c.type,intel.returnObjective).required,recommendedEquipment:missionKitRequirements(c.type,intel.returnObjective).recommended,stages:config.stages,intelligence:knowledge??null,estimatedDifficulty:knowledge?(knowledge.topics.difficulty.estimate??{min:0,max:100}):intel.estimatedDifficulty,estimatedRisk:knowledge?(knowledge.topics.risk.estimate??{min:0,max:100}):intel.estimatedRisk,confidence:knowledge?knowledge.topics.risk.confidence:intel.confidence,intelSource:knowledge?knowledge.topics.risk.sourceName:intel.source,collectedTurn:knowledge?knowledge.topics.risk.collectedTurn:intel.collectedTurn};}
const standardDecision={
 title:'Autorizar a próxima etapa?',
 description:'A equipe reportou uma situação excepcional.',
 options:[
  {id:'proceed',label:'Prosseguir',consequence:'Mantém as diretrizes e a exposição atual.'},
  {id:'safer',label:'Reduzir exposição',consequence:'Abordagem cautelosa, com menor capacidade ofensiva.'},
  {id:'withdraw',label:'Retirar equipe',consequence:`Retorno em ${campaignDuration(1)}, devolução do adiantamento e perda de reputação.`},
 ],
};
export function decisionProjection(d:any,returnPlan?:ReturnPlan){
 const context=isEvacuationDecision(d)?evacuationDecision:isShockDecision(d)?shockDecision:standardDecision;
 const clientDelay=isEvacuationDecision(d)&&d.stage_index===config.stages.length-1;
 const arrived=returnPlan?.passengersArrived;
 const objective=returnPlan?.objective;
 const progress=arrived!==undefined&&objective?.kind==='passengers'
  ? arrived+' de '+objective.people+' pessoas já chegaram ao destino.'
  : 'Parte do grupo já chegou ao destino.';
 const options=context.options.map(option=>{
  if(option.id==='wait_transport')return {...option,label:`Aguardar mais ${campaignDuration(1)}`,consequence:`A equipe continua reservada por mais ${campaignDuration(1)}. A missão pode atingir o pagamento integral.`};
  if(option.id==='complete_partial'&&clientDelay)return {...option,consequence:'O grupo já evacuado é entregue e o pagamento tem como limite a proporção de pessoas que chegaram.'};
  if(option.id==='complete_partial')return {...option,consequence:'A missão termina quando a ordem é aplicada, com pagamento proporcional. A disponibilidade segue as condições dos operadores.'};
  return option;
 });
 return {
  id:d.id,missionId:d.mission_id,stageIndex:d.stage_index,createdTurn:d.created_turn,expiresTurn:d.expires_turn,
  fallbackAction:d.fallback_action,chosenAction:d.chosen_action,resolvedTurn:d.resolved_turn,status:d.status,...context,description:clientDelay?progress+' O transporte do cliente para as pessoas restantes atrasou.':context.description,options,
 };
}
export function missionProjection(m:any,assignments:any[]=[]){const stage=operationStage(m.contract_type,m.stage_index);const coverage=securityCoverageFromIntel(m.contract_intel_json);return {id:m.id,contractTitle:m.contract_title??null,contractType:m.contract_type??null,contractId:m.contract_id,returnPlan:m.return_plan_json?JSON.parse(m.return_plan_json):null,regionId:m.contract_region_id??null,squadId:m.squad_id,leaderId:m.leader_id,deputyId:m.deputy_id,status:m.status,startedTurn:m.started_turn,endedTurn:m.ended_turn,stageIndex:m.stage_index,stageName:stage?.name??config.stages[m.stage_index]??'Finalizada',stageDescription:stage?.description??null,stageDueTurn:m.stage_due_turn,totalStages:config.stages.length+extraSecurityTurns(coverage),securityCoverage:coverage?{...coverage,completed:coveredSecurityTurns(coverage,m.completed_stages)}:null,completedStages:m.completed_stages,directives:JSON.parse(m.directives_json),advanceCents:m.advance_cents,paidCents:m.paid_cents,crew:assignments.filter(a=>a.mission_id===m.id).map(a=>({operatorId:a.operator_id,name:JSON.parse(a.snapshot_json).name,assignmentType:a.assignment_type,role:a.role}))};}
export function validatePlan(g:Campaign,p:Personnel,o:Operations,c:any,command:any,logistics?:Logistics,intelligence?:Intelligence){
 assert(c?.status==='accepted','CONTRACT_NOT_ACCEPTED','Aceite o contrato antes de iniciar ou planejar.');assert(contractDeadline(c)>g.state.turn,'CONTRACT_EXPIRED','O prazo de mobilização terminou.');
 // Temporary adapter for the existing squad-based UI. A dynamic formation has no squad.
 const squad=command.squadId?p.squads.find(s=>s.id===command.squadId):undefined;
 if(command.squadId)assert(squad&&!JSON.parse(squad.directives_json).disbanded,'SQUAD_NOT_FOUND','Equipe não encontrada.');
 const ids=[...command.memberIds,...(command.reinforcementIds??[])];assert(new Set(ids).size===ids.length,'DUPLICATE_OPERATOR','Não repita operadores na formação.');assert(ids.length<=config.maxMembers,'FORMATION_TOO_LARGE','Formação acima do limite.');
 assert(ids.length>=c.minimum_operators,'FORMATION_TOO_SMALL','Formação insuficiente para o contrato.');assert(o.missions.filter(m=>liveStatuses.includes(m.status)).length<(logistics?moduleCapacity(logistics,'operations'):config.capacity),'OPERATIONS_CAPACITY','Não há vaga de operação simultânea.');
 const crew=ids.map((id:string)=>{const op=p.operators.find(o=>o.id===id);assert(op&&missionEligible(p,op,g.state.turn,logistics?.activities),'OPERATOR_UNAVAILABLE','Um operador está sem vínculo, inapto ou reservado.');return op;});
 const apt=(id:string)=>ids.includes(id)&&crew.some((op:any)=>op.id===id);
 const leader=command.leaderId??(apt(squad?.leader_id)?squad.leader_id:apt(squad?.deputy_id)?squad.deputy_id:null);assert(leader&&apt(leader),'INVALID_LEADER','Selecione um líder apto presente na formação.');
 const deputy=command.deputyId===undefined?(apt(squad?.deputy_id)&&squad.deputy_id!==leader?squad.deputy_id:null):command.deputyId;assert(!deputy||(apt(deputy)&&deputy!==leader),'INVALID_DEPUTY','Substituto deve estar presente e ser diferente do líder.');
 const cost=ids.length*config.mobilizationPerOperatorCents;assert(g.state.cashCents>=cost,'INSUFFICIENT_CASH','Caixa insuficiente para mobilização.');
 assert(!command.vehicleId||logistics,'VEHICLE_UNAVAILABLE','Veículo indisponível para a missão.');
 const objective:ReturnObjective|null=JSON.parse(c.intel_json).returnObjective??null;
 assert(!objective||logistics,'RETURN_LOGISTICS_REQUIRED','Abra a Sede para preparar os kits e o transporte de retorno.');
 const equipment=logistics?equipmentPlan(logistics,c.type,command.equipmentIds??[],command.vehicleId,objective):null;
 const clientVehicle=clientReturnVehicle(objective);
 const operatorCapacity=transportOperatorCapacity(equipment?.vehicle?.catalog_id??clientVehicle?.id);
 if(equipment?.vehicle){
  assert(ids.length<=operatorCapacity,'TRANSPORT_CAPACITY','O veículo selecionado comporta até '+operatorCapacity+' operadores.');
 }
 let returnPlan:ReturnPlan|null=null;
 if(objective&&equipment){
  const vehicle=equipment.vehicle;
  const transport=vehicle?vehicleType(vehicle.catalog_id)!.type:clientVehicle?.type??'foot';
  const capacity=returnCapacity(objective,transport,ids.length,equipment.load,operatorCapacity,equipment.loadCapacity);
  if(objective.kind==='cargo'&&objective.escortCarrier){
   assert(capacity.compatible,'ESCORT_TRANSPORT_REQUIRED','A escolta exige um meio de transporte admitido: '+objective.modes.map(mode=>transportModeLabels[mode]).join(', ')+'.');
   assert(capacity.load.free>=0,'DEPARTURE_LOAD','A partida exige '+(capacity.load.used+capacity.load.reserved)+' unidades de carga. O limite é '+capacity.load.limit+'.');
  }
  else{
   const access=objective.kind==='survey'?'O levantamento exige acesso por: ':'Use um meio de transporte admitido para o retorno: ';
   assert(capacity.compatible,objective.kind==='survey'?'SURVEY_ACCESS_REQUIRED':'RETURN_TRANSPORT_REQUIRED',access+objective.modes.map(mode=>transportModeLabels[mode]).join(', ')+'.');
   assert(capacity.load.free>=0,'RETURN_LOAD','O retorno exige '+(capacity.load.used+capacity.load.reserved)+' unidades de carga. O limite é '+capacity.load.limit+'.');
  }
  assert(capacity.seats.free>=0,'RETURN_SEATS','O retorno exige '+(capacity.seats.used+capacity.seats.reserved)+' lugares. O limite é '+capacity.seats.limit+'.');
  returnPlan={objective,vehicleId:vehicle?.id??null,transport,capacity};
 }
 const coverage=securityCoverageFromIntel(c.intel_json);
 const knowledge=intelligence?dossier(intelligence,'contract',c.id,g.state.turn):null;
 const surveyPreparation=objective?.kind==='survey'?evaluateSurveyPreparation(objective,crew.map(op=>({...JSON.parse(op.profile_json),id:op.id})),(equipment?.kits??[]).map(kit=>({...itemType(kit),id:kit.id}))):null;
 return {intelligence:knowledge,intelligenceAdvice:knowledge?(knowledge.topics.risk.stale||knowledge.topics.risk.conflicting?'Informação obsoleta ou conflitante: considere análise, reconhecimento e diretrizes cautelosas.':knowledge.topics.risk.estimate?.max>60?'Exposição estimada elevada: revise especialistas, kits e política de retirada.':'Compare as fontes e a validade antes de enviar a equipe.'):'',surveyPreparation,equipmentIds:equipment?.kits.map(k=>k.id)??[],vehicleId:equipment?.vehicle?.id??null,load:equipment?.load??0,loadCapacity:equipment?.loadCapacity??0,operatorCapacity,squadId:squad?.id??null,leaderId:leader,deputyId:deputy??null,directives:command.directives??(squad?directives.parse(JSON.parse(squad.directives_json)):{posture:"balanced",priority:"team_safety",riskTolerance:"medium",withdrawalPolicy:"normal"}),operatorIds:ids,familiarity:Math.round(formationFamiliarity(p,ids)),mobilizationCents:cost,advanceCents:Math.round(c.reward_cents*config.advanceRate),maxTurns:config.maxMissionTurns+extraSecurityTurns(coverage),securityCoverage:coverage,cashBeforeCents:g.state.cashCents,cashAfterCents:g.state.cashCents-cost+Math.round(c.reward_cents*config.advanceRate),requiredEquipment:equipment?.requiredEquipment??[],returnPlan};
}
export async function operationAction(db:Database,id:string,owner:string,kind:string,target:string,command:any,digest:Digest){
 await ensureOperations(db,id,owner,digest);const payload=JSON.stringify({kind,target,command});
 for(let i=0;i<30;i++){
  const {g,p}=await readPersonnel(db,id,owner),o=await readOperations(db,id),logistics=g.logisticsInitialized?await readLogistics(db,id):undefined,intelligence=g.intelligenceInitialized?await readIntelligence(db,g):undefined;
  const old=await db.prepare('SELECT * FROM online_actions WHERE game_id=? AND request_id=?').bind(id,command.requestId).first();
  if(old){if(old.payload_json!==payload)throw new ApiError(409,'REQUEST_REUSED','Identificador reutilizado com outros dados.');return JSON.parse(old.result_json);}
  if(await db.prepare('SELECT request_id FROM online_commands WHERE game_id=? AND request_id=?').bind(id,command.requestId).first())throw new ApiError(409,'REQUEST_REUSED','Identificador utilizado em outro comando.');
  if(g.activeRequest)throw new ApiError(409,'LOCKED','Existe um lote em processamento.');if(command.expectedVersion!==g.stateVersion)throw new ApiError(409,'VERSION_CONFLICT','A partida mudou. Atualize os dados.');
  const next={...g,state:{...g.state},stateVersion:g.stateVersion+1},ledger:any[]=[],history:any[]=[];let missionId:string|undefined;
  if(['accept','cancel','start'].includes(kind)){
   const c=o.contracts.find(c=>c.id===target);assert(c,'CONTRACT_NOT_FOUND','Contrato não encontrado ou expirado.');
   if(kind==='accept'){assert(c.status==='available'&&c.expires_turn>g.state.turn,'CONTRACT_UNAVAILABLE','Oferta indisponível.');assert(!JSON.parse(c.intel_json).diplomacy?.restricted,'DIPLOMATIC_RESTRICTION','O cliente governamental restringiu este contrato a companhias de outras origens.');c.status='accepted';c.intel_json=JSON.stringify({...JSON.parse(c.intel_json),acceptedTurn:g.state.turn,mobilizationDueTurn:g.state.turn+mobilizationTurns});}
   if(kind==='cancel'){assert(c.status==='accepted','NOT_CANCELLABLE','Somente contratos aceitos e não iniciados podem ser cancelados.');c.status='cancelled';}
   if(kind==='start'){
    const plan=validatePlan(g,p,o,c,command,logistics,intelligence);missionId='mission-'+command.requestId;
    // Only mutate after the complete plan is validated. Replaying pending orders uses the same path.
    const interrupted=new Set(plan.operatorIds);
    for(const activity of logistics?.activities??[])if(interrupted.has(activity.operator_id)&&activity.status==='active')activity.status='cancelled';
    p.reservations=p.reservations.filter(r=>!interrupted.has(r.operator_id)||r.kind==='mission');
    if(logistics){
     const resources=[...logistics.equipment.filter(k=>plan.equipmentIds.includes(k.id)).map(item=>({item,vehicle:false})),
      ...logistics.vehicles.filter(v=>v.id===plan.vehicleId).map(item=>({item,vehicle:true}))];
     for(const {item,vehicle} of resources){
      const quote=item.status==='maintenance'?(vehicle?vehicleMaintenanceCost(item):serviceCost(item,item.task)):0;
      const refund=interruptService(item,g.state.turn,quote);
      if(refund){next.state.cashCents+=refund;ledger.push({sourceId:'mission:'+missionId+':service-refund:'+item.id,entryType:'service_refund',turn:g.state.turn,amountCents:refund});}
     }
    }
    o.missions.push({id:missionId,contract_id:c.id,squad_id:plan.squadId,leader_id:plan.leaderId,deputy_id:plan.deputyId,directives_json:JSON.stringify(plan.directives),status:'active',started_turn:g.state.turn,ended_turn:null,stage_index:0,stage_due_turn:g.state.turn+1,delays:0,success_points:0,completed_stages:0,advance_cents:plan.advanceCents,paid_cents:plan.advanceCents,return_plan_json:plan.returnPlan?JSON.stringify(plan.returnPlan):null});
    for(const operatorId of plan.operatorIds){const op=p.operators.find(o=>o.id===operatorId);o.assignments.push({mission_id:missionId,operator_id:operatorId,assignment_type:'member',role:operatorId===plan.leaderId?'leader':operatorId===plan.deputyId?'deputy':'member',snapshot_json:JSON.stringify({...JSON.parse(op.profile_json),health:op.health,fatigue:op.fatigue,morale:op.morale,loyalty:op.loyalty})});p.reservations.push({operator_id:operatorId,kind:'mission',source_id:missionId,start_turn:g.state.turn,end_turn:g.state.turn+plan.maxTurns});}
    if(logistics)for(const kitId of plan.equipmentIds){const k=logistics.equipment.find(k=>k.id===kitId)!;logistics.assignments.push({mission_id:missionId,equipment_id:k.id,snapshot_json:JSON.stringify({catalogId:k.catalog_id,condition:k.condition,supplies:k.supplies}),status:'assigned',returned_turn:null});k.status='reserved';k.mission_id=missionId;}
    const vehicle=logistics?.vehicles.find(item=>item.id===plan.vehicleId);
    if(vehicle)vehicle.mission_id=missionId;
    if(intelligence)intelligence.snapshots.push({mission_id:missionId,snapshot_json:JSON.stringify({collectedTurn:g.state.turn,contract:plan.intelligence,region:dossier(intelligence,'region',c.region_id,g.state.turn)})});
    c.status='active';next.state.cashCents+=plan.advanceCents-plan.mobilizationCents;
    ledger.push({sourceId:'mission:'+missionId+':mobilization',entryType:'mission_mobilization',turn:g.state.turn,amountCents:-plan.mobilizationCents},{sourceId:'mission:'+missionId+':advance',entryType:'mission_advance',turn:g.state.turn,amountCents:plan.advanceCents});
   }
  }else if(kind==='withdraw'){
   const m=o.missions.find(m=>m.id===target);assert(m&&['active','awaiting_decision'].includes(m.status),'NOT_WITHDRAWABLE','Missão não pode ser retirada neste estado.');m.status='returning';m.stage_due_turn=g.state.turn+1;missionId=m.id;
   for(const d of o.decisions.filter(d=>d.mission_id===m.id&&d.status==='pending')){d.status='cancelled';d.chosen_action='withdraw';d.resolved_turn=g.state.turn;}
  }else if(kind==='decision'){
   const d=o.decisions.find(d=>d.id===target);assert(d&&d.status==='pending'&&d.expires_turn>g.state.turn,'DECISION_UNAVAILABLE','Decisão resolvida ou vencida.');
   assert(decisionProjection(d).options.some(option=>option.id===command.choice),'INVALID_DECISION_CHOICE','Esta ação não está disponível para esta decisão.');
   d.status='resolved';d.chosen_action=command.choice;d.resolved_turn=g.state.turn;const m=o.missions.find(m=>m.id===d.mission_id)!;m.status=command.choice==='withdraw'?'returning':'active';m.stage_due_turn=g.state.turn+(command.choice==='wait_transport'?2:1);missionId=m.id;
  }
  const response={...projection(next),action:kind,contractId:['accept','cancel','start'].includes(kind)?target:undefined,missionId,decisionId:kind==='decision'?target:undefined};
  history.push({id:'action:'+command.requestId,turn:g.state.turn,event_type:'operation_'+kind,title:'Comando de operação confirmado',data_json:JSON.stringify({kind,target,missionId})});
  if(await mutate(db,g,next,(guard,args)=>[...personnelWrites(db,g,p,guard,args,ledger,history),...operationsWrites(db,g,o,guard,args),...(logistics?logisticsWrites(db,g,logistics,guard,args):[]),...(intelligence?intelligenceWrites(db,g,intelligence,guard,args):[]),db.prepare(`INSERT INTO online_actions SELECT ?,?,?,? WHERE ${guard}`).bind(id,command.requestId,payload,JSON.stringify(response),...args)]))return response;
 }throw new ApiError(409,'BUSY','Tente novamente com o mesmo comando.');
}
export async function operationsView(db:Database,g:Campaign){
 const recentMissions='SELECT id FROM online_missions WHERE game_id=? ORDER BY started_turn DESC,rowid DESC LIMIT 30';
 const rows=await db.batch([
  db.prepare(`${contractViewSelect} WHERE c.game_id=? ${contractBoardFilter}`).bind(g.id),
  db.prepare('SELECT m.*,c.title AS contract_title,c.type AS contract_type,c.region_id AS contract_region_id,c.intel_json AS contract_intel_json FROM online_missions m LEFT JOIN online_contracts c ON c.game_id=m.game_id AND c.id=m.contract_id WHERE m.game_id=? ORDER BY m.started_turn DESC,m.rowid DESC LIMIT 30').bind(g.id),
  db.prepare("SELECT * FROM online_decisions WHERE game_id=? AND status='pending' ORDER BY expires_turn,id LIMIT 30").bind(g.id),
  db.prepare(`SELECT a.* FROM online_mission_assignments a WHERE a.game_id=? AND a.mission_id IN(${recentMissions}) ORDER BY operator_id`).bind(g.id,g.id),
  db.prepare(`WITH recent_reports AS (
   SELECT id,mission_id,turn,summary_json,
    CAST(substr(id,length(mission_id)+length(CAST(turn AS TEXT))+3) AS INTEGER) AS report_order,
    DENSE_RANK() OVER (PARTITION BY mission_id ORDER BY turn DESC) AS turn_rank
   FROM online_mission_reports WHERE game_id=? AND mission_id IN(${recentMissions})
  )
  SELECT id,mission_id,turn,summary_json FROM recent_reports
  WHERE turn_rank<=2 ORDER BY turn DESC,report_order DESC`).bind(g.id,g.id),
 ]);
 const updatesByMission=new Map<string,any[]>();
 for(const row of rows[4].results){
  const updates=updatesByMission.get(row.mission_id)??[];
  updates.push({id:row.id,turn:row.turn,...JSON.parse(row.summary_json)});
  updatesByMission.set(row.mission_id,updates);
 }
 const missions=rows[1].results.map(m=>({...missionProjection(m,rows[3].results),recentReports:updatesByMission.get(m.id)??[]}));
 const logistics=g.logisticsInitialized?await readLogistics(db,g.id):undefined,intelligence=g.intelligenceInitialized?await readIntelligence(db,g,rows[0].results.map(c=>c.id)):undefined;const logisticsData=logistics?logisticsView(g,logistics):null;
 return {logistics:logisticsData,stateVersion:g.stateVersion,currentTurn:g.state.turn,capacity:logistics?moduleCapacity(logistics,'operations'):config.capacity,contracts:rows[0].results.map(c=>contractProjection(c,!!logistics,intelligence?dossier(intelligence,'contract',c.id,g.state.turn):undefined)),missions,decisions:rows[2].results.map(d=>decisionProjection(d,missions.find(m=>m.id===d.mission_id)?.returnPlan)),logisticsNote:logistics?'Selecione kits obrigatórios, em condição e suprimentos suficientes. Reserva somente ao iniciar.':'Abra Sede e logística para ativar equipamentos e infraestrutura nesta campanha.'};
}
