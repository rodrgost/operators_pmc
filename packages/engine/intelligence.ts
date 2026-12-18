import config from '../rules/intelligence.json' with {type:'json'};
import operationsRules from '../rules/operations.json' with {type:'json'};
import logisticsRules from '../rules/logistics.json' with {type:'json'};
import {clientReturnVehicle,supportsMission,vehicleCatalog} from './garage.ts';
import {missionLoad,transportLoadCapacity,transportOperatorCapacity} from './logistics.ts';
import {returnCapacity,type ReturnObjective,type TransportMode} from './return-transport.ts';
import {extraSecurityTurns,securityCoverageFromIntel} from './security-coverage.ts';
import type {Digest} from './personnel.ts';
import type {Operations} from './operations.ts';
import type {World} from './world.ts';
export {config};
export interface Intelligence {records:any[];current:any[];jobs:any[];snapshots:any[];newRecords:any[]}
export const emptyIntelligence=():Intelligence=>({records:[],current:[],jobs:[],snapshots:[],newRecords:[]});
export const topicsFor=(type:string)=>type==='region'?['stability','security','economy','tension']:['difficulty','risk'];
const clamp=(n:number)=>Math.max(0,Math.min(100,Math.round(n)));
export function recordProjection(r:any,turn:number){const age=Math.max(0,turn-r.collected_turn),rule=(config.topics as any)[r.topic],confidence=Math.max(0,r.confidence-age*rule.decay),stale=turn>r.valid_until_turn;return {id:r.id,targetType:r.target_type,targetId:r.target_id,topic:r.topic,estimate:JSON.parse(r.estimate_json),level:confidence===0?0:stale?Math.min(config.staleLevelMaximum,r.level):r.level,collectedLevel:r.level,confidence,collectedConfidence:r.confidence,source:r.source,sourceName:(config.sources as any)[r.source].name,collectedTurn:r.collected_turn,validUntilTurn:r.valid_until_turn,age,stale,supersedesId:r.supersedes_id,originId:r.origin_id};}
export function topicView(i:Intelligence,type:string,id:string,topic:string,turn:number){const pointers=i.current.filter(c=>c.target_type===type&&c.target_id===id&&c.topic===topic);const sources=pointers.map(c=>i.records.find(r=>r.id===c.record_id)).filter(Boolean).map(r=>recordProjection(r,turn)).sort((a,b)=>Number(a.stale)-Number(b.stale)||b.level-a.level||b.confidence-a.confidence||b.collectedTurn-a.collectedTurn||a.id.localeCompare(b.id));const chosen=sources.find(s=>s.level>0);const fresh=sources.filter(s=>!s.stale&&s.confidence>=config.conflictMinimumConfidence);const conflicting=fresh.some((a,idx)=>fresh.slice(idx+1).some(b=>a.estimate.max<b.estimate.min||b.estimate.max<a.estimate.min));return {topic,level:chosen?.level??0,confidence:chosen?.confidence??0,estimate:chosen?.estimate??null,recordId:chosen?.id??null,source:chosen?.source??null,sourceName:chosen?.sourceName??'Sem informação vigente',collectedTurn:chosen?.collectedTurn??null,validUntilTurn:chosen?.validUntilTurn??null,age:chosen?.age??null,stale:chosen?.stale??sources.length>0,conflicting,sources};}
export function dossier(i:Intelligence,type:string,id:string,turn:number){return {targetType:type,targetId:id,currentTurn:turn,topics:Object.fromEntries(topicsFor(type).map(t=>[t,topicView(i,type,id,t,turn)]))};}
export function perceivedRisk(i:Intelligence,contractId:string,turn:number){const t=topicView(i,'contract',contractId,'risk',turn);return {evaluation:!t.estimate?100:t.stale||t.conflicting?t.estimate.max:Math.round((t.estimate.min+t.estimate.max)/2),threshold:t.estimate?.max??100,level:t.level,stale:t.stale,conflicting:t.conflicting};}
export async function appendRecord(i:Intelligence,input:{targetType:string;targetId:string;topic:string;source:string;turn:number;estimate:any;confidence?:number;level?:number;originId?:string|null},digest:Digest){
 const {targetType,targetId,topic,source,turn,estimate}=input,rule=(config.sources as any)[source],topicRule=(config.topics as any)[topic];const id='intel-'+(await digest([config.version,targetType,targetId,topic,source,turn,input.originId??null])).slice(0,40);if(i.records.some(r=>r.id===id))return;
 const currentOnly=targetType==='contract'&&source==='analysis'&&isOperationalAnalysis(input.originId??'');
 const previous=i.current.find(c=>c.target_type===targetType&&c.target_id===targetId&&c.topic===topic&&c.source===source);const row={id,target_type:targetType,target_id:targetId,topic,level:input.level??rule.level,estimate_json:JSON.stringify(estimate),confidence:input.confidence??rule.confidence,source,collected_turn:turn,valid_until_turn:turn+topicRule.ttl,supersedes_id:currentOnly?null:previous?.record_id??null,origin_id:input.originId??null};i.records.push(row);i.newRecords.push(row);if(previous)previous.record_id=id;else i.current.push({target_type:targetType,target_id:targetId,topic,source,record_id:id});
}
async function observation(i:Intelligence,type:string,id:string,topic:string,value:number,source:string,turn:number,seed:string,originId:string,digest:Digest,partial=false){const rule=(config.sources as any)[source],h=await digest([seed,config.version,type,id,topic,source,turn,originId]),center=clamp(value+parseInt(h.slice(0,8),16)%(2*rule.noise+1)-rule.noise),radius=rule.radius+(partial?5:0);await appendRecord(i,{targetType:type,targetId:id,topic,source,turn,originId,estimate:{min:Math.max(0,center-radius),max:Math.min(100,center+radius)},confidence:Math.max(0,rule.confidence-(partial?20:0)),level:partial?Math.max(1,rule.level-1):rule.level},digest);}
export async function collectSources(i:Intelligence,w:World,o:Operations,turn:number,digest:Digest,initial=false){
 for(const r of w.regions){const intel=JSON.parse(r.intel_json);if(!initial&&intel.collectedTurn!==turn)continue;for(const topic of topicsFor('region'))await appendRecord(i,{targetType:'region',targetId:r.id,topic,source:'public',turn:intel.collectedTurn,estimate:intel.indicators[topic],confidence:intel.confidence},digest);}
 for(const c of o.contracts){const intel=JSON.parse(c.intel_json);const current=i.current.find(p=>p.target_type==='contract'&&p.target_id===c.id&&p.source==='client'&&p.topic==='risk');if(current&&i.records.find(r=>r.id===current.record_id)?.collected_turn===intel.collectedTurn)continue;for(const topic of topicsFor('contract'))await appendRecord(i,{targetType:'contract',targetId:c.id,topic,source:'client',turn:intel.collectedTurn,estimate:topic==='risk'?intel.estimatedRisk:intel.estimatedDifficulty,confidence:intel.confidence},digest);}
}
export const operationalAnalysisTurns=1;
export const analysisJobId=(requestId:string,operational=false,contact=false)=>(contact?'analysis-contact/':operational?'analysis-operational/':'analysis-')+requestId;
export const contactAnalysisPrefix='analysis-contact/';
export const isContactAnalysis=(id:string)=>id.startsWith(contactAnalysisPrefix);
export const isOperationalAnalysis=(id:string)=>id.startsWith('analysis-operational/')||isContactAnalysis(id);
export const offerRevision=(contract:any,intel=JSON.parse(contract.intel_json))=>Math.max(contract.offered_turn,intel.offerUpdate?.turn??0);

