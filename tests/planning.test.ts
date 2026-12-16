import {it,expect} from 'vitest';
import {setup} from './online-helpers.ts';
import {config as logisticsConfig} from '../packages/engine/logistics.ts';

it('planejamento: reserva integrantes para uma equipe e confirma transferências na ordem planejada',async()=>{
 const s=await fixture();try{
  const people=(await s.call(s.path+'/personnel')).data;
  const candidates:string[]=people.candidates.slice(0,4).map((c:any)=>c.id);
  const [original,free,nextHire,otherHire]=candidates.map(id=>'operator-'+id);
  for(const candidateId of candidates.slice(0,2))await s.action('/recruitment/hire','hire-'+candidateId,{candidateId,weeks:4});
  expect((await s.pass('initial-hires')).data.status).toBe('completed');
  const alpha=(await s.action('/squads','alpha',{name:'Alfa',memberIds:[original]})).data.squadId;
  const charlie=(await s.action('/squads','charlie',{name:'Charlie'})).data.squadId;
  for(const candidateId of candidates.slice(2))await s.action('/recruitment/hire','hire-'+candidateId,{candidateId,weeks:4});
  const current=(await s.call(s.path)).data;
  const edit=await s.call(s.path+'/squads/'+alpha,{requestId:'edit-alpha',expectedVersion:current.stateVersion,name:'Alfa',memberIds:[free,nextHire]},'owner','PATCH');
  expect(edit.data.queued).toBe(true);
  expect((await s.action('/squads','immediate-conflict',{name:'Conflito imediato',memberIds:[free]})).data.code).toBe('ALREADY_ASSIGNED');
  expect((await s.action('/squads/'+charlie+'/members','add-conflict',{operatorId:free})).data.code).toBe('ALREADY_ASSIGNED');
  expect((await s.action('/squads','planned-conflict',{name:'Conflito planejado',memberIds:[free,otherHire]})).data.code).toBe('ALREADY_ASSIGNED');
  const bravo=await s.action('/squads','bravo',{name:'Bravo',memberIds:[original,otherHire]});
  expect(bravo.data.queued).toBe(true);
  expect((await s.pass('confirm-transfer')).data.status).toBe('completed');
  const confirmed=(await s.call(s.path+'/personnel')).data.squads;
  expect(confirmed.find((team:any)=>team.id===alpha).memberIds).toEqual(expect.arrayContaining([free,nextHire]));
  expect(confirmed.find((team:any)=>team.id===bravo.data.squadId).memberIds).toEqual(expect.arrayContaining([original,otherHire]));
  expect(confirmed.flatMap((team:any)=>team.memberIds)).toHaveLength(4);
  const history=s.db.prepare('SELECT squad_id,left_turn FROM online_squad_members WHERE game_id=? AND operator_id=? ORDER BY joined_version').all(s.g.id,original);
  expect(history).toEqual([{squad_id:alpha,left_turn:expect.any(Number)},{squad_id:bravo.data.squadId,left_turn:null}]);
 }finally{s.db.close()}
});
async function fixture(hook?:(sql:string,args:any[])=>void){const s=setup(hook),g=(await s.call('/games',{requestId:'create',name:'Planning PMC',seed:'planning'})).data,path='/games/'+g.id;await s.call(path+'/logistics');await s.call(path+'/intelligence');async function action(url:string,id:string,body:any={}){const current=(await s.call(path)).data;return s.call(path+url,{requestId:id,expectedVersion:current.stateVersion,...body});}const pass=(id='turn',turns=1)=>action('/advance',id,{turns,stopOnImportant:false});return {...s,path,g,action,pass};}
it('planejamento: análise única pode ser cancelada antes do avanço e entrega no primeiro dia',async()=>{
 const s=await fixture();
 try{
  const [contract,other]=(await s.call(s.path+'/contracts')).data;
  const view=async(id=contract.id)=>(await s.call(s.path+'/intelligence?targetType=contract&targetId='+id)).data.analyses;
  const schedule=(id:string,topic='operational')=>s.action('/intelligence/analyses',id,{targetType:'contract',targetId:contract.id,topic});
  const initialCash=(await s.call(s.path)).data.cashCents;
  const queued=await schedule('study-first');
  expect(queued.status).toBe(201);
  const title='Análise operacional · '+contract.title;
  expect(queued.data).toMatchObject({title,costCents:50000,dueTurn:1});
  expect((await s.call(s.path+'/command-center')).data.pendingOrders).toContainEqual(expect.objectContaining({id:'study-first',title}));
  expect(await view()).toEqual([expect.objectContaining({topic:'operational',status:'scheduled',dueTurn:1})]);
  expect(await view(other.id)).toEqual([]);
  expect((await schedule('study-duplicate','difficulty')).data.code).toBe('ORDER_ALREADY_PENDING');
  expect((await s.action('/orders/study-first/cancel','cancel-study')).status).toBe(200);
  expect(await view()).toEqual([]);
  expect((await s.call(s.path)).data.cashCents).toBe(initialCash);
  expect((await schedule('study-final')).status).toBe(201);
  expect((await s.pass('finish-study')).data.status).toBe('completed');
  expect(await view()).toEqual([]);
  expect(s.db.prepare("SELECT id FROM online_intel_analyses WHERE target_id=?").all(contract.id)).toEqual([]);
  const current=(await s.call(s.path+'/operations')).data.contracts.find((offer:any)=>offer.id===contract.id);
  expect(current.operationalReport.collectedTurn).toBe(1);
  expect(current.intelligence.topics.risk).toMatchObject({source:'analysis',estimate:current.operationalReport.estimates.risk.estimate});
  expect(current.intelligence.topics.difficulty).toMatchObject({source:'analysis',estimate:current.operationalReport.estimates.difficulty.estimate});
  const intel=(await s.call(s.path+'/intelligence?targetType=contract&targetId='+contract.id)).data;
  expect(intel.history.every((entry:any)=>entry.source!=='analysis')).toBe(true);
  expect((await s.call(s.path+'/finances/ledger')).data.filter((entry:any)=>entry.entryType==='intelligence_analysis'))
   .toEqual([expect.objectContaining({turn:1,amountCents:-50000})]);
  expect((await s.call(s.path+'/command-center')).data.latestAdvance.events).toContainEqual(expect.objectContaining({type:'intelligence_analysis_completed',count:1}));
  expect((await schedule('study-again')).data.code).toBe('ANALYSIS_CURRENT');
 }finally{s.db.close()}
});
it('planejamento: preserva o preço de uma análise agendada antes do reajuste',async()=>{
 const s=await fixture();
 try{
  const [contract]=(await s.call(s.path+'/contracts')).data;
  const result=await s.action('/intelligence/analyses','quoted',{targetType:'contract',targetId:contract.id,topic:'operational'});
  expect(result.status).toBe(201);
  s.db.prepare('UPDATE online_pending_orders SET cost_cents=25000 WHERE id=?').run('quoted');
  expect((await s.pass('confirm-quoted')).data.status).toBe('completed');
  const ledger=(await s.call(s.path+'/finances/ledger')).data;
  expect(ledger.filter((entry:any)=>entry.entryType==='intelligence_analysis'))
   .toEqual([expect.objectContaining({amountCents:-25000})]);
 }finally{s.db.close();}
});
it('planejamento: reparo e reposição juntos exigem duas vagas e cobram uma vez',async()=>{
 const s=await fixture();
 try{
  expect((await s.action('/equipment/purchases','buy-kits',{catalogId:'medical-1',quantity:2})).status).toBe(201);
  expect((await s.pass('deliver-kits',logisticsConfig.deliveryTurns)).data.status).toBe('completed');
  s.db.prepare('UPDATE online_equipment SET condition=50,supplies=20').run();
  const view=async()=>(await s.call(s.path+'/logistics')).data;
  const [kit,other]=(await view()).inventory;
  const cost=kit.maintenanceCostCents+kit.resupplyCostCents;
  const route='/equipment/'+kit.id+'/refurbish';
  const capacityError={code:'PREPARATION_CAPACITY',message:'Todas as vagas do Depósito para reparo e reposição de kits estão ocupadas.'};
  expect((await view()).preparationCapacity).toBe(1);
  expect((await s.action(route,'only-one-slot')).data).toMatchObject(capacityError);
  expect((await view()).pendingOrders).toEqual([]);

  const depot=(await view()).modules.find((m:any)=>m.type==='depot');
  expect((await s.action('/headquarters/modules/depot/upgrade','upgrade-depot')).status).toBe(201);
  expect((await s.pass('upgrade-finish',depot.upgradeTurns)).data.status).toBe('completed');
  expect((await view()).preparationCapacity).toBe(2);
  s.db.prepare("UPDATE online_equipment SET status='available',task=NULL,due_turn=NULL,condition=50,supplies=20").run();
  const otherRepair='/equipment/'+other.id+'/maintenance';
  expect((await s.action(otherRepair,'single-service')).status).toBe(201);
  expect((await s.action(route,'one-slot-left')).data).toMatchObject(capacityError);
  expect((await s.action('/orders/single-service/cancel','cancel-single')).status).toBe(200);

  const before=(await s.call(s.path)).data;
  const dueTurn=before.currentTurn+logisticsConfig.serviceTurns;
  const command={requestId:'combined',expectedVersion:before.stateVersion};
  expect(kit.refurbishCostCents).toBe(cost);

  const queued=await s.call(s.path+route,command);
  expect(queued.status).toBe(201);
  expect(queued.data).toMatchObject({queued:true,costCents:0,dueTurn,cashCents:before.cashCents});
  expect((await s.call(s.path+route,command)).data).toEqual(queued.data);
  expect((await view()).pendingOrders).toMatchObject([{id:'combined',kind:'refurbish',costCents:0}]);
  expect((await s.action(otherRepair,'blocked-by-queued-service')).data).toMatchObject(capacityError);
  expect((await view()).inventory[0]).toMatchObject({status:'available',condition:50,supplies:20});

  expect((await s.pass('service-start',logisticsConfig.serviceTurns-1)).data.status).toBe('completed');
  expect((await view()).inventory[0]).toMatchObject({status:'maintenance',task:'refurbish',dueTurn,condition:88,supplies:80});
  expect((await s.action(otherRepair,'blocked-by-active-service')).data).toMatchObject(capacityError);
  expect((await s.call(s.path+'/command-center')).data.agenda).toContainEqual(expect.objectContaining({
   id:kit.id,title:expect.stringContaining('reparo e reposição'),dueTurn
  }));
  expect((await s.pass('service-finish')).data.status).toBe('completed');
  expect((await view()).inventory[0]).toMatchObject({status:'available',condition:100,supplies:100,refurbishCostCents:0});
  expect((await s.call(s.path)).data.cashCents).toBe(before.cashCents-cost);
  const ledger=(await s.call(s.path+'/finances/ledger')).data;
  expect(ledger.filter((e:any)=>e.entryType==='equipment_refurbish')).toEqual(expect.arrayContaining([
   expect.objectContaining({amountCents:-Math.ceil(cost/logisticsConfig.serviceTurns),turn:before.currentTurn+1}),
   expect.objectContaining({amountCents:-Math.ceil(cost/logisticsConfig.serviceTurns),turn:dueTurn}),
  ]));
  expect((await view()).inventory[1]).toMatchObject({status:'maintenance',task:'refurbish'});
  await s.pass('finish-automatic',logisticsConfig.serviceTurns);
  expect((await s.action(route,'unnecessary')).data.code).toBe('SERVICE_UNNECESSARY');
 }finally{s.db.close()}
});
it('planejamento: compra não debita nem cria kit; remoção é livre e idempotente',async()=>{const s=await fixture();try{const before=(await s.call(s.path)).data;const queued=await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});expect(queued.status).toBe(201);expect(queued.data).toMatchObject({queued:true,costCents:180000,cashCents:before.cashCents});expect((await s.call(s.path+'/logistics')).data.inventory).toHaveLength(0);const center=(await s.call(s.path+'/command-center')).data;expect(center.pendingOrders).toHaveLength(1);expect(center.projectedCashCents).toBe(before.cashCents-180000);const cancelled=await s.action('/orders/buy/cancel','cancel');expect(cancelled.status).toBe(200);expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(0);await s.pass();expect((await s.call(s.path)).data.cashCents).toBe(before.cashCents);expect((await s.call(s.path+'/logistics')).data.inventory).toHaveLength(0);}finally{s.db.close()}});
it('planejamento: primeiro turno cobra uma vez, inicia entrega e lote/retry não repetem',async()=>{const s=await fixture();try{const g=(await s.call(s.path)).data;await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:2});const command={requestId:'advance',expectedVersion:(await s.call(s.path)).data.stateVersion,turns:4,stopOnImportant:false};const a=await s.call(s.path+'/advance',command);expect(a.data).toMatchObject({processedTurns:4,status:'completed'});expect((await s.call(s.path+'/advance',command)).data).toEqual(a.data);expect((await s.call(s.path)).data.cashCents).toBe(g.cashCents-360000);expect((await s.call(s.path+'/logistics')).data.inventory.every((k:any)=>k.ready)).toBe(true);const ledger=(await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='equipment_purchase');expect(ledger).toHaveLength(1);expect(ledger[0].turn).toBe(1);expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(0);expect((await s.action('/orders/buy/cancel','late-cancel')).data.code).toBe('ORDER_NOT_PENDING');}finally{s.db.close()}});
it('planejamento: conjunto inválido não confirma nenhuma ordem nem avança',async()=>{const s=await fixture();try{await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});await s.action('/headquarters/modules/depot/upgrade','upgrade');s.db.prepare('UPDATE online_games SET cash_cents=1').run();const a=await s.pass();expect(a.status).toBe(422);expect(a.data.code).toBe('PENDING_ORDER_INVALID');expect((await s.call(s.path)).data.currentTurn).toBe(0);const l=(await s.call(s.path+'/logistics')).data;expect(l.inventory).toHaveLength(0);expect(l.modules.every((m:any)=>m.targetLevel===null)).toBe(true);expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(2);expect((await s.call(s.path+'/finances/ledger')).data).toHaveLength(1);}finally{s.db.close()}});
it('planejamento: falha SQL no commit reverte ordens, caixa, ledger, atividades e turno',async()=>{let fail=false;const s=await fixture((sql)=>{if(fail&&sql.startsWith('INSERT INTO online_turn_summaries'))throw Error('injected');});try{await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});const before=(await s.call(s.path)).data;fail=true;const r=await s.pass();expect(r.data).toMatchObject({status:'failed',processedTurns:0,currentTurn:0});expect((await s.call(s.path)).data.cashCents).toBe(before.cashCents);expect((await s.call(s.path+'/logistics')).data.inventory).toHaveLength(0);expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(1);fail=false;const resumed=await s.call(s.path+'/advances/turn/resume',{expectedVersion:before.stateVersion});expect(resumed.data.status).toBe('completed');expect((await s.call(s.path+'/logistics')).data.inventory).toHaveLength(1);}finally{s.db.close()}});
it('planejamento: valida capacidade e custo acumulados das ordens e isola usuários',async()=>{const s=await fixture();try{expect((await s.action('/equipment/purchases','first',{catalogId:'combat-1',quantity:2})).status).toBe(201);expect((await s.action('/equipment/purchases','over',{catalogId:'combat-1',quantity:1})).data.code).toBe('DEPOT_CAPACITY');expect((await s.call(s.path+'/orders',undefined,'intruder')).status).toBe(404);expect((await s.call(s.path+'/orders/first/cancel',{requestId:'bad',expectedVersion:0},'intruder')).status).toBe(404);}finally{s.db.close()}});
it('planejamento: contratação e equipe confirmam juntas; organização posterior é imediata',async()=>{const s=await fixture();try{const p=(await s.call(s.path+'/personnel')).data;for(let i=0;i<2;i++)expect((await s.action('/recruitment/hire','hire'+i,{candidateId:p.candidates[i].id,weeks:4})).data.queued).toBe(true);const ids=p.candidates.slice(0,2).map((c:any)=>'operator-'+c.id);expect((await s.action('/squads','before-hire',{name:'Alpha',memberIds:ids})).data.queued).toBe(true);expect((await s.action('/operators/'+ids[0]+'/activities','train',{type:'training',attribute:'combat'})).data.code).toBe('TRAINING_AUTOMATIC');expect((await s.call(s.path+'/personnel')).data.operators).toHaveLength(0);expect((await s.pass()).data.status).toBe('completed');const current=(await s.call(s.path)).data;const saved=await s.call(s.path+'/squads/squad-before-hire',{requestId:'squad',expectedVersion:current.stateVersion,name:'Alpha',memberIds:ids,leaderId:ids[0],deputyId:ids[1]},'owner','PATCH');expect(saved.data.action).toBe('squad_update');expect(saved.data.currentTurn).toBe(1);const after=(await s.call(s.path+'/personnel')).data;expect(after.operators).toHaveLength(2);expect(after.squads).toHaveLength(1);expect(after.operators.find((o:any)=>o.id===ids[0])).toMatchObject({availability:'available',baseActivity:'team_training'});expect(after.squads[0].familiarity).toBe(1);}finally{s.db.close()}});
it('planejamento: análise só é paga e iniciada na confirmação',async()=>{const s=await fixture();try{const before=(await s.call(s.path)).data;const a=await s.action('/intelligence/analyses','analysis',{targetType:'region',targetId:'valdoria',topic:'security'});expect(a.status).toBe(201);expect(a.data.title).toBe('Análise de segurança · República de Valdoria');expect((s.db.prepare('SELECT count(*) n FROM online_intel_analyses').get() as any).n).toBe(0);expect((await s.call(s.path)).data.cashCents).toBe(before.cashCents);expect((await s.pass()).data.status).toBe('completed');expect((s.db.prepare("SELECT count(*) n FROM online_intel_analyses WHERE status='pending'").get() as any).n).toBe(1);expect((await s.call(s.path+'/command-center')).data.agenda.some((a:any)=>a.title.includes('Análise'))).toBe(true);}finally{s.db.close()}});
it('planejamento: aceite e envio de missão confirmam juntos sem reserva antecipada',async()=>{const s=await fixture();try{const people=(await s.call(s.path+'/personnel')).data;for(let n=0;n<2;n++)await s.action('/recruitment/hire','hire'+n,{candidateId:people.candidates[n].id,weeks:4});const ids=people.candidates.slice(0,2).map((c:any)=>'operator-'+c.id);await s.action('/equipment/purchases','kit',{catalogId:'combat-1',quantity:1});expect((await s.pass('prepare',4)).data.status).toBe('completed');expect((await s.action('/squads','alpha',{name:'Alpha',memberIds:ids,leaderId:ids[0],deputyId:ids[1]})).data.action).toBe('squad_create');const contract=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='security'&&c.source==='commercial'&&c.minimumOperators===2);s.db.prepare('UPDATE online_contracts SET risk=1,difficulty=1 WHERE id=?').run(contract.id);const accepted=await s.action('/contracts/'+contract.id+'/accept','accept');expect(accepted.status).toBe(200);const body={squadId:'squad-alpha',memberIds:ids,leaderId:ids[0],deputyId:ids[1],reinforcementIds:[],equipmentIds:['kit-kit-0']};const started=await s.action('/contracts/'+contract.id+'/start','start',body);expect(started.data,JSON.stringify(started.data)).toMatchObject({queued:true});expect((await s.call(s.path+'/squads/squad-alpha',{requestId:'blocked-edit',expectedVersion:(await s.call(s.path)).data.stateVersion,name:'Changed'},'owner','PATCH')).data.code).toBe('SQUAD_PENDING_ORDER');expect((s.db.prepare('SELECT count(*) n FROM online_missions').get() as any).n).toBe(0);expect((await s.call(s.path+'/logistics')).data.inventory[0].status).toBe('available');const r=await s.pass('launch');expect(r.data.status).toBe('completed');expect((s.db.prepare('SELECT count(*) n FROM online_missions').get() as any).n).toBe(1);expect((await s.call(s.path+'/logistics')).data.inventory[0].status).toBe('in_use');const ledger=(await s.call(s.path+'/finances/ledger')).data;expect(ledger.reduce((n:number,e:any)=>n+e.amountCents,0)).toBe((await s.call(s.path)).data.cashCents);}finally{s.db.close()}});
it('planejamento: duas confirmações concorrentes do mesmo lote não duplicam cobrança',async()=>{const s=await fixture();try{await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});const command={requestId:'same',expectedVersion:(await s.call(s.path)).data.stateVersion,turns:4,stopOnImportant:false};const [a,b]=await Promise.all([s.call(s.path+'/advance',command),s.call(s.path+'/advance',command)]);expect(a.data).toEqual(b.data);expect(a.data.currentTurn).toBe(4);expect((await s.call(s.path+'/logistics')).data.inventory).toHaveLength(1);expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='equipment_purchase')).toHaveLength(1);}finally{s.db.close()}});
it('recrutamento sinaliza ordem agendada e libera candidato após remoção',async()=>{const s=await fixture();try{
 const initial=(await s.call(s.path+'/personnel')).data,candidate=initial.candidates[0];
 expect(candidate.scheduledOrderId).toBeNull();
 await s.action('/recruitment/hire','queued-hire',{candidateId:candidate.id,weeks:4});
 const queued=(await s.call(s.path+'/personnel')).data;
 expect(queued.candidates.find((c:any)=>c.id===candidate.id).scheduledOrderId).toBe('queued-hire');
 expect(queued.operators).toHaveLength(0);
 expect((await s.action('/recruitment/hire','duplicate-hire',{candidateId:candidate.id,weeks:4})).data.code).toBe('ORDER_ALREADY_PENDING');
 expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(1);
 await s.action('/orders/queued-hire/cancel','undo-hire');
 expect((await s.call(s.path+'/personnel')).data.candidates.find((c:any)=>c.id===candidate.id).scheduledOrderId).toBeNull();
 expect((await s.action('/recruitment/hire','new-hire',{candidateId:candidate.id,weeks:8})).data.queued).toBe(true);
 }finally{s.db.close()}});

