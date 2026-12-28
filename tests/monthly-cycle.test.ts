import {DatabaseSync} from 'node:sqlite';
import {copyFileSync,mkdtempSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {currentMonthTurn,daysToSameDayNextMonth,isMonthStart,nextMonthTurn} from '../packages/rules/campaign-time.ts';
import {nextHeadquartersBill} from '../packages/engine/logistics.ts';
import {seedWorld,worldTurn} from '../packages/engine/world.ts';
import {emptyOperations} from '../packages/engine/operations.ts';
import {setupImmediate as setup} from './online-helpers.ts';
// @ts-expect-error Local JavaScript adapter intentionally has no declaration file.
import {applyMigrations} from '../scripts/sqlite-d1.mjs';

const january={startDate:'2030-01-01T00:00:00.000Z'};
const starts=(calendar:Parameters<typeof isMonthStart>[0],last:number)=>
 Array.from({length:last+1},(_,turn)=>turn).filter(turn=>isMonthStart(calendar,turn));

it('meses começam no dia 1º, com 28 a 31 dias, inclusive em ano bissexto',()=>{
 expect(starts(january,365)).toEqual([31,59,90,120,151,181,212,243,273,304,334,365]);
 expect(starts({startDate:'2032-01-01T00:00:00.000Z'},60)).toEqual([31,60]);
 expect([0,30,31,58].map(turn=>[currentMonthTurn(january,turn),nextMonthTurn(january,turn)])).toEqual([[0,31],[0,31],[31,59],[31,59]]);
});
it('campanhas antigas com turnos de 6 horas também viram no dia 1º',()=>{
 // 40 turnos de 6 horas levam a 11 de janeiro; faltam 21 dias para 1º de fevereiro.
 expect(nextMonthTurn({...january,dailyFromTurn:40},40)).toBe(61);
 expect(starts({...january,dailyFromTurn:124},152)).toEqual([124,152]);
});
it('um mês de avanço vai ao mesmo dia do mês seguinte ou ao último dia dele',()=>{
 const days=(date:string)=>daysToSameDayNextMonth(new Date(date+'T00:00:00Z'));
 expect(['2030-01-01','2030-01-31','2030-02-10','2030-04-30','2030-12-15','2032-01-31'].map(days)).toEqual([31,28,28,30,31,29]);
});
it('transição do ciclo de 28 dias não cobra a sede duas vezes em poucos dias',()=>{
 const next=(last_bill_turn:number,turn=last_bill_turn,activated_turn=0)=>nextHeadquartersBill({last_bill_turn,activated_turn},turn,january);
 expect(next(28)).toBe(59);   // Paga em 29 de janeiro: próxima em 1º de março.
 expect(next(56)).toBe(90);   // Paga em 26 de fevereiro: próxima em 1º de abril.
 expect(next(308)).toBe(334); // Paga em 5 de novembro: próxima em 1º de dezembro.
 expect(next(0,5)).toBe(31);
 expect(next(31)).toBe(59);
 expect(next(0,31,31)).toBe(59);
});
it('campanha salva após a cobrança antiga: agenda, previsão e extrato usam a mesma data',async()=>{
 const s=setup();
 try{
  const g=(await s.call('/games',{requestId:'create',name:'Transition',seed:'transition'})).data,path='/games/'+g.id;
  await s.call(path+'/logistics');
  let version=0;
  const advance=async(turns:number)=>{
   const result=(await s.call(path+'/advance',{requestId:'to-'+version+'-'+turns,expectedVersion:(await s.call(path)).data.stateVersion,turns,stopOnImportant:false}));
   version++;return result;
  };
  await advance(30);
  s.db.prepare('UPDATE online_headquarters SET last_bill_turn=28').run();
  const center=(await s.call(path+'/command-center')).data;
  expect(center.agenda.find((item:any)=>item.id==='hq-maintenance').dueTurn).toBe(59);
  expect(center.advanceForecasts.find((point:any)=>point.headquartersCents>0).throughTurn).toBe(59);
  await advance(29);
  await advance(31);
  const bills=(await s.call(path+'/finances/ledger')).data.filter((entry:any)=>entry.entryType==='headquarters_maintenance');
  expect(bills.map((entry:any)=>entry.date.slice(0,10)).sort()).toEqual(['2030-03-01','2030-04-01']);
  expect((await advance(32)).status).toBe(400);
 }finally{s.db.close()}
});
it('rivais pagam o custo mensal só no dia 1º',async()=>{
 const digest=async()=>'f'.repeat(64);
 const budget=async(turn:number)=>{
  const world=await seedWorld('monthly',0,digest);
  const before=world.rivals.reduce((total,rival)=>total+rival.budget_cents,0);
  const after=(await worldTurn(world,emptyOperations(),turn,'monthly',digest)).world.rivals.reduce((total,rival)=>total+rival.budget_cents,0);
  return before-after;
 };
 expect(await budget(28)).toBe(0);
 expect(await budget(31)).toBe(600000);
});
it('migração preserva comandos e sua ordem e passa a aceitar 31 dias',()=>{
 const directory=mkdtempSync(join(tmpdir(),'monthly-')),db=new DatabaseSync(':memory:');
 try{
  for(const file of readdirSync('drizzle').filter(name=>name.endsWith('.sql')&&name<'0019'))copyFileSync(join('drizzle',file),join(directory,file));
  applyMigrations(db,directory);
  db.exec(`INSERT INTO online_games(id,owner,creation_request_id,creation_payload,name,seed,rules_version,start_date,cash_cents,reputation,status,commit_token,created_order)
   VALUES('g','o','r','{}','n','s','0.1.0','2030-01-01T00:00:00.000Z',1,1,'active','t',1)`);
  const insert=db.prepare("INSERT INTO online_commands VALUES('g',?,'{}',?,1,'completed',NULL,1,1)");
  for(const id of ['z','a','m'])insert.run(id,28);
  expect(()=>insert.run('long',31)).toThrow();
  const before=db.prepare('SELECT * FROM online_commands ORDER BY rowid').all();
  applyMigrations(db);
  expect(db.prepare('SELECT * FROM online_commands ORDER BY rowid').all()).toEqual(before);
  const current=db.prepare("INSERT INTO online_commands VALUES('g',?,'{}',?,1,'completed',NULL,1,1)");
  current.run('long',31);
  expect(()=>current.run('longer',32)).toThrow();
 }finally{db.close();rmSync(directory,{recursive:true})}
});