export function operationalReport(contract:any){
 const intel=JSON.parse(contract.intel_json),report=intel.operationalReport;
 return report?{...report,stale:report.offerRevision!==offerRevision(contract,intel)}:null;
}

async function completeOperationalAnalysis(i:Intelligence,contract:any,turn:number,seed:string,job:any,digest:Digest){
 const intel=JSON.parse(contract.intel_json);
 const firstRecord=i.newRecords.length;
 for(const topic of topicsFor('contract')){
  await observation(i,'contract',contract.id,topic,contract[topic],'analysis',turn,seed,job.id,digest);
 }
 const estimates=Object.fromEntries(i.newRecords.slice(firstRecord).map(record=>[
  record.topic,{estimate:JSON.parse(record.estimate_json),confidence:record.confidence,validUntilTurn:record.valid_until_turn},
 ]));
 const risk=estimates.risk.estimate;
 const estimatedRisk=(risk.min+risk.max)/2;
 const concern=estimatedRisk>=60?'high':estimatedRisk>=35?'moderate':'low';
 const requirements:Record<string,string[]>=logisticsRules.requirements;
 const requiredEquipment=requirements[contract.type]??[];
 const returnObjective:ReturnObjective|null=intel.returnObjective??null;
 const minimumKitLoad=missionLoad(requiredEquipment.map(category=>({
   catalog_id:category+'-'+(category==='drone'&&returnObjective?.kind==='survey'?returnObjective.minimumKitQuality:1),
 })));
 const clientVehicle=clientReturnVehicle(returnObjective);
 const fitsTransport=(mode:TransportMode,catalogId?:string)=>{
  const seats=transportOperatorCapacity(catalogId),load=transportLoadCapacity(catalogId);
  if(!returnObjective)return seats>=contract.minimum_operators&&load>=minimumKitLoad;
  const capacity=returnCapacity(returnObjective,mode,contract.minimum_operators,minimumKitLoad,seats,load);
  return capacity.compatible&&capacity.seats.free>=0&&capacity.load.free>=0;
 };
 const specialistWeights=operationsRules.templates.find(template=>template.type===contract.type)?.weights??{};
 intel.operationalReport={
  collectedTurn:turn,offerRevision:offerRevision(contract,intel),concern,estimates,
  funding:isContactAnalysis(job.id)?'contact':job.cost_cents>0?'cash':'free',
  complication:'injury',kitCategory:'medical',specialist:'medic',
  preparation:{
   minimumOperators:contract.minimum_operators,
   requiredEquipment,minimumKitLoad,
   rewardCents:contract.reward_cents,
   advanceCents:Math.round(contract.reward_cents*operationsRules.advanceRate),
   mobilizationPerOperatorCents:operationsRules.mobilizationPerOperatorCents,
   baseTurns:operationsRules.stages.length+extraSecurityTurns(securityCoverageFromIntel(contract.intel_json)),
   expiresTurn:contract.expires_turn,
   returnObjective,
   clientVehicleName:clientVehicle?.name??null,
   footLoadCapacity:!clientVehicle&&fitsTransport('foot')?transportLoadCapacity():null,
   compatibleVehicleFamilies:clientVehicle?[]:[...new Set(vehicleCatalog
    .filter(vehicle=>supportsMission(vehicle,contract.type,returnObjective)&&fitsTransport(vehicle.type,vehicle.id))
    .map(vehicle=>vehicle.typeName))],
   skills:Object.entries(specialistWeights).sort(([,a],[,b])=>Number(b)-Number(a)).map(([skill])=>skill),
  },
 };
 contract.intel_json=JSON.stringify(intel);
}