it('equipes: criar, editar e desfazer são imediatos, sem custo ou avanço, com repetição idempotente',async()=>{
 const s=await fixture();try{
  const before=(await s.call(s.path)).data;
  const command={requestId:'instant',expectedVersion:before.stateVersion,name:'Alpha'};
  const created=await s.call(s.path+'/squads',command);
  expect(created.status).toBe(201);expect(created.data).toMatchObject({action:'squad_create',currentTurn:before.currentTurn,cashCents:before.cashCents});
  expect((await s.call(s.path+'/squads',command)).data).toEqual(created.data);
  expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(0);
  let g=(await s.call(s.path)).data;
  expect((await s.call(s.path+'/squads/squad-instant',{requestId:'edit',expectedVersion:g.stateVersion,name:'Bravo'},'owner','PATCH')).status).toBe(200);
  expect((await s.call(s.path+'/personnel')).data.squads[0].name).toBe('Bravo');
  g=(await s.call(s.path)).data;
  expect((await s.call(s.path+'/squads/squad-instant',{requestId:'delete',expectedVersion:g.stateVersion},'owner','DELETE')).status).toBe(200);
  expect((await s.call(s.path+'/personnel')).data.squads).toHaveLength(0);
  expect((await s.call(s.path)).data).toMatchObject({currentTurn:before.currentTurn,cashCents:before.cashCents});
 }finally{s.db.close()}
});

