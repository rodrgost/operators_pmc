import {it,expect} from 'vitest';
import {setupImmediate as setup} from './online-helpers.ts';

it('não aumenta entrosamento com o tempo fora de missões',async()=>{
 const s=setup();try{
  const g=(await s.call('/games',{requestId:'create',name:'Teste PMC',seed:'teste'})).data,path='/games/'+g.id;
  await s.call(path+'/logistics');
  for(let i=0;i<2;i++){const p=(await s.call(path+'/personnel')).data;await s.call(path+'/recruitment/hire',{requestId:'hire-'+i,expectedVersion:p.stateVersion,candidateId:p.candidates[0].id,weeks:4});}
  const p=(await s.call(path+'/personnel')).data,ids=p.operators.map((op:any)=>op.id);
  const squad=await s.call(path+'/squads',{requestId:'team',expectedVersion:p.stateVersion,name:'Alfa',memberIds:ids,leaderId:ids[0],deputyId:ids[1]});
  expect(squad.status).toBe(201);
  const current=(await s.call(path)).data;
  expect((await s.call(path+'/advance',{requestId:'advance',expectedVersion:current.stateVersion,turns:3,stopOnImportant:false})).data.status).toBe('completed');
  const after=(await s.call(path+'/personnel')).data;
  expect(after.squads[0].familiarity).toBe(0);
  expect(after.operators.every((op:any)=>op.baseActivity===null)).toBe(true);
 }finally{s.db.close()}
});
