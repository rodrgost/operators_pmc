import {it,expect} from 'vitest';
import {automaticOperatorTreatment,seedLogistics,facilityTurn,config} from '../packages/engine/logistics.ts';
import {emptyPersonnel,missionEligible,personnelTurn} from '../packages/engine/personnel.ts';
import {setup} from './online-helpers.ts';

function roster(healths:number[]){
 const p=emptyPersonnel();
 healths.forEach((health,i)=>{
  const id='op-'+i;
  p.operators.push({id,health,fatigue:0,profile_json:JSON.stringify({name:id})});
  p.contracts.push({id:'job-'+i,operator_id:id,status:'active',start_turn:0,arrears_cents:0,next_pay_turn:28});
 });
 return p;
}

it('admite os mais feridos, respeita vagas e caixa, sem cobrar de novo a cada dia',()=>{
 const l=seedLogistics(0),p=roster([95,40,60,100]);
 const first=automaticOperatorTreatment(l,p,1,100000);
 expect(p.reservations.map(r=>r.operator_id)).toEqual(['op-1','op-2']);
 expect(first.cash).toBe(100000-2*config.treatmentCostCents);
 expect(first.ledger).toHaveLength(2);expect(first.history).toHaveLength(2);
 expect(automaticOperatorTreatment(l,p,2,first.cash).ledger).toEqual([]);
 const noCash=automaticOperatorTreatment(seedLogistics(0),roster([80]),1,config.treatmentCostCents-1);
 expect(noCash.ledger).toEqual([]);
 expect(noCash.cash).toBe(config.treatmentCostCents-1);
});

it('preserva missões, treinos e tratamentos; substitui descanso e ignora dispensados',()=>{
 const l=seedLogistics(0),p=roster([90,80,85,75,95]);
 p.contracts[4].status='dismissed';
 ['mission','training','rest','recovery'].forEach((kind,i)=>p.reservations.push({operator_id:'op-'+i,kind,source_id:'manual-'+i}));
 const result=automaticOperatorTreatment(l,p,1,100000);
 expect(result.ledger).toHaveLength(1);
 expect(p.reservations.find(r=>r.operator_id==='op-2')).toMatchObject({kind:'recovery'});
 expect(p.reservations.find(r=>r.operator_id==='op-0')?.kind).toBe('mission');
 expect(p.reservations.find(r=>r.operator_id==='op-1')?.kind).toBe('training');
 expect(p.reservations.find(r=>r.operator_id==='op-3')?.source_id).toBe('manual-3');
 expect(p.reservations.some(r=>r.operator_id==='op-4')).toBe(false);
});

it('tratamento automático leve pode ser interrompido; grave respeita mínimo e aptidão',()=>{
 const l=seedLogistics(0),p=roster([90,65]);
 automaticOperatorTreatment(l,p,1,100000);
 expect(missionEligible(p,p.operators[0],1,l.activities)).toBe(true);
 expect(missionEligible(p,p.operators[1],1,l.activities)).toBe(false);
 facilityTurn(l,p,2);
 expect(p.operators[1].health).toBe(70);
 expect(missionEligible(p,p.operators[1],2,l.activities)).toBe(false);
 expect(missionEligible(p,p.operators[1],1+config.seriousRecoveryTurns,l.activities)).toBe(true);
 p.operators[0].fatigue=80;
 expect(missionEligible(p,p.operators[0],2,l.activities)).toBe(false);
});

it('alta libera a vaga para o próximo ferido sem curá-lo no dia da admissão',async()=>{
 const l=seedLogistics(0),p=roster([95,95,99]);
 automaticOperatorTreatment(l,p,1,100000);
 const managed=facilityTurn(l,p,2);
 const effects=await personnelTurn(p,2,100000,'seed',10,async()=>'',managed,{resting:[],training:[]});
 const result=automaticOperatorTreatment(l,effects.personnel,2,effects.cash);
 expect(result.ledger).toHaveLength(1);
 expect(effects.personnel.reservations).toMatchObject([{operator_id:'op-2',kind:'recovery',start_turn:2}]);
 expect(effects.personnel.operators.map(op=>op.health)).toEqual([100,100,99]);
});

it('avanço público persiste admissão, ocupação, cura, histórico e débito único mesmo em retry',async()=>{
 const s=setup();
 try{
  const game=(await s.call('/games',{requestId:'create',name:'Auto treatment',seed:'treatment'})).data;
  const path='/games/'+game.id;
  await s.call(path+'/logistics');
  const p=(await s.call(path+'/personnel')).data;
  await s.call(path+'/recruitment/hire',{requestId:'hire',expectedVersion:p.stateVersion,candidateId:p.candidates[0].id});
  await s.call(path+'/advance',{requestId:'commit-hire',expectedVersion:(await s.call(path)).data.stateVersion,turns:1,stopOnImportant:false});
  s.db.prepare('UPDATE online_operators SET health=90 WHERE game_id=?').run(game.id);
  const before=(await s.call(path)).data;
  const command={requestId:'admit',expectedVersion:before.stateVersion,turns:1,stopOnImportant:false};
  const first=await s.call(path+'/advance',command);
  expect(first.data.status).toBe('completed');
  expect((await s.call(path+'/advance',command)).data).toEqual(first.data);
  const admitted=(await s.call(path+'/personnel')).data.operators[0];
  expect(admitted).toMatchObject({health:90,availability:'recovery',missionAvailable:true,reservation:{kind:'recovery'}});
  expect((await s.call(path+'/logistics')).data.facilityOccupancy.infirmary).toBe(1);
  expect((await s.call(path)).data.cashCents).toBe(before.cashCents-config.treatmentCostCents);
  expect(s.db.prepare("SELECT count(*) AS n FROM online_personnel_history WHERE game_id=? AND title='Tratamento automático iniciado'").get(game.id)).toEqual({n:1});
  await s.call(path+'/advance',{requestId:'heal',expectedVersion:first.data.stateVersion,turns:2,stopOnImportant:false});
  expect((await s.call(path+'/personnel')).data.operators[0]).toMatchObject({health:100,reservation:null});
  expect((await s.call(path+'/logistics')).data.facilityOccupancy.infirmary).toBe(0);
  const ledger=(await s.call(path+'/finances/ledger')).data;
  expect(ledger.filter((entry:any)=>entry.entryType==='operator_treatment')).toHaveLength(1);
  expect(ledger.reduce((sum:number,entry:any)=>sum+entry.amountCents,0)).toBe((await s.call(path)).data.cashCents);
 }finally{s.db.close()}
});