it('equipes: integrantes e liderança mudam sem turno; desfazer preserva operadores',async()=>{
 const s=await fixture();try{
  const p=(await s.call(s.path+'/personnel')).data;
  for(let i=0;i<2;i++)await s.action('/recruitment/hire','hire'+i,{candidateId:p.candidates[i].id,weeks:4});
  await s.pass();const before=(await s.call(s.path)).data,ids=p.candidates.slice(0,2).map((c:any)=>'operator-'+c.id);
  await s.action('/squads','empty',{name:'Alpha'});
  for(const operatorId of ids)expect((await s.action('/squads/squad-empty/members','add'+operatorId,{operatorId})).status).toBe(200);
  let g=(await s.call(s.path)).data;
  expect((await s.call(s.path+'/squads/squad-empty',{requestId:'leader',expectedVersion:g.stateVersion,name:'Bravo',memberIds:ids,leaderId:ids[1]},'owner','PATCH')).status).toBe(200);
  expect((await s.call(s.path+'/personnel')).data.squads[0]).toMatchObject({name:'Bravo',leaderId:ids[1],memberIds:ids});
  g=(await s.call(s.path)).data;
  expect((await s.call(s.path+'/squads/squad-empty/members/'+ids[1],{requestId:'remove',expectedVersion:g.stateVersion},'owner','DELETE')).status).toBe(200);
  g=(await s.call(s.path)).data;
  expect((await s.call(s.path+'/squads/squad-empty',{requestId:'disband',expectedVersion:g.stateVersion},'owner','DELETE')).status).toBe(200);
  const after=(await s.call(s.path+'/personnel')).data;expect(after.squads).toHaveLength(0);expect(after.operators).toHaveLength(2);
  expect((await s.call(s.path)).data).toMatchObject({currentTurn:before.currentTurn,cashCents:before.cashCents});
  expect((await s.call(s.path+'/orders')).data.orders).toHaveLength(0);
 }finally{s.db.close()}
});

