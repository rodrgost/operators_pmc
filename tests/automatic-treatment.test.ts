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
  s.db.prepare('UPDATE online_operators SET health=90,fatigue=60 WHERE game_id=?').run(game.id);
  const before=(await s.call(path)).data;
  const command={requestId:'admit',expectedVersion:before.stateVersion,turns:1,stopOnImportant:false};
  const first=await s.call(path+'/advance',command);
  expect(first.data.status).toBe('completed');
  expect((await s.call(path+'/advance',command)).data).toEqual(first.data);
  const admitted=(await s.call(path+'/personnel')).data.operators[0];
  expect(admitted).toMatchObject({health:90,fatigue:48,availability:'recovery',missionAvailable:true,reservation:{kind:'recovery'}});
  expect((await s.call(path+'/logistics')).data.facilityOccupancy.infirmary).toBe(1);
  expect((await s.call(path)).data.cashCents).toBe(before.cashCents-config.treatmentCostCents);
  expect(s.db.prepare("SELECT count(*) AS n FROM online_personnel_history WHERE game_id=? AND title='Tratamento automático iniciado'").get(game.id)).toEqual({n:1});
  await s.call(path+'/advance',{requestId:'heal',expectedVersion:first.data.stateVersion,turns:2,stopOnImportant:false});
  expect((await s.call(path+'/personnel')).data.operators[0]).toMatchObject({health:100,fatigue:24,reservation:null});
  expect((await s.call(path+'/logistics')).data.facilityOccupancy.infirmary).toBe(0);
  const ledger=(await s.call(path+'/finances/ledger')).data;
  expect(ledger.filter((entry:any)=>entry.entryType==='operator_treatment')).toHaveLength(1);
  expect(ledger.reduce((sum:number,entry:any)=>sum+entry.amountCents,0)).toBe((await s.call(path)).data.cashCents);
 }finally{s.db.close()}
});

it('recupera saúde e fadiga uma vez por dia e libera a vaga mesmo com fadiga restante',async()=>{
 const l=seedLogistics(0);
 let p=roster([95,95,99]);
 p.operators[0].fatigue=48;
 p.operators[1].fatigue=6;
 automaticOperatorTreatment(l,p,1,100000);
 const managed=facilityTurn(l,p,2);
 // Even a stale routine must not apply a second recovery on the discharge day.
 p=(await personnelTurn(p,2,100000,'seed',10,async()=>'',managed,{resting:['op-0','op-1'],training:[]})).personnel;
 expect(p.operators.slice(0,2)).toMatchObject([{health:100,fatigue:36},{health:100,fatigue:0}]);
 expect(p.reservations).toHaveLength(0);
 automaticOperatorTreatment(l,p,2,100000);
 expect(p.reservations).toMatchObject([{operator_id:'op-2',kind:'recovery',start_turn:2}]);
 expect(l.activities.find(a=>a.operator_id==='op-0').status).toBe('completed');
 p=(await personnelTurn(p,3,100000,'seed',10,async()=>'',facilityTurn(l,p,3))).personnel;
 expect(p.operators[0]).toMatchObject({health:100,fatigue:24});
});

it('ferimento grave mantém oito dias mínimos, mesmo que saúde e fadiga atinjam o limite antes',async()=>{
 const l=seedLogistics(0);
 l.modules.find(m=>m.type==='infirmary').level=5;
 let p=roster([65]);p.operators[0].fatigue=48;
 automaticOperatorTreatment(l,p,1,100000);
 for(let day=2;day<=8;day++){
  p=(await personnelTurn(p,day,100000,'seed',10,async()=>'',facilityTurn(l,p,day))).personnel;
  expect(p.reservations).toMatchObject([{kind:'recovery',end_turn:9}]);
  expect(missionEligible(p,p.operators[0],day,l.activities)).toBe(false);
 }
 expect(p.operators[0]).toMatchObject({health:100,fatigue:0});
 p=(await personnelTurn(p,9,100000,'seed',10,async()=>'',facilityTurn(l,p,9))).personnel;
 expect(p.reservations).toHaveLength(0);
 expect(missionEligible(p,p.operators[0],9,l.activities)).toBe(true);
});

it('tratamento legado sem atividade gerenciada recupera fadiga e mantém cura de quatro pontos',async()=>{
 const p=roster([92]);p.operators[0].fatigue=30;
 p.reservations.push({operator_id:'op-0',source_id:'legacy',kind:'recovery',start_turn:1,end_turn:3});
 const result=await personnelTurn(p,2,100000,'seed',10,async()=>'',[],{resting:['op-0'],training:[]});
 expect(result.personnel.operators[0]).toMatchObject({health:96,fatigue:18});
 expect(result.personnel.reservations).toMatchObject([{kind:'recovery',end_turn:3}]);
});

it('tratamento utiliza a taxa do alojamento e preserva décimos sem acumular erros',async()=>{
 const l=seedLogistics(0);
 l.modules.find(m=>m.type==='administration').level=2;
 let p=roster([80]);p.operators[0].fatigue=50.4;
 automaticOperatorTreatment(l,p,1,100000);
 for(const [day,fatigue] of [[2,33.6],[3,16.8],[4,0]]){
  p=(await personnelTurn(p,day,100000,'seed',10,async()=>'',facilityTurn(l,p,day),undefined,undefined,0,16.8)).personnel;
  expect(p.operators[0].fatigue).toBe(fatigue);
 }
 expect(p.operators[0].health).toBe(95);
 expect(p.reservations).toHaveLength(1);
});
