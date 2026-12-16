import {it,expect} from 'vitest';
import {setupImmediate as setup} from './online-helpers.ts';

it('alinha salários ao dia 1 em partidas existentes e respeita a duração dos meses',async()=>{
 const s=setup();
 try{
  const game=(await s.call('/games',{requestId:'create',name:'Payroll',seed:'payroll'})).data;
  const path='/games/'+game.id;
  let personnel=(await s.call(path+'/personnel')).data;
  await s.call(path+'/recruitment/hire',{requestId:'hire',expectedVersion:personnel.stateVersion,candidateId:personnel.candidates[0].id});
  s.db.prepare('UPDATE online_employment SET next_pay_turn=28 WHERE game_id=?').run(game.id);
  personnel=(await s.call(path+'/personnel')).data;
  expect(personnel.operators[0].employment.next_pay_turn).toBe(31);
  const advance=async(turns:number,id:string)=>{const g=(await s.call(path)).data;return s.call(path+'/advance',{requestId:id,expectedVersion:g.stateVersion,turns,stopOnImportant:false});};
  await advance(28,'first');
  expect((await s.call(path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='salary_payment')).toHaveLength(0);
  await advance(3,'month');
  let entries=(await s.call(path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='salary_payment');
  expect(entries).toHaveLength(1);expect(entries[0].turn).toBe(31);
  expect((await s.call(path+'/personnel')).data.operators[0].employment.next_pay_turn).toBe(59);
  await advance(28,'february');
  entries=(await s.call(path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='salary_payment');
  expect(entries.map((e:any)=>e.turn).sort((a:number,b:number)=>a-b)).toEqual([31,59]);
 }finally{s.db.close()}
});
