import {it,expect} from 'vitest';
import {specialtyEffects} from '../packages/engine/specialties.ts';
import {emptyPersonnel} from '../packages/engine/personnel.ts';
import {emptyOperations,operationsTurn} from '../packages/engine/operations.ts';

const operator=(specialization:string,name=specialization)=>({name,specialization,health:100,fatigue:0,morale:100,eligible:true});

it('especialidades contribuem nas etapas e tipos correspondentes, mesmo sem kit',()=>{
 for(const [specialization,type,stage] of [['assault','security',2],['sniper','reconnaissance',1],['drone','reconnaissance',1],['explosives','recovery',2]] as const){
  const effect=specialtyEffects([operator(specialization)],type,stage);
  expect(effect.capacity).toBeGreaterThan(0);
  expect(effect.contributions[0].specialization).toBe(specialization);
  expect(specialtyEffects([operator(specialization)],type,0).capacity).toBe(0);
 }
 expect(specialtyEffects([operator('explosives')],'escort',2).capacity).toBe(0);
 expect(specialtyEffects([operator('medic')],'security',2).capacity).toBe(0);
});

it('médico reduz ferimento e registra a redução efetiva no relatório',async()=>{
 const simulate=async(specialization:string)=>{
  const p=emptyPersonnel(),o=emptyOperations();
  const profile={name:'Operador',level:1,xp:0,specialization,attributes:{combat:80,stealth:80,technical:80,perception:80,endurance:80,leadership:80},traits:[]};
  p.operators.push({id:'a',profile_json:JSON.stringify(profile),health:100,fatigue:0,morale:100});
  p.contracts.push({operator_id:'a',status:'active',start_turn:0,end_turn:100});
  o.assignments.push({mission_id:'m',operator_id:'a',snapshot_json:JSON.stringify(profile)});
  o.contracts.push({id:'c',type:'security',title:'Proteção',difficulty:1,risk:100,status:'active'});
  o.missions.push({id:'m',contract_id:'c',leader_id:'a',status:'active',stage_due_turn:1,stage_index:0,delays:0,success_points:0,completed_stages:0,directives_json:JSON.stringify({posture:'balanced',priority:'team_safety',riskTolerance:'high',withdrawalPolicy:'normal'})});
  const result=await operationsTurn(o,p,1,100000,10,'seed',async()=>('00000000'.repeat(8)));
  return JSON.parse(result.reports[0].summary_json).injury;
 };
 const ordinary=await simulate('assault'),medic=await simulate('medic');
 expect(medic.damage).toBeLessThan(ordinary.damage);
 expect(medic.medicalReduction).toBe(ordinary.damage-medic.damage);
 expect(medic.medicName).toBe('Operador');
});

it('usa apenas o mais apto por especialidade, considera condição e respeita limite',()=>{
 const tired={...operator('sniper','Cansado'),fatigue:90};
 const healthy=operator('sniper','Preparado');
 const effect=specialtyEffects([tired,healthy,operator('drone')],'reconnaissance',1);
 expect(effect.capacity).toBe(6);
 expect(effect.contributions.map(x=>x.operator)).toEqual(['Preparado','drone']);
 expect(specialtyEffects([tired],'reconnaissance',1).capacity).toBeLessThan(3);
 expect(specialtyEffects([{...healthy,eligible:false}],'reconnaissance',1).capacity).toBe(0);
});
