import {securityCoverageOffer,securityCoverageFromIntel,coveredSecurityTurns,extraSecurityTurns} from './security-coverage.ts';
import {contractReturnScope,type ReturnPlan} from './return-transport.ts';
import {operationStage} from './operation-stages.ts';
import {catalog,contractContent,reportNarrative} from './content.ts';
import {NORMAL_V1,reward,probability,type DifficultyProfile} from './difficulty.ts';
import {perceivedRisk,type Intelligence} from './intelligence.ts';
import {useMissionVehicle} from './garage.ts';
import {specialtyEffects} from './specialties.ts';
import {stageEquipment,returnEquipment,type Logistics} from './logistics.ts';
import config from '../rules/operations.json' with {type:'json'};
import {countries,organizations} from '../rules/index.ts';
import {availability,employment,injurySeverity,shockTurnsRemaining,type Personnel,type Digest} from './personnel.ts';
export {config};
// Acceptance starts a separate mobilization window. Older saves retain their deadline.
export const mobilizationTurns=config.mobilizationTurns;
export const contractRefreshTurns=config.contractRefreshTurns;
export function contractDeadline(c:any){return c.status==='accepted'?(JSON.parse(c.intel_json).mobilizationDueTurn??c.expires_turn):c.expires_turn;}
export interface Operations {contracts:any[];missions:any[];assignments:any[];decisions:any[]}
export const liveStatuses=['active','awaiting_decision','returning'];
export const emptyOperations=():Operations=>({contracts:[],missions:[],assignments:[],decisions:[]});
const clamp=(v:number)=>Math.max(0,Math.min(100,v));
const operationMinimumSuccess=(stageCount:number)=>Math.ceil(config.minimumSuccessPoints*stageCount/config.stages.length);
export const evacuationDecision={
 title:'Atraso no transporte',
 description:'Parte da evacuação foi concluída. O transporte para concluir o restante sofreu atraso.',
 options:[
  {id:'wait_transport',label:'Aguardar mais 1 dia',consequence:'A equipe continua reservada por mais 1 dia. A missão pode atingir o pagamento integral.'},
  {id:'complete_partial',label:'Encerrar com sucesso parcial',consequence:'A missão termina no dia em que a ordem é aplicada, com pagamento proporcional. A disponibilidade segue as condições dos operadores.'},
 ],
};
export const shockDecision={
 title:'Equipe abalada',
 description:'Uma parte da equipe está abalada após um ferimento grave. Decida se a equipe continua com cautela ou inicia a retirada.',
 options:[
  {id:'safer',label:'Continuar com cautela',consequence:'A equipe reduz a exposição e segue com o desempenho afetado pelo abalo.'},
  {id:'withdraw',label:'Retirar a equipe',consequence:'A equipe retorna e encerra a operação.'},
 ],
};
export const isShockDecision=(decision:any)=>decision?.id?.startsWith('shock-decision-');
export function isEvacuationDecision(decision:any){return decision?.fallback_action==='complete_partial';}
export async function offers(seed:string,week:number,digest:Digest,difficultyProfile:DifficultyProfile=NORMAL_V1){return Promise.all(config.templates.map(async(t,i)=>{
 const h=await digest([seed,config.version,'offers',week,t.type]);const n=(o:number,m:number)=>parseInt(h.slice(o,o+4),16)%m;
 const scope=contractReturnScope(t.type,week);
 const security=securityCoverageOffer(t.type,week);
 const country=countries[n(0,countries.length)],difficulty=clamp(t.baseDifficulty+n(4,11)+(scope?.difficulty??0)),risk=t.baseRisk+n(8,11);
 const content=contractContent(t.type,'contract-'+h.slice(0,24),country.name,organizations.find(o=>o.id==='gov-'+country.id)!.name,'commercial',scope?.objective);
 const estimate=(v:number,offset:number)=>{const center=clamp(v+n(offset,15)-7);return {min:Math.max(1,center-12),max:Math.min(100,center+12)}};
 return {id:'contract-'+h.slice(0,24),type:t.type,title:content.title,region_id:country.id,client_id:'gov-'+country.id,source:'commercial',origin_event_id:null,offered_turn:week*contractRefreshTurns,expires_turn:(week+1)*contractRefreshTurns,difficulty,risk,intel_json:JSON.stringify({estimatedDifficulty:estimate(difficulty,16),estimatedRisk:estimate(risk,20),confidence:45,source:'Contratante',collectedTurn:week*contractRefreshTurns,narrative:content,returnObjective:scope?.objective,securityCoverage:security?.coverage}),reward_cents:reward(t.rewardCents+n(24,1001)*100+(scope?.premiumCents??0)+(security?.premiumCents??0),difficultyProfile),minimum_operators:security?.coverage.minimumOperators??2,status:'available'};
}));}
export function opsCanonical(o:Operations){const current={...o,missions:o.missions.filter(m=>liveStatuses.includes(m.status))};return Object.fromEntries(Object.entries(current).map(([k,rows])=>[k,[...rows].sort((a:any,b:any)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'))]));}
export async function operationsTurn(original:Operations,personnel:Personnel,turn:number,cash:number,reputation:number,seed:string,digest:Digest,logistics?:Logistics,intelligence?:Intelligence,difficultyProfile:DifficultyProfile=NORMAL_V1){
 const o:Operations=structuredClone(original),p:Personnel=structuredClone(personnel),ledger:any[]=[],reports:any[]=[],events:any[]=[],history:any[]=[];let critical=false;
 const event=(type:string,title:string,description:string,important=false)=>events.push({type,title,description,important});
 const report=(m:any,outcome:string,title:string,description:string,audit:any={},extra:any={})=>reports.push({id:m.id+':'+turn+':'+reports.length,mission_id:m.id,turn,summary_json:JSON.stringify({catalogVersion:catalog.version,outcome,title,description,stageIndex:m.stage_index,...extra}),audit_json:JSON.stringify(audit)});
 function finish(m:any,status:string,earlyPartial=false,returnFailure?:string,passengersReturned?:number){
  const returnPlan:ReturnPlan|null=m.return_plan_json?JSON.parse(m.return_plan_json):null;
  if(logistics){
   returnEquipment(logistics,m.id,turn);
   const vehicle=logistics.vehicles.find(item=>item.mission_id===m.id);
   if(vehicle)vehicle.mission_id=null;
  }
  const c=o.contracts.find(c=>c.id===m.contract_id);m.status=status;m.ended_turn=turn;c.status=status==='completed'?'completed':status==='withdrawn'?'withdrawn':'failed';
  const coverage=securityCoverageFromIntel(c.intel_json);
  const totalStages=config.stages.length+extraSecurityTurns(coverage);
  const coverageResult=coverage?{required:coverage.turns,completed:coveredSecurityTurns(coverage,m.completed_stages)}:undefined;
  let payment=0,delta=config.failureReputation;
  if(status==='completed'){
   const score=m.success_points/(totalStages*2);
   const factor=passengersReturned!==undefined&&returnPlan?.objective.kind==='passengers'
    ? Math.min(score,passengersReturned/returnPlan.objective.people)
    : Math.max(config.minimumCompletionFactor,Math.min(earlyPartial?config.evacuationPartialMaximum:1,score));
   const surveyFactor=returnPlan?.objective.kind==='survey'
    ? (returnPlan.surveyedSites??0)/returnPlan.objective.sites
    : 1;
   const total=Math.round(c.reward_cents*Math.min(factor,surveyFactor));payment=total-m.advance_cents;m.paid_cents=total;delta=config.successReputation;
   ledger.push({sourceId:'mission:'+m.id+':completion',entryType:'mission_completion',turn,amountCents:payment});
  }else {payment=-m.advance_cents;m.paid_cents=0;if(payment)ledger.push({sourceId:'mission:'+m.id+':refund',entryType:'advance_refund',turn,amountCents:payment});}
  cash+=payment;
  const previousReputation=reputation;
  reputation=clamp(reputation+delta);
  const crew=o.assignments.filter(a=>a.mission_id===m.id);const ids=crew.map(a=>a.operator_id).sort();
  p.reservations=p.reservations.filter(r=>!(r.kind==='mission'&&r.source_id===m.id));
  for(const d of o.decisions.filter(d=>d.mission_id===m.id&&d.status==='pending')){d.status='cancelled';d.resolved_turn=turn;}
  const promotions:{operatorId:string;name:string;level:number}[]=[];
  const progression:{operatorId:string;name:string;xpGained:number;level:number;xp:number}[]=[];
  for(const id of ids){
   const op=p.operators.find(o=>o.id===id);if(!op)continue;
   const profile=JSON.parse(op.profile_json);
   const previousLevel=profile.level;
   if(profile.level<config.maximumLevel){
    if(status==='completed')profile.xp+=config.xpCompletion;
    while(profile.level<config.maximumLevel&&profile.xp>=config.xpToNextLevel[profile.level-1]){
     profile.xp-=config.xpToNextLevel[profile.level-1];
     profile.level++;
     for(const key of Object.keys(profile.attributes))profile.attributes[key]=clamp(profile.attributes[key]+config.levelAttributeGain);
    }
    op.profile_json=JSON.stringify(profile);
   }
   if(profile.level>previousLevel)promotions.push({operatorId:id,name:profile.name,level:profile.level});
   const initial=crew.find(a=>a.operator_id===id);
   const start=initial?JSON.parse(initial.snapshot_json):null;
   if(Number.isInteger(start?.level)&&Number.isFinite(start?.xp)){
    const spent=config.xpToNextLevel.slice(start.level-1,profile.level-1).reduce((total,threshold)=>total+threshold,0);
    progression.push({operatorId:id,name:profile.name,xpGained:Math.max(0,profile.xp+spent-start.xp),level:profile.level,xp:profile.xp});
   }
   history.push({id:'mission:'+m.id+':'+id,turn,event_type:'mission_'+status,title:'Missão '+(status==='completed'?'concluída':status==='withdrawn'?'retirada':'fracassada'),data_json:JSON.stringify({operatorId:id,missionId:m.id})});
  }
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){let f=p.familiarity.find(f=>f.operator_low===ids[i]&&f.operator_high===ids[j]);if(!f){f={operator_low:ids[i],operator_high:ids[j],score:0};p.familiarity.push(f);}f.score=clamp(f.score+config.missionFamiliarity);}
  const transportDecision=o.decisions.find(d=>d.mission_id===m.id&&isEvacuationDecision(d)&&d.status==='resolved');
  const evacuationChoice=transportDecision?{
   label:evacuationDecision.options.find(option=>option.id===transportDecision.chosen_action)?.label,
   turn:transportDecision.resolved_turn,
   automatic:transportDecision.resolved_turn>=transportDecision.expires_turn,
  }:undefined;
  const crewAtReturn=p.operators.filter(op=>ids.includes(op.id)).map(op=>({
   operatorId:op.id,name:JSON.parse(op.profile_json).name,availability:availability(p,op,turn),
   health:op.health,injurySeverity:injurySeverity(op.health),fatigue:op.fatigue,morale:op.morale,shakenTurns:shockTurnsRemaining(JSON.parse(op.profile_json),turn),
  }));
  const objective=returnPlan?.objective;
  const returned=objective?.kind==='passengers'?passengersReturned??(status==='completed'?objective.people:returnPlan?.passengersArrived??0):undefined;
  const surveyedSites=objective?.kind==='survey'?(status==='completed'?returnPlan?.surveyedSites??0:0):undefined;
  const delivered=status==='completed'&&!earlyPartial&&(objective?.kind!=='survey'||surveyedSites===objective.sites);
  const returnObjective=objective?{...objective,delivered,returned,surveyedSites}:undefined;
  const shockWithdrawal=o.decisions.some(d=>d.mission_id===m.id&&isShockDecision(d)&&d.chosen_action==='withdraw'&&d.status==='resolved');
  report(m,status,earlyPartial?'Missão encerrada com sucesso parcial':status==='completed'?'Missão concluída':status==='withdrawn'?'Retirada concluída':'Missão fracassada',earlyPartial?'A equipe encerrou a evacuação com parte do objetivo cumprida.':reportNarrative(status,[m.id,turn,'final']),{}, {earlyPartial,successPoints:m.success_points,requiredSuccessPoints:operationMinimumSuccess(totalStages),maximumSuccessPoints:totalStages*2,coverage:coverageResult,rewardCents:c.reward_cents,paymentCents:payment,reputationDelta:reputation-previousReputation,reputationAfter:reputation,totalPaidCents:m.paid_cents,advanceCents:m.advance_cents,crewAtReturn,evacuationChoice,shockWithdrawal,returnObjective,returnFailure,progression:progression.length?progression:undefined,familiarityGain:ids.length>=2?config.missionFamiliarity:undefined,promotions:promotions.length?promotions:undefined});
  event('mission_'+status,status==='completed'?'Missão concluída':status==='withdrawn'?'Equipe retornou':'Missão fracassada',c.title+' · consulte o relatório.',true);
 }
 for(const c of o.contracts)if(['available','accepted'].includes(c.status)&&contractDeadline(c)<=turn){const accepted=c.status==='accepted';c.status='expired';event('contract_expired',accepted?'Prazo de mobilização encerrado':'Oferta expirada',c.title);}
 for(const m of o.missions){
  if(!liveStatuses.includes(m.status))continue;
  if(m.status==='returning'){if(m.stage_due_turn<=turn)finish(m,'withdrawn');continue;}
  const c=o.contracts.find(c=>c.id===m.contract_id),crew=o.assignments.filter(a=>a.mission_id===m.id),directives=JSON.parse(m.directives_json);
  const coverage=securityCoverageFromIntel(c.intel_json);
  const operators=crew.map(a=>({assignment:a,op:p.operators.find(o=>o.id===a.operator_id)}));
  const apt=(id:string)=>operators.some(({op})=>op?.id===id&&injurySeverity(op.health)!=='serious'&&op.fatigue<config.maximumMissionFatigue&&employment(p,id,turn));
  if(!apt(m.leader_id)&&m.deputy_id&&apt(m.deputy_id)){
   m.leader_id=m.deputy_id;
   const deputy=operators.find(({op})=>op.id===m.leader_id)!;
   event('leader_replaced','Substituto assumiu a missão',c.title);
   report(m,'leadership_change','Substituto assumiu a missão',JSON.parse(deputy.assignment.snapshot_json).name+' assumiu a liderança porque o líder anterior ficou inapto.');
  }
  if(!apt(m.leader_id)||operators.some(({op})=>!op||op.health<(directives.withdrawalPolicy==='conservative'?config.leaderMinimumHealth:config.withdrawalMinimumHealth)||!employment(p,op.id,turn))){m.status='returning';m.stage_due_turn=turn+1;event('automatic_withdrawal','Retorno de segurança',c.title+' · formação sem condições de continuar.',true);report(m,'returning','Retorno de segurança',!apt(m.leader_id)?'A formação ficou sem um líder apto para continuar.':'Ao menos um integrante deixou de cumprir os requisitos de saúde ou vínculo.');continue;}
  let decision=o.decisions.find(d=>d.mission_id===m.id&&d.stage_index===m.stage_index);
  if(m.status==='awaiting_decision'){
   if(decision?.status==='pending'&&decision.expires_turn<=turn){decision.status='resolved';decision.chosen_action=decision.fallback_action;decision.resolved_turn=turn;event('decision_fallback','Prazo da decisão encerrado','Política automática aplicada à missão.',true);}
   if(decision?.status==='pending')continue;
   if(decision?.chosen_action==='withdraw'){m.status='returning';m.stage_due_turn=turn+1;report(m,'returning','Retirada iniciada','A política de retirada foi aplicada após o prazo da decisão.');continue;}
   m.status='active';m.stage_due_turn=turn;
  }
  if(m.stage_due_turn>turn)continue;
  const returnPlan:ReturnPlan|null=m.return_plan_json?JSON.parse(m.return_plan_json):null;
  const objective=returnPlan?.objective;
  if(decision?.chosen_action==='complete_partial'){
   finish(m,'completed',true,undefined,returnPlan?.passengersArrived);
   continue;
  }
  if(!decision&&c.type==='extraction'&&returnPlan?.secured&&objective?.kind==='passengers'
   &&objective.clientVehicleCatalogId&&m.stage_index===config.stages.length-1){
   const delayRoll=await digest([seed,config.version,m.id,'client-transport-delay']);
   if(parseInt(delayRoll.slice(0,8),16)/0x100000000<config.clientTransportDelayChance){
    const returned=Math.floor(objective.people/2);
    returnPlan.passengersArrived=returned;
    m.return_plan_json=JSON.stringify(returnPlan);
    o.decisions.push({id:'decision-'+m.id+'-'+m.stage_index,mission_id:m.id,stage_index:m.stage_index,
     created_turn:turn,expires_turn:turn+config.decisionTurns,fallback_action:'complete_partial',chosen_action:null,resolved_turn:null,status:'pending'});
    m.status='awaiting_decision';critical=true;
    event('critical_decision','Atraso no transporte',c.title+' · decida se a equipe aguarda o transporte do cliente.',true);
    report(m,'decision',evacuationDecision.title,`${returned} de ${objective.people} pessoas já chegaram ao destino. O transporte do cliente destinado ao restante do grupo atrasou.`);
    continue;
   }
  }
  const knowledge=intelligence?.snapshots.some(s=>s.mission_id===m.id)?perceivedRisk(intelligence,c.id,turn):null;
  const evaluatedRisk=knowledge?.evaluation??c.risk,decisionRisk=knowledge?.threshold??c.risk;
  const underPressure=m.stage_index===2||c.risk>=config.shockPressureRisk;
  const fitCrew=operators.filter(({op})=>injurySeverity(op.health)!=='serious');
  const shakenCrew=fitCrew.map(({op})=>shockTurnsRemaining(JSON.parse(op.profile_json),turn)).filter(turns=>turns>0);
  const transportDelay=c.type==='extraction'&&!returnPlan&&m.success_points>=2;
  const transportDecisionDue=m.stage_index===2&&transportDelay;
  const needsShockDecision=underPressure&&shakenCrew.length>0&&shakenCrew.length*2>=fitCrew.length;
  const lastShockTurn=turn+Math.max(0,...shakenCrew)-config.shockTurns;
  const shockAlreadyDecided=o.decisions.some(d=>d.mission_id===m.id&&isShockDecision(d)&&d.status==='resolved'&&d.resolved_turn>=lastShockTurn);
  if(!decision&&!transportDecisionDue&&needsShockDecision&&!shockAlreadyDecided){
   o.decisions.push({id:'shock-decision-'+m.id+'-'+m.stage_index,mission_id:m.id,stage_index:m.stage_index,
    created_turn:turn,expires_turn:turn+config.decisionTurns,
    fallback_action:directives.withdrawalPolicy==='persistent'?'safer':'withdraw',chosen_action:null,resolved_turn:null,status:'pending'});
   m.status='awaiting_decision';critical=true;
   event('critical_decision','Equipe abalada',c.title+' · decida se a equipe continua ou se retira.',true);
   report(m,'decision',shockDecision.title,shockDecision.description);
   continue;
  }
  if(m.stage_index===2&&!decision&&(transportDelay||decisionRisk>config.riskThresholds[directives.riskTolerance as keyof typeof config.riskThresholds]||m.success_points<2)){
   decision={id:'decision-'+m.id+'-'+m.stage_index,mission_id:m.id,stage_index:m.stage_index,created_turn:turn,expires_turn:turn+config.decisionTurns,fallback_action:transportDelay?'complete_partial':directives.withdrawalPolicy==='persistent'?'safer':'withdraw',chosen_action:null,resolved_turn:null,status:'pending'};
   const reason=transportDelay?evacuationDecision.description:decisionRisk>config.riskThresholds[directives.riskTolerance as keyof typeof config.riskThresholds]?'A exposição avaliada ultrapassou a tolerância definida no plano.':'Os resultados das etapas anteriores ficaram abaixo do necessário para prosseguir automaticamente.';
   o.decisions.push(decision);m.status='awaiting_decision';critical=true;event('critical_decision','Decisão do comandante necessária',c.title+' · escolha uma ação até T'+decision.expires_turn+'.',true);report(m,'decision',transportDelay?evacuationDecision.title:'Situação excepcional',reason,{},knowledge?{intelligence:{level:knowledge.level,stale:knowledge.stale,conflicting:knowledge.conflicting}}:{});continue;
  }
  const equipment=logistics?stageEquipment(logistics,m.id,m.stage_index,c.type,fitCrew.map(({assignment})=>assignment)):{capacity:0,injuryReduction:0,fatigueReduction:0,used:[]};
  const t=config.templates.find(t=>t.type===c.type)!;
  let capacity=0,fullConditionScore=0;
  const specialists=operators.map(({assignment,op})=>{
   const profile=JSON.parse(assignment.snapshot_json),current=JSON.parse(op.profile_json);
   const levelIndex=Math.max(0,Math.min(config.fatigueReductionByLevel.length-1,(profile.level??current.level??1)-1));
   return {profile,current,op,levelIndex,previousFatigue:op.fatigue};
  });
  const specialistScore=([best,second=best]:number[])=>best*config.bestSpecialistWeight+second*config.secondSpecialistWeight;
  const skillSpecialists:Record<string,string[]>={};
  for(const [attribute,weight] of Object.entries(t.weights)){
   const ranked=specialists.map(({profile,current,op})=>({
    name:profile.name,
    score:injurySeverity(op.health)==='serious'?0:profile.attributes[attribute]*(Math.max(config.minimumConditionFactor,op.health/100)*(1-op.fatigue/config.fatigueDivisor))*(config.moraleBase+op.morale/config.moraleDivisor)*(underPressure&&shockTurnsRemaining(current,turn)>0?config.shockPerformanceFactor:1),
   })).sort((a,b)=>b.score-a.score);
   const top=ranked.slice(0,2);
   skillSpecialists[attribute]=top.map(({name})=>name);
   capacity+=specialistScore(top.map(({score})=>score))*(weight??0);
   const freshScores=specialists.map(({profile})=>Number(profile.attributes[attribute])).sort((a,b)=>b-a);
   fullConditionScore+=specialistScore(freshScores)*(weight??0);
  }
  const conditionImpact=capacity-fullConditionScore;
  const specialty=specialtyEffects(specialists.map(({profile,op})=>({name:profile.name,specialization:profile.specialization,health:op.health,fatigue:op.fatigue,morale:op.morale,eligible:injurySeverity(op.health)!=='serious'})),c.type,m.stage_index);
  const leader=operators.find(({op})=>op.id===m.leader_id)!;const profile=JSON.parse(leader.assignment.snapshot_json);
  const leadershipImpact=profile.attributes.leadership*config.leaderWeight;
  capacity+=leadershipImpact;
  const ids=crew.map(a=>a.operator_id).sort(),familiarity=p.familiarity.filter(f=>ids.includes(f.operator_low)&&ids.includes(f.operator_high));
  const scoreBeforeFamiliarity=capacity;
  capacity*=1+Math.min(config.familiarityMaximum,familiarity.reduce((n,f)=>n+f.score,0)/Math.max(1,familiarity.length)/config.familiarityDivisor);
  const familiarityImpact=capacity-scoreBeforeFamiliarity;
  const successWeight=directives.priority==='objective'?config.objectiveWeight:directives.priority==='team_safety'?config.safetyWeight:config.deadlineWeight;
  const safetyWeight=config.riskWeights[directives.riskTolerance as keyof typeof config.riskWeights];
  const alternatives=config.autonomy.map(action=>({...action,utility:action.capacity*successWeight-evaluatedRisk*action.risk*safetyWeight*(0.5+profile.attributes.leadership/100)+(directives.posture===action.id?config.postureBias:0)+(profile.traits.includes('cautious')&&action.id==='cautious'?config.traitBias:0)+(profile.traits.includes('impulsive')&&action.id==='aggressive'?config.traitBias:0)+(directives.priority==='deadline'&&action.id==='aggressive'?config.deadlineBias:0)}));
  const action=decision?.chosen_action==='safer'?alternatives[0]:alternatives.sort((a,b)=>b.utility-a.utility)[0];
  capacity+=action.capacity+equipment.capacity+specialty.capacity;
  const h=await digest([seed,config.version,turn,'mission',m.id,m.stage_index,m.delays]);
  const draw=parseInt(h.slice(0,8),16)/0x100000000,complicationDraw=parseInt(h.slice(8,16),16)/0x100000000;
  const margin=capacity-c.difficulty+(draw-0.5)*config.randomSpread;
  const stageOutcome=(value:number)=>value>=config.successMargin?'success':value>=config.partialMargin?'partial':value>=config.delayMargin&&m.delays<config.maxDelays?'delay':'failure';
  const baseOutcome=stageOutcome(capacity-c.difficulty);
  const rolledOutcome=stageOutcome(margin);
  let outcome=rolledOutcome;
  const effectiveRisk=c.risk*action.risk*(profile.traits.includes('cautious')?config.cautiousTraitRisk:profile.traits.includes('impulsive')?config.impulsiveTraitRisk:1);
  const complication=complicationDraw<probability(effectiveRisk/config.riskDivisor,difficultyProfile.missionComplications);
  const stageFatigue=config.stageFatigue[m.stage_index];
  const transport=logistics?useMissionVehicle(logistics.vehicles,m.id,m.stage_index,config.stages.length-1,stageFatigue):null;
  const stageXp=outcome==='success'?config.xpSuccess:outcome==='partial'?config.xpPartial:0;
  for(const {op,current,levelIndex,previousFatigue} of specialists){
   const effort=Math.max(0,stageFatigue-equipment.fatigueReduction-(transport?.fatigueReduction??0));
   op.fatigue=clamp(previousFatigue+Math.round(effort*(1-config.fatigueReductionByLevel[levelIndex])));
   if(current.level>=config.maximumLevel)continue;
   current.xp+=stageXp;
   op.profile_json=JSON.stringify(current);
  }
  let injury:{operatorId:string;name:string;damage:number;severity:'minor'|'serious';medicalReduction?:number;medicName?:string}|undefined;
  const shock:{operatorId:string;name:string;turns:number}[]=[];
  if(complication){
   const victim=specialists[parseInt(h.slice(16,20),16)%specialists.length];
   const exposure=parseInt(h.slice(24,28),16)/0x10000;
   if(victim.op.health>5&&exposure<1-config.injuryAvoidanceByLevel[victim.levelIndex]){
    const severe=parseInt(h.slice(28,32),16)/0x10000<config.seriousInjuryBaseChance+effectiveRisk/config.seriousInjuryRiskDivisor;
    const min=severe?config.seriousInjuryMin:config.injuryMin;
    const max=severe?config.seriousInjuryMax:config.injuryMax;
    const medic=specialists.find(({op,profile})=>profile.specialization==='medic'&&injurySeverity(op.health)!=='serious');
    const raw=min+parseInt(h.slice(20,24),16)%(max-min+1);
    const damage=Math.min(victim.op.health-5,Math.max(1,Math.round(raw*(1-equipment.injuryReduction)*(1-(medic?config.medicInjuryReduction:0)))));
    const previousSeverity=injurySeverity(victim.op.health);
    victim.op.health-=damage;
    const severity=injurySeverity(victim.op.health)==='serious'?'serious':'minor';
    const withoutMedic=Math.min(victim.op.health+damage-5,Math.max(1,Math.round(raw*(1-equipment.injuryReduction))));
    injury={operatorId:victim.op.id,name:victim.profile.name,damage,severity,...(medic&&withoutMedic>damage?{medicalReduction:withoutMedic-damage,medicName:medic.profile.name}:{})};
    if(severity==='serious'&&previousSeverity!=='serious'){
     for(const [index,{op,profile,current,levelIndex}] of specialists.entries()){
      if(injurySeverity(op.health)==='serious')continue;
      const roll=parseInt(h.slice(32+index*4,36+index*4),16)/0x10000;
      const chance=config.shockChance*(1-config.shockReductionByLevel[levelIndex]);
      if(roll>=chance)continue;
      current.shakenUntil=turn+config.shockTurns;
      op.morale=clamp(op.morale-config.shockMoraleLoss);
      op.profile_json=JSON.stringify(current);
      shock.push({operatorId:op.id,name:profile.name,turns:config.shockTurns});
     }
    }
   }
   if(outcome==='success')outcome='complication';
  }
  const stage=operationStage(c.type,m.stage_index);
  const covering=coverage&&(m.stage_index===1||m.stage_index===2);
  const coverageDay=covering?coveredSecurityTurns(coverage,m.completed_stages)+1:null;
  const name=coverage&&coverageDay?'Cobertura do posto · '+coverageDay+'/'+coverage.turns:stage?.name??config.stages[m.stage_index];
   const factors: [string,number][]=[
    ['condition',conditionImpact],['leadership',leadershipImpact],['familiarity',familiarityImpact],
    ['approach',action.capacity],['equipment',equipment.capacity],['specialty',specialty.capacity],
   ];
   const decisiveFactor=factors
    .filter(([,impact])=>(rolledOutcome==='success'?impact>0:impact<0)&&stageOutcome(margin-impact)!==rolledOutcome)
    .sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))[0]?.[0];
  const assessment={skillSpecialists,conditionImpact,leaderName:profile.name,leadershipImpact,familiarityImpact,approach:action.label,approachImpact:action.capacity,kitImpact:equipment.capacity,specialtyImpact:specialty.capacity,specialtyContributions:specialty.contributions,baseOutcome,rolledOutcome,complication};
  report(m,outcome,name+' · '+({success:'sucesso',partial:'resultado parcial',delay:'atraso',failure:'falha',complication:'complicação'}[outcome]),action.label+'. '+reportNarrative(outcome==='complication'?'success':outcome,[m.id,turn,m.stage_index,m.delays],name)+(complication&&!injury?' A equipe passou pela complicação sem novos ferimentos.':'')+(isShockDecision(decision)?' A equipe continuou com cautela após o abalo.':''),{capacity,difficulty:c.difficulty,risk:c.risk,draw,complicationDraw,utility:action.utility},{stageDescription:stage?.description,injury,shock,decisiveFactor,assessment,equipment:equipment.used,...(transport?{transport}:{}),conditions:specialists.map(({op,profile,previousFatigue})=>({operatorId:op.id,name:profile.name,health:op.health,fatigue:op.fatigue,fatigueGained:op.fatigue-previousFatigue,morale:op.morale}))});
  event('mission_stage','Etapa processada · '+name,c.title+' · relatório disponível.');
  if(outcome==='delay'){m.delays++;m.stage_due_turn=turn+1;continue;}
  const resolvedStage=m.stage_index;
  m.success_points+=outcome==='success'||outcome==='complication'?2:outcome==='partial'?1:0;m.completed_stages++;
  m.stage_due_turn=turn+1;
  if(resolvedStage===2&&coverage&&coveredSecurityTurns(coverage,m.completed_stages)<coverage.turns)continue;
  m.stage_index++;
  const objectiveProgress=outcome!=='failure';
  if(returnPlan&&config.stages[resolvedStage]==='Execução'){
   if(objective?.kind==='survey'){
    returnPlan.surveyedSites=outcome==='failure'?0:outcome==='partial'?Math.ceil(objective.sites/2):objective.sites;
   }
   returnPlan.secured=objectiveProgress;
   m.return_plan_json=JSON.stringify(returnPlan);
  }
  if(m.stage_index>=config.stages.length){
   let returnFailure:string|undefined;
   if(returnPlan){
    if(!returnPlan.secured)returnFailure=objective?.kind==='survey'
     ? 'A equipe não conseguiu coletar dados de nenhum local.'
     : 'A equipe não conseguiu garantir o objetivo na etapa de execução.';
    else if(!objectiveProgress)returnFailure=objective?.kind==='cargo'&&objective.escortCarrier
     ? 'O destinatário não confirmou a entrega da carga.'
     : objective?.kind==='survey'?'O relatório do levantamento não foi entregue.':'A equipe não conseguiu concluir o retorno com o objetivo.';
    else if(returnPlan.vehicleId&&!transport)returnFailure=objective?.kind==='cargo'&&objective.escortCarrier
     ? 'O veículo da companhia ficou indisponível antes de chegar ao destino.'
     : 'O transporte reservado ficou indisponível para a volta com o objetivo.';
   }
   finish(m,!returnFailure&&m.success_points>=operationMinimumSuccess(config.stages.length+extraSecurityTurns(coverage))?'completed':'failed',false,returnFailure);
  }
 }
 if(turn%contractRefreshTurns===0){const generated=await offers(seed,turn/contractRefreshTurns,digest,difficultyProfile);o.contracts.push(...generated.filter(c=>!o.contracts.some(old=>old.id===c.id)));event('contracts_refreshed','Novos contratos comerciais','O catálogo semanal foi renovado.');}
 return {operations:o,personnel:p,cash,reputation,ledger,reports,events,history,critical};
}