it('aceite administrativo atualiza o contrato imediatamente e não ocupa a fila',async()=>{const s=await fixture();try{const c=(await s.call(s.path+'/contracts')).data[0],url='/contracts/'+c.id+'/accept',before=(await s.call(s.path)).data,body={requestId:'accept-now',expectedVersion:before.stateVersion};const first=await s.call(s.path+url,body);expect(first.data).toMatchObject({action:'accept',currentTurn:0});expect(first.data.queued).toBeUndefined();expect((await s.call(s.path+url,body)).data).toEqual(first.data);const view=(await s.call(s.path+'/operations')).data;expect(view.pendingOrders).toHaveLength(0);expect(view.contracts.find((x:any)=>x.id===c.id)).toMatchObject({status:'accepted',mobilizationDueTurn:8});expect((await s.action('/contracts/'+c.id+'/cancel','cancel-now')).data.action).toBe('cancel');expect((await s.call(s.path)).data.currentTurn).toBe(0);}finally{s.db.close()}});
it('compras adicionais permanecem permitidas e visíveis na logística',async()=>{const s=await fixture();try{for(const id of ['buy-one','buy-two'])expect((await s.action('/equipment/purchases',id,{catalogId:'combat-1',quantity:1})).data.queued).toBe(true);expect((await s.call(s.path+'/logistics')).data.pendingOrders.filter((o:any)=>o.kind==='purchase')).toHaveLength(2);}finally{s.db.close()}});