export async function resolveAnalyses(i:Intelligence,w:World,o:Operations,turn:number,seed:string,digest:Digest){
 const events:any[]=[];
 for(const job of i.jobs.filter(j=>j.status==='pending'&&j.due_turn<=turn)){
  const target=job.target_type==='region'?w.regions.find(r=>r.id===job.target_id):o.contracts.find(c=>c.id===job.target_id);
  if(!target)throw Error('Missing intelligence analysis target');
  const operational=isOperationalAnalysis(job.id);
  if(operational)await completeOperationalAnalysis(i,target,turn,seed,job,digest);
  else await observation(i,job.target_type,job.target_id,job.topic,target[job.topic],'analysis',turn,seed,job.id,digest);
  job.status='completed';
  job.completed_turn=turn;
  events.push({
   type:'intelligence_analysis_completed',
   title:operational?'Relatório operacional pronto':'Análise de inteligência concluída',
   description:operational?target.title+' · Consulte as estimativas e os requisitos no contrato.':'Novo registro disponível. Consulte fontes, confiança e validade no dossiê.',
   important:false,
  });
 }
 return events;
}
export async function collectReconnaissance(i:Intelligence,w:World,o:Operations,reports:any[],turn:number,seed:string,digest:Digest){const events:any[]=[];
 for(const report of reports){const data=JSON.parse(report.summary_json),m=o.missions.find(m=>m.id===report.mission_id),c=o.contracts.find(c=>c.id===m?.contract_id);if(!m||!c||!i.snapshots.some(s=>s.mission_id===m.id))continue;
  if(data.stageIndex===1&&['success','partial','complication'].includes(data.outcome)){for(const topic of topicsFor('contract'))await observation(i,'contract',c.id,topic,c[topic],'in_mission',turn,seed,m.id,digest,data.outcome==='partial');events.push({type:'intelligence_field_collected',title:'Reconhecimento reportado',description:c.title+' · estimativas do contrato atualizadas.',important:false});}
  if(data.outcome==='completed'&&c.type==='reconnaissance'){const r=w.regions.find(r=>r.id===c.region_id);if(r){for(const topic of topicsFor('region'))await observation(i,'region',r.id,topic,r[topic],'recon_mission',turn,seed,m.id,digest);events.push({type:'intelligence_region_surveyed',title:'Reconhecimento do país concluído',description:r.name+' · novos registros do país disponíveis.',important:false});}}
 }return events;
}
export function intelligenceCanonical(i:Intelligence){const currentIds=new Set(i.current.map(c=>c.record_id));return {records:i.records.filter(r=>currentIds.has(r.id)).sort((a,b)=>a.id.localeCompare(b.id)),current:[...i.current].sort((a,b)=>a.record_id.localeCompare(b.record_id)),jobs:i.jobs.filter(j=>j.status==='pending').sort((a,b)=>a.id.localeCompare(b.id)),snapshots:[...i.snapshots].sort((a,b)=>a.mission_id.localeCompare(b.mission_id))};}