it('livro-razão descreve compra e contratação confirmadas sem mudar valores ou misturar campanhas',async()=>{const s=await fixture();try{const person=(await s.call(s.path+'/personnel')).data.candidates[0];await s.action('/recruitment/hire','ledger-hire',{candidateId:person.id,weeks:4});await s.action('/equipment/purchases','ledger-kit',{catalogId:'combat-1',quantity:1});expect((await s.call(s.path+'/finances/ledger')).data).toHaveLength(1);await s.pass();const rows=(await s.call(s.path+'/finances/ledger')).data;const hire=rows.find((r:any)=>r.entryType==='signing_bonus'),purchase=rows.find((r:any)=>r.entryType==='equipment_purchase');expect(hire.description).toBe('Bônus de contratação');expect(hire.detail).toContain(person.name);expect(hire.date).toBe('2030-01-07T00:00:00.000Z');expect(purchase.detail).toContain('Comprar 1 kit');expect(purchase.amountCents).toBe(-180000);expect(rows.reduce((n:number,r:any)=>n+r.amountCents,0)).toBe((await s.call(s.path)).data.cashCents);expect((await s.call(s.path+'/finances/ledger',undefined,'intruder')).status).toBe(404);}finally{s.db.close()}});

it('vendas: agenda kit e veículo, credita o caixa uma vez e preserva o histórico',async()=>{
 const s=await fixture();try{
  await s.action('/equipment/purchases','sale-buy-kit',{catalogId:'combat-1',quantity:1});
  await s.action('/garage/purchases','sale-buy-vehicle',{catalogId:'car-1'});
  expect((await s.pass('sale-delivery',4)).data.status).toBe('completed');
  s.db.prepare("UPDATE online_equipment SET condition=80,supplies=80,status='available',task=NULL,due_turn=NULL WHERE id='kit-sale-buy-kit-0'").run();
  s.db.prepare("UPDATE online_vehicles SET condition=80,status='available',due_turn=NULL WHERE id='vehicle-sale-buy-vehicle'").run();
  const before=(await s.call(s.path)).data.cashCents;
  const kit=await s.action('/equipment/kit-sale-buy-kit-0/sell','sell-kit');
  const vehicle=await s.action('/garage/vehicle-sale-buy-vehicle/sell','sell-vehicle');
  expect(kit.data).toMatchObject({queued:true,costCents:-72000});
  expect(vehicle.data).toMatchObject({queued:true,costCents:-100000});
  expect((await s.action('/equipment/kit-sale-buy-kit-0/sell','sell-again')).data.code).toBe('ORDER_ALREADY_PENDING');
  expect((await s.call(s.path)).data.cashCents).toBe(before);
  expect((await s.pass('sale-complete')).data.status).toBe('completed');
  const view=(await s.call(s.path+'/logistics')).data;
  expect(view.inventory).toHaveLength(0);expect(view.garage.fleet).toHaveLength(0);
  expect((await s.call(s.path)).data.cashCents).toBe(before+172000);
  const ledger=(await s.call(s.path+'/finances/ledger')).data;
  expect(ledger.filter((e:any)=>['equipment_sale','vehicle_sale'].includes(e.entryType))).toHaveLength(2);
  expect(s.db.prepare("SELECT count(*) n FROM online_equipment WHERE id='kit-sale-buy-kit-0'").get()).toMatchObject({n:1});
  expect(s.db.prepare("SELECT count(*) n FROM online_vehicles WHERE id='vehicle-sale-buy-vehicle'").get()).toMatchObject({n:1});
 }finally{s.db.close()}
});

it('vendas: não permite vender itens em entrega e permite cancelar venda planejada',async()=>{
 const s=await fixture();try{
  await s.action('/equipment/purchases','sale-wait-kit',{catalogId:'combat-1',quantity:1});
  await s.pass('sale-start-delivery');
  expect((await s.action('/equipment/kit-sale-wait-kit-0/sell','sale-too-early')).data.code).toBe('KIT_UNAVAILABLE');
  await s.pass('sale-finish-delivery',3);
  expect((await s.action('/equipment/kit-sale-wait-kit-0/sell','sale-cancelled')).data.queued).toBe(true);
  await s.action('/orders/sale-cancelled/cancel','sale-cancel-order');
  await s.pass('sale-after-cancel');
  expect((await s.call(s.path+'/logistics')).data.inventory).toHaveLength(1);
 }finally{s.db.close()}
});

it.each(['maintenance','resupply','refurbish'])('vende kit em serviço de %s e libera a vaga sem cobrança posterior',async(task)=>{
 const s=await fixture();try{
  await s.action('/equipment/purchases','service-sale-buy',{catalogId:'combat-1',quantity:1});
  await s.pass('service-sale-delivery',4);
  s.db.prepare("UPDATE online_equipment SET condition=80,supplies=80,status='available',task=NULL,due_turn=NULL WHERE id='kit-service-sale-buy-0'").run();
  await s.action('/equipment/kit-service-sale-buy-0/'+task,'service-sale-start');
  await s.pass('service-sale-service');
  const before=(await s.call(s.path+'/logistics')).data;
  const kit=before.inventory.find((k:any)=>k.id==='kit-service-sale-buy-0');
  expect(kit.status).toBe('maintenance');
  const price=Math.floor(kit.priceCents*kit.condition/200);
  expect((await s.action('/equipment/'+kit.id+'/sell','service-sale')).data).toMatchObject({queued:true,costCents:-price});
  const cash=(await s.call(s.path)).data.cashCents;
  await s.pass('service-sale-complete');
  const after=(await s.call(s.path+'/logistics')).data;
  expect(after.inventory.some((k:any)=>k.id===kit.id)).toBe(false);
  expect((await s.call(s.path)).data.cashCents).toBe(cash+price);
  expect(after.preparationCapacity).toBe(before.preparationCapacity);
 }finally{s.db.close()}
});
