import {it,expect} from 'vitest';
import {offers} from '../packages/engine/operations.ts';
import {setupImmediate as setup,setup as setupQueued} from './online-helpers.ts';
import {seedLogistics,stageEquipment,equipmentStageEffects,purchasableKits,transportLoadCapacity,facilitiesFinance,config,catalog,missionLoad} from '../packages/engine/logistics.ts';
it('logística: agendamento reserva a vaga do Depósito até a conclusão ou remoção da ordem',async()=>{
 const s=setupQueued();
 try{
  const game=(await s.call('/games',{requestId:'create',name:'Logistics PMC',seed:'logistics-qa'})).data;
  const path='/games/'+game.id;
  const view=async()=>(await s.call(path+'/logistics')).data;
  const action=async(route:string,requestId:string,body={})=>{
   const {stateVersion}=await view();
   return s.call(path+route,{requestId,expectedVersion:stateVersion,...body});
  };
  const advance=(turns:number,id:string)=>action('/advance',id,{turns,stopOnImportant:false});
  expect(await view()).toMatchObject({loadCapacity:6,preparationCapacity:1,nextPreparationCapacity:2});
  await action('/equipment/purchases','purchase',{catalogId:'medical-1',quantity:2});
  await advance(4,'delivery');
  const [a,b]=(await view()).inventory;
  s.db.prepare('UPDATE online_equipment SET supplies=50').run();
  expect((await action('/equipment/'+a.id+'/resupply','first')).data).toMatchObject({queued:true,dueTurn:8});
  expect((await view()).pendingOrders).toMatchObject([{scope:'logistics',kind:'resupply',target:a.id,dueTurn:8}]);
  expect((await action('/equipment/'+b.id+'/resupply','full')).data).toMatchObject({code:'PREPARATION_CAPACITY',message:expect.stringContaining('Depósito')});
  await action('/orders/first/cancel','cancel');
  expect((await action('/equipment/'+b.id+'/resupply','second')).data).toMatchObject({queued:true});
  await advance(1,'start');
  expect((await view()).inventory[1]).toMatchObject({status:'maintenance',dueTurn:8});
  expect((await view()).pendingOrders).toHaveLength(0);
  await advance(3,'finish');
  expect((await view()).inventory[0]).toMatchObject({status:'maintenance',task:'resupply',dueTurn:12});
  expect((await action('/headquarters/modules/depot/upgrade','upgrade')).data).toMatchObject({queued:true});
  await advance(1,'begin-upgrade');
  expect(await view()).toMatchObject({loadCapacity:6,preparationCapacity:1,nextPreparationCapacity:2});
  await advance(5,'finish-upgrade');
  expect(await view()).toMatchObject({loadCapacity:12,preparationCapacity:2,nextPreparationCapacity:3});
 }finally{s.db.close()}
});
async function fixture(hook?: (sql:string,args:any[])=>void,activate=true){const s=setup(hook),g=(await s.call('/games',{requestId:'create',name:'Logistics PMC',seed:'logistics-qa'})).data,path='/games/'+g.id;if(activate)expect((await s.call(path+'/logistics')).status).toBe(200);async function action(url:string,id:string,extra:any={}){const g=(await s.call(path)).data;return s.call(path+url,{requestId:id,expectedVersion:g.stateVersion,...extra})}const advance=(turns:number,id='advance')=>action('/advance',id,{turns,stopOnImportant:false});const view=async()=>(await s.call(path+'/logistics')).data;return {...s,g,path,action,advance,view};}
it('depósito: kits de nível superior respeitam a capacidade incluindo compras agendadas',async()=>{
 const s=setupQueued();
 try{
  const game=(await s.call('/games',{requestId:'create',name:'Depot PMC',seed:'depot'})).data,path='/games/'+game.id;
  const view=async()=>(await s.call(path+'/logistics')).data;
  const action=async(route:string,requestId:string,body:any={})=>s.call(path+route,{requestId,expectedVersion:(await view()).stateVersion,...body});
  expect((await action('/equipment/purchases','advanced',{catalogId:'combat-3',quantity:1})).data.queued).toBe(true);
  expect((await action('/equipment/purchases','too-much',{catalogId:'medical-1',quantity:1})).data.code).toBe('DEPOT_CAPACITY');
  expect((await action('/equipment/purchases','fits',{catalogId:'communication-1',quantity:1})).data.queued).toBe(true);
  await action('/advance','confirm',{turns:1,stopOnImportant:false});
  expect(await view()).toMatchObject({load:6,loadCapacity:6});
 }finally{s.db.close()}
});
async function crew(s:Awaited<ReturnType<typeof fixture>>,size=2){for(let i=0;i<size;i++){const p=(await s.call(s.path+'/personnel')).data;expect((await s.action('/recruitment/hire','hire-'+i,{candidateId:p.candidates[0].id,weeks:4})).status).toBe(201)}const p=(await s.call(s.path+'/personnel')).data,ids=p.operators.map((o:any)=>o.id);const squad=(await s.action('/squads','squad',{name:'Alfa',memberIds:ids,leaderId:ids[0],deputyId:ids[1]})).data.squadId;return {ids,squad,plan:{squadId:squad,memberIds:ids,reinforcementIds:[],leaderId:ids[0],deputyId:ids[1]}};}
async function mission(s:Awaited<ReturnType<typeof fixture>>){const formation=await crew(s);await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});await s.advance(4,'delivery');const kit=(await s.view()).inventory[0],c=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='security');s.db.prepare('UPDATE online_contracts SET difficulty=1,risk=1 WHERE id=?').run(c.id);await s.action('/contracts/'+c.id+'/accept','accept');return {...formation,c,kit,plan:{...formation.plan,equipmentIds:[kit.id]}};}
it('catálogo novo tem seis categorias e bônus apenas para o especialista compatível',()=>{
 expect(new Set(purchasableKits.map(k=>k.category))).toEqual(new Set(['combat','sniper','explosives','drone','medical','communication']));
 for(const [category,specialist,type,stage] of [['sniper','sniper','security',2],['explosives','explosives','recovery',2],['drone','drone','reconnaissance',1]]){
  const kit={id:category,catalog_id:category+'-1',condition:100,supplies:100};
  const base=equipmentStageEffects([kit],stage,type,new Set()).capacity;
  expect(base).toBeGreaterThan(0);
  expect(equipmentStageEffects([kit],stage,type,new Set([specialist])).capacity).toBeCloseTo(base*1.2);
 }
 const radio={id:'radio',catalog_id:'communication-1',condition:100,supplies:100};
 expect(equipmentStageEffects([radio],0,'security',new Set(['leader'])).capacity).toBe(equipmentStageEffects([radio],0,'security',new Set()).capacity);
});
it('logística: inicializa uma sede, seis módulos e catálogo 6×3; owner isolado',async()=>{const s=await fixture();try{const v=await s.view();expect(v.modules).toHaveLength(6);expect(v.facilityOccupancy).toEqual({administration:0,operations:0,training:0,infirmary:0});expect(v.catalog).toHaveLength(18);expect(v.inventory).toHaveLength(0);expect(v.modules.every((m:any)=>m.level===(m.type==='intelligence'?0:1))).toBe(true);expect((await s.call(s.path+'/equipment/catalog')).data).toHaveLength(18);expect((await s.call(s.path+'/logistics',undefined,'intruder')).status).toBe(404);expect(v.loadCapacity).toBe(6);expect((await s.call(s.path+'/personnel')).data).toMatchObject({capacity:4,recoveryCapacity:2});}finally{s.db.close()}});
it('logística: compra paga uma vez e libera somente após entrega',async()=>{const s=await fixture();try{const g=(await s.call(s.path)).data,command={requestId:'buy',expectedVersion:g.stateVersion,catalogId:'combat-1',quantity:2};const a=await s.call(s.path+'/equipment/purchases',command);expect(a.status).toBe(201);expect((await s.call(s.path+'/equipment/purchases',command)).data).toEqual(a.data);expect((await s.view()).inventory.every((k:any)=>k.status==='in_delivery')).toBe(true);expect((await s.call(s.path)).data.cashCents).toBe(g.cashCents-360000);await s.advance(3,'three');expect((await s.view()).inventory[0].ready).toBe(false);await s.advance(1,'four');expect((await s.view()).inventory.every((k:any)=>k.ready)).toBe(true);expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='equipment_purchase')).toHaveLength(1);}finally{s.db.close()}});
it('logística: valida caixa, carga, catálogo e quantidade antes de gravar',async()=>{const s=await fixture();try{expect((await s.action('/equipment/purchases','overload',{catalogId:'combat-1',quantity:7})).data.code).toBe('DEPOT_CAPACITY');expect((await s.action('/equipment/purchases','missing',{catalogId:'none',quantity:1})).status).toBe(422);expect((await s.action('/equipment/purchases','zero',{catalogId:'combat-1',quantity:0})).status).toBe(400);s.db.prepare('UPDATE online_games SET cash_cents=1').run();expect((await s.action('/equipment/purchases','poor',{catalogId:'combat-1',quantity:1})).data.code).toBe('INSUFFICIENT_CASH');expect((await s.view()).inventory).toHaveLength(0);}finally{s.db.close()}});
it('logística: reparo e reposição são separados com custo, prazo e vagas',async()=>{const s=await fixture();try{await s.action('/equipment/purchases','buy',{catalogId:'medical-1',quantity:2});await s.advance(4);let v=await s.view(),[a,b]=v.inventory;s.db.prepare('UPDATE online_equipment SET condition=50,supplies=20').run();v=await s.view();const cost=v.inventory[0].maintenanceCostCents;expect((await s.action('/equipment/'+a.id+'/maintenance','repair')).data.costCents).toBe(0);expect((await s.action('/equipment/'+b.id+'/resupply','blocked')).data.code).toBe('PREPARATION_CAPACITY');await s.advance(4,'repaired');v=await s.view();expect(v.inventory[0]).toMatchObject({condition:100,supplies:20,status:'available'});await s.advance(8,'supplied');expect((await s.view()).inventory[0]).toMatchObject({condition:100,supplies:100,status:'available'});}finally{s.db.close()}});
it('logística: planejamento exige kits, não reserva e início congela a alocação',async()=>{const s=await fixture();try{const f=await mission(s);expect((await s.call(s.path+'/contracts/'+f.c.id+'/plan',f.plan)).data).toMatchObject({load:3,loadCapacity:4,operatorCapacity:8,equipmentIds:[f.kit.id]});expect((await s.view()).inventory[0].status).toBe('available');expect((await s.action('/contracts/'+f.c.id+'/start','without',{...f.plan,equipmentIds:[]})).data.code).toBe('EQUIPMENT_REQUIRED');const started=await s.action('/contracts/'+f.c.id+'/start','start',f.plan);expect(started.status).toBe(201);expect((await s.view()).inventory[0].status).toBe('reserved');expect((await s.action('/equipment/'+f.kit.id+'/maintenance','busy')).data.code).toBe('KIT_UNAVAILABLE');const snap=(s.db.prepare('SELECT snapshot_json FROM online_mission_equipment').get() as any).snapshot_json;await s.advance(1,'stage');expect((await s.view()).inventory[0]).toMatchObject({status:'in_use',condition:97,supplies:92});expect((s.db.prepare('SELECT snapshot_json FROM online_mission_equipment').get() as any).snapshot_json).toBe(snap);}finally{s.db.close()}});
it('logística: conclusão devolve kit desgastado sem cobrança de consumo',async()=>{const s=await fixture();try{const f=await mission(s);const m=(await s.action('/contracts/'+f.c.id+'/start','start',f.plan)).data.missionId;await s.advance(4,'complete');expect((await s.call(s.path+'/missions/'+m)).data.status).toBe('completed');expect((await s.view()).inventory[0]).toMatchObject({status:'maintenance',task:'resupply',condition:88,supplies:68,missionId:null});const rows=(await s.call(s.path+'/finances/ledger')).data;expect(rows.filter((e:any)=>e.entryType==='equipment_purchase')).toHaveLength(1);expect(rows.some((e:any)=>e.entryType==='equipment_consumption')).toBe(false);expect(rows.reduce((n:number,e:any)=>n+e.amountCents,0)).toBe((await s.call(s.path)).data.cashCents);expect((s.db.prepare('SELECT status FROM online_mission_equipment').get() as any).status).toBe('returned');}finally{s.db.close()}});
it('logística: retirada mantém kit reservado até retorno e devolve uma vez',async()=>{const s=await fixture();try{const f=await mission(s),m=(await s.action('/contracts/'+f.c.id+'/start','start',f.plan)).data.missionId;await s.advance(1,'mobilize');await s.action('/missions/'+m+'/withdraw','withdraw');expect((await s.view()).inventory[0].status).toBe('in_use');await s.advance(1,'return');expect((await s.view()).inventory[0]).toMatchObject({status:'maintenance',task:'resupply',condition:97,supplies:92});await s.advance(1,'after');expect((await s.view()).inventory[0].condition).toBe(97);}finally{s.db.close()}});
it('sede: upgrade mantém nível e capacidade até completar e cobra uma vez',async()=>{const s=await fixture();try{const a=await s.action('/headquarters/modules/operations/upgrade','upgrade');expect(a.status).toBe(200);expect((await s.view()).modules.find((m:any)=>m.type==='operations')).toMatchObject({level:1,capacity:1,targetLevel:2,dueTurn:12});expect((await s.action('/headquarters/modules/operations/upgrade','duplicate')).data.code).toBe('UPGRADE_UNAVAILABLE');await s.advance(11,'before');expect((await s.view()).modules.find((m:any)=>m.type==='operations').capacity).toBe(1);await s.advance(1,'finish');expect((await s.view()).modules.find((m:any)=>m.type==='operations')).toMatchObject({level:2,capacity:2,targetLevel:null});expect((await s.call(s.path+'/operations')).data.capacity).toBe(2);}finally{s.db.close()}});
it('sede: enfermaria limita vagas e exige mínimo para ferimentos graves',async()=>{const s=await fixture();try{const {ids}=await crew(s,3);s.db.prepare('UPDATE online_operators SET health=10').run();expect((await s.action('/operators/'+ids[0]+'/activities','treat',{type:'recovery'})).status).toBe(200);expect((await s.action('/operators/'+ids[1]+'/activities','second',{type:'recovery'})).status).toBe(200);expect((await s.action('/operators/'+ids[2]+'/activities','full',{type:'recovery'})).data.code).toBe('FACILITY_CAPACITY');await s.advance(4,'half');expect((await s.call(s.path+'/personnel')).data.operators[0].health).toBe(30);expect((await s.action('/operators/'+ids[0]+'/activities/cancel','early')).data.code).toBe('MINIMUM_TREATMENT');await s.advance(4,'whole');const op=(await s.call(s.path+'/personnel')).data.operators[0];expect(op.health).toBe(50);expect(op.reservation.kind).toBe('recovery');expect((await s.action('/operators/'+ids[0]+'/activities/cancel','after-minimum')).status).toBe(200);expect((await s.call(s.path+'/personnel')).data.operators[0].reservation).toBeNull();}finally{s.db.close()}});
it('sede: dívida de manutenção não duplica débito e quita quando há caixa',async()=>{const s=await fixture();try{s.db.prepare('UPDATE online_games SET cash_cents=0').run();await s.advance(28,'poor');expect((await s.view()).headquarters.arrearsCents).toBe(50000);expect((await s.call(s.path)).data.status).toBe('financial_crisis');expect((await s.action('/equipment/purchases','blocked',{catalogId:'medical-1',quantity:1})).data.code).toBe('HEADQUARTERS_ARREARS');s.db.prepare('UPDATE online_games SET cash_cents=100000').run();await s.advance(1,'pay');expect((await s.view()).headquarters.arrearsCents).toBe(0);expect((await s.call(s.path)).data.cashCents).toBe(50000);await s.advance(1,'again');expect((await s.call(s.path)).data.cashCents).toBe(50000);expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='headquarters_maintenance')).toHaveLength(1);}finally{s.db.close()}});
it('logística: falha de entrega preserva turnos confirmados e retoma atomicamente',async()=>{let fail=false;const s=await fixture((sql,args)=>{if(fail&&sql.startsWith('INSERT INTO online_equipment')&&String(args[1]).includes('"status":"available"')){fail=false;throw Error('delivery fault')}});try{await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});fail=true;expect((await s.advance(4,'fault')).data).toMatchObject({status:'failed',currentTurn:3,processedTurns:3});expect((await s.view()).inventory[0].status).toBe('in_delivery');const g=(await s.call(s.path)).data;expect((await s.call(s.path+'/advances/fault/resume',{expectedVersion:g.stateVersion})).data).toMatchObject({status:'completed',currentTurn:4});expect((await s.view()).inventory[0].status).toBe('available');expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='equipment_purchase')).toHaveLength(1);}finally{s.db.close()}});
it('logística: 336 turnos em lotes e individuais têm mesmos hashes e finanças',async()=>{const a=await fixture(),b=await fixture();try{for(const s of [a,b]){await s.action('/equipment/purchases','buy',{catalogId:'communication-1',quantity:1});await s.action('/headquarters/modules/depot/upgrade','upgrade');}for(let w=0;w<12;w++)expect((await a.advance(28,'week-'+w)).data.status).toBe('completed');for(let t=0;t<336;t++)expect((await b.advance(1,'turn-'+t)).data.status).toBe('completed');expect(a.db.prepare('SELECT turn,state_hash FROM online_turn_summaries ORDER BY turn').all()).toEqual(b.db.prepare('SELECT turn,state_hash FROM online_turn_summaries ORDER BY turn').all());expect((await a.view()).headquarters).toEqual((await b.view()).headquarters);const ledger=(await a.call(a.path+'/finances/ledger')).data;expect(ledger.filter((e:any)=>e.entryType==='headquarters_maintenance')).toHaveLength(12);expect(ledger.reduce((n:number,e:any)=>n+e.amountCents,0)).toBe((await a.call(a.path)).data.cashCents);}finally{a.db.close();b.db.close()}},20000);
it('kits: efeitos contextuais, qualidade e retornos decrescentes sem débito',()=>{const l=seedLogistics(0),crew=[{snapshot_json:JSON.stringify({specialization:'assault'})}];for(let i=0;i<2;i++){l.equipment.push({id:'k'+i,catalog_id:'combat-1',condition:100,supplies:100,status:'reserved'});l.assignments.push({mission_id:'m',equipment_id:'k'+i,status:'assigned'})}expect(stageEquipment(l,'m',0,'security',crew).capacity).toBe(0);l.equipment.forEach(k=>{k.condition=100;k.supplies=100});expect(stageEquipment(l,'m',2,'security',crew).capacity).toBeCloseTo(10.8);expect(l.equipment[0].supplies).toBe(92);expect(stageEquipment(l,'m',2,'recovery',crew).capacity).toBe(0);expect(transportLoadCapacity('car-2')).toBe(14);});

it('kits: dois inícios concorrentes não reservam o mesmo ativo',async()=>{const s=await fixture();try{const first=await crew(s);for(let i=2;i<4;i++){const p=(await s.call(s.path+'/personnel')).data;await s.action('/recruitment/hire','hire-'+i,{candidateId:p.candidates[0].id,weeks:4})}const p=(await s.call(s.path+'/personnel')).data,other=p.operators.filter((o:any)=>!first.ids.includes(o.id)).map((o:any)=>o.id),squad=(await s.action('/squads','squad2',{name:'Bravo',memberIds:other,leaderId:other[0],deputyId:other[1]})).data.squadId;await s.action('/headquarters/modules/operations/upgrade','upgrade');await s.action('/equipment/purchases','buy',{catalogId:'combat-1',quantity:1});await s.call(s.path+'/contracts');await s.advance(12,'prepare');s.db.prepare("UPDATE online_contracts SET status='available',expires_turn=28 WHERE source='commercial' AND offered_turn=0").run();const kit=(await s.view()).inventory[0],cs=(await s.call(s.path+'/contracts')).data.filter((c:any)=>['security','escort'].includes(c.type)&&c.source==='commercial'&&c.expiresTurn===28);expect(cs).toHaveLength(2);for(const c of cs)await s.action('/contracts/'+c.id+'/accept','accept-'+c.type);const g=(await s.call(s.path)).data;const plans=[first.plan,{squadId:squad,memberIds:other,reinforcementIds:[],leaderId:other[0],deputyId:other[1]}];const results=await Promise.all(cs.map((c:any,i:number)=>s.call(s.path+'/contracts/'+c.id+'/start',{requestId:'race-'+i,expectedVersion:g.stateVersion,...plans[i],equipmentIds:[kit.id]})));expect(results.filter(r=>r.status===201)).toHaveLength(1);expect((s.db.prepare("SELECT count(*) n FROM online_mission_equipment WHERE status='assigned'").get() as any).n).toBe(1);const losing=results.findIndex(r=>r.status!==201);expect((await s.action('/contracts/'+cs[losing].id+'/start','retry-loser',{...plans[losing],equipmentIds:[kit.id]})).data.code).toBe('KIT_UNAVAILABLE');}finally{s.db.close()}});
it('logística: ativação preserva missão enviada antes de exigir kits',async()=>{const s=await fixture(undefined,false);try{const formation=await crew(s),c=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='security');s.db.prepare('UPDATE online_contracts SET difficulty=1,risk=1 WHERE id=?').run(c.id);await s.action('/contracts/'+c.id+'/accept','accept');const started=await s.action('/contracts/'+c.id+'/start','start',formation.plan);expect(started.status).toBe(201);expect((await s.call(s.path+'/logistics')).status).toBe(200);expect((await s.advance(4,'finish')).data.status).toBe('completed');expect((await s.call(s.path+'/missions/'+started.data.missionId)).data.status).toBe('completed');expect((await s.view()).inventory).toHaveLength(0);}finally{s.db.close()}});

it('inteligência da sede controla apenas os pedidos internos e renova as vagas no mês seguinte',async()=>{
 const s=await fixture();
 try{
  expect((await s.view()).intelligenceContacts).toEqual({total:0,remaining:0,renewalTurn:28});
  expect((await s.action('/headquarters/modules/intelligence/upgrade','intel-level-1')).status).toBe(200);
  await s.advance(4,'reach-level-1');
  expect((await s.view()).intelligenceContacts).toEqual({total:2,remaining:2,renewalTurn:28});
  expect((await s.call(s.path+'/intelligence')).status).toBe(200);
  const [offer,second,third]=(await s.call(s.path+'/contracts')).data.filter((c:any)=>c.status==='available'&&!c.diplomacy?.restricted);
  const prior=(await s.call(s.path)).data;
  const command={targetType:'contract',targetId:offer.id,topic:'risk',operational:true,payment:'contact'};
  const result=await s.action('/intelligence/analyses','use-contact',command);
  expect(result.status).toBe(201);
  expect(result.data).toMatchObject({costCents:0,payment:'contact',cashCents:prior.cashCents});
  expect((await s.view()).intelligenceContacts.remaining).toBe(1);
  expect((await s.action('/intelligence/analyses','use-second-contact',{...command,targetId:second.id})).status).toBe(201);
  expect((await s.action('/intelligence/analyses','no-contact',{...command,targetId:third.id})).data.code).toBe('NO_CONTACTS');
  const external=await s.action('/intelligence/analyses','external',{...command,targetId:third.id,payment:'cash'});
  expect(external).toMatchObject({status:201,data:{costCents:50000,payment:'cash'}});
  expect((await s.view()).intelligenceContacts.remaining).toBe(0);
  expect((await s.action('/headquarters/modules/intelligence/upgrade','intel-level-2')).status).toBe(200);
  await s.advance(8,'reach-level-2');
  expect((await s.view()).intelligenceContacts).toEqual({total:4,remaining:2,renewalTurn:28});
  await s.advance(16,'renew-contacts');
  expect((await s.view()).intelligenceContacts).toEqual({total:4,remaining:4,renewalTurn:56});
 }finally{s.db.close();}
});

it('save antigo abre a sede e instala Inteligência sem alterar os módulos existentes',async()=>{
 const s=await fixture();
 try{
  s.db.prepare("DELETE FROM online_hq_modules WHERE game_id=? AND type='intelligence'").run(s.g.id);
  s.db.prepare("UPDATE online_hq_modules SET level=3,target_level=4,due_turn=22 WHERE game_id=? AND type='depot'").run(s.g.id);
  const before=(await s.view()).modules;
  expect(before.find((module:any)=>module.type==='intelligence')).toMatchObject({level:0,capacity:0,monthlyCostCents:0});
  expect((await s.action('/headquarters/modules/intelligence/upgrade','legacy-intelligence')).status).toBe(200);
  await s.advance(4,'finish-legacy-intelligence');
  const after=(await s.view()).modules;
  expect(after.find((module:any)=>module.type==='intelligence')).toMatchObject({level:1,capacity:2,monthlyCostCents:37500});
  expect(after.find((module:any)=>module.type==='depot')).toEqual(before.find((module:any)=>module.type==='depot'));
 }finally{s.db.close();}
});
it('kits: cada nível acrescenta uma unidade à carga de armazenamento e de missão',()=>{
 for(const category of config.categories){
  const variants=catalog.filter(kit=>kit.category===category.id);
  expect(variants.map(kit=>kit.weight)).toEqual([category.weight,category.weight+1,category.weight+2]);
  expect(variants.map(kit=>missionLoad([{catalog_id:kit.id}]))).toEqual([
   category.weight,category.weight+1,category.weight+2,
  ]);
 }
});

it('transporte: permite reforço a pé e aplica os limites de carga',async()=>{
 const s=await fixture();
 try{
  s.db.prepare("UPDATE online_hq_modules SET level=2 WHERE game_id=? AND type='depot'").run(s.g.id);
  expect((await s.action('/garage/purchases','car',{catalogId:'car-1'})).status).toBe(201);
  expect((await s.action('/equipment/purchases','second-combat',{catalogId:'combat-3',quantity:1})).status).toBe(201);
  const f=await mission(s),url='/contracts/'+f.c.id,vehicleId='vehicle-car';
  const people=(await s.call(s.path+'/personnel')).data;
  expect((await s.action('/recruitment/hire','extra',{candidateId:people.candidates[0].id,weeks:4})).status).toBe(201);
  const operators=(await s.call(s.path+'/personnel')).data.operators;
  const reinforcement=operators.find((operator:any)=>!f.ids.includes(operator.id));
  const crew={...f.plan,reinforcementIds:[reinforcement.id]};
  const footPlan=await s.call(s.path+url+'/plan',crew);
  expect(footPlan.status).toBe(200);
  expect(footPlan.data).toMatchObject({vehicleId:null,operatorCapacity:8,operatorIds:[...f.ids,reinforcement.id]});
  const inventory=(await s.view()).inventory;
  const basicKit=inventory.find((kit:any)=>kit.catalogId==='combat-1');
  const advancedKit=inventory.find((kit:any)=>kit.catalogId==='combat-3');
  expect(advancedKit).toMatchObject({weight:5,missionWeight:5});
  const onFoot={...f.plan,equipmentIds:[advancedKit.id]};
  expect((await s.call(s.path+url+'/plan',onFoot)).data.code).toBe('MISSION_LOAD');
  expect((await s.action(url+'/start','overload-on-foot',onFoot)).data.code).toBe('MISSION_LOAD');
  const equipmentIds=[basicKit.id,advancedKit.id];
  const withCar={...crew,vehicleId,equipmentIds};
  expect((await s.call(s.path+url+'/plan',withCar)).data).toMatchObject({operatorCapacity:4,load:8,loadCapacity:10});
  const started=await s.action(url+'/start','start-on-foot',crew);
  expect(started.status).toBe(201);
  expect((await s.call(s.path+'/missions/'+started.data.missionId)).data.crew).toHaveLength(3);
 }finally{s.db.close()}
});

it('transporte: reserva o carro, poupa fadiga apenas na primeira e última etapas e devolve à frota',async()=>{
 const s=await fixture();
 try{
  expect((await s.action('/garage/purchases','car',{catalogId:'car-1'})).status).toBe(201);
  const f=await mission(s),vehicleId='vehicle-car';
  const url='/contracts/'+f.c.id;
  const plan={...f.plan,vehicleId};
  expect((await s.call(s.path+url+'/plan',plan)).data).toMatchObject({load:3,loadCapacity:10,vehicleId});
  const start=await s.action(url+'/start','transport-start',plan);
  expect(start.status).toBe(201);
  expect((await s.view()).facilityOccupancy).toMatchObject({administration:2,operations:1});
  expect((await s.view()).garage.fleet[0]).toMatchObject({status:'in_mission',ready:false,condition:100});
  expect((await s.action('/garage/'+vehicleId+'/maintenance','while-reserved')).data.code).toBe('VEHICLE_UNAVAILABLE');
  expect((await s.advance(4,'transport-operation')).data.status).toBe('completed');
  expect((await s.view()).garage.fleet[0]).toMatchObject({status:'maintenance',ready:true,missionId:null,condition:90});
  const rows=s.db.prepare('SELECT summary_json FROM online_mission_reports WHERE mission_id=? ORDER BY turn').all(start.data.missionId);
  const usages=rows.map(row=>JSON.parse(String(row.summary_json))).filter(report=>report.transport);
  expect(usages.map(report=>[report.stageIndex,report.transport.fatigueReduction])).toEqual([[0,1],[3,1]]);
 }finally{s.db.close()}
});

it('transição: reembolsa kit disponível no primeiro avanço e kit em missão somente na volta',async()=>{
 const s=await fixture();
 try{
  const f=await mission(s);
  expect((await s.action('/equipment/purchases','old-kit',{catalogId:'logistics-1'})).data.code).toBe('CATALOG_NOT_FOUND');
  const started=(await s.action('/contracts/'+f.c.id+'/start','legacy-start',f.plan)).data.missionId;
  const insert=s.db.prepare('INSERT INTO online_equipment(game_id,id,catalog_id,condition,supplies,status,mission_id) VALUES(?,?,?,?,?,?,?)');
  insert.run(s.g.id,'legacy-stock','logistics-2',100,100,'available',null);
  insert.run(s.g.id,'legacy-active','logistics-1',100,100,'reserved',started);
  s.db.prepare('INSERT INTO online_mission_equipment(game_id,mission_id,equipment_id,snapshot_json,status) VALUES(?,?,?,?,?)')
   .run(s.g.id,started,'legacy-active','{}','assigned');
  await s.advance(1,'retire-stock');
  expect((await s.view()).inventory.map((kit:any)=>kit.id)).not.toContain('legacy-stock');
  expect((await s.view()).inventory.find((kit:any)=>kit.id==='legacy-active')).toMatchObject({status:'in_use',condition:97});
  const refunds=()=>s.db.prepare("SELECT source_id,amount_cents FROM online_ledger WHERE entry_type='logistics_kit_refund' ORDER BY turn").all();
  expect(refunds()).toEqual([{source_id:'retire-kit:legacy-stock',amount_cents:480000}]);
  await s.action('/missions/'+started+'/withdraw','transport-withdraw');
  await s.advance(1,'retire-return');
  await s.advance(1,'check-retry');
  expect(refunds()).toEqual([
   {source_id:'retire-kit:legacy-stock',amount_cents:480000},
   {source_id:'retire-kit:legacy-active',amount_cents:120000},
  ]);
  expect((await s.view()).inventory.map((kit:any)=>kit.id)).not.toContain('legacy-active');
 }finally{s.db.close()}
});

it('migração: cancela ordens que dependem de kit Logístico e mantém as demais',async()=>{
 const s=await fixture();
 try{
  const insert=s.db.prepare(`INSERT INTO online_pending_orders
   (game_id,id,scope,kind,target,command_json,payload_json,title,cost_cents,created_turn,status,result_json)
   VALUES (?,?,?,?,?,?,'{}',?,0,0,'pending','{}')`);
  insert.run(s.g.id,'legacy-buy','logistics','purchase',null,'{"catalogId":"logistics-1"}','Kit Logístico');
  insert.run(s.g.id,'legacy-start','operations','start','mission','{"equipmentIds":["kit-legacy-buy-0"]}','Iniciar com kit Logístico');
  insert.run(s.g.id,'normal-buy','logistics','purchase',null,'{"catalogId":"medical-1"}','Kit Médico');
  s.db.exec(`
   DROP INDEX one_vehicle_per_mission;
   ALTER TABLE online_vehicles DROP COLUMN mission_id;
   DELETE FROM preview_migrations WHERE name='0013_mission_transport.sql';
  `);
  setupQueued(undefined,s.db);
  expect(s.db.prepare('SELECT id,status FROM online_pending_orders ORDER BY id').all()).toEqual([
   {id:'legacy-buy',status:'cancelled'},
   {id:'legacy-start',status:'cancelled'},
   {id:'normal-buy',status:'pending'},
  ]);
 }finally{s.db.close()}
});

it('o avanço inicia serviços automáticos com caixa e vagas e contabiliza cada custo uma vez',async()=>{
 const s=setupQueued();
 try{
  const {id}=(await s.call('/games',{requestId:'create',name:'Logistics PMC',seed:'services'})).data;
  const path='/games/'+id;
  const view=async()=>(await s.call(path+'/logistics')).data;
  const action=async(route:string,requestId:string,body={})=>
   s.call(path+route,{requestId,expectedVersion:(await view()).stateVersion,...body});
  const advance=(turns:number,requestId:string)=>action('/advance',requestId,{turns,stopOnImportant:false});
  await action('/equipment/purchases','kit',{catalogId:'medical-1'});
  await action('/garage/purchases','car-a',{catalogId:'car-1'});
  await action('/garage/purchases','car-b',{catalogId:'car-1'});
  await advance(4,'delivery');

  s.db.prepare("UPDATE online_hq_modules SET level=2 WHERE type='depot'").run();
  s.db.prepare("UPDATE online_equipment SET condition=40,supplies=60").run();
  s.db.prepare("UPDATE online_vehicles SET condition=CASE WHEN id='vehicle-car-a' THEN 70 ELSE 90 END").run();
  s.db.prepare('UPDATE online_games SET cash_cents=0').run();
  await advance(1,'no-cash');
  expect(await view()).toMatchObject({
   inventory:[{status:'available',condition:40,supplies:60}],
   garage:{serviceCapacity:1,fleet:[{status:'available'},{status:'available'}]},
  });

  s.db.prepare('UPDATE online_games SET cash_cents=100000').run();
  const command={requestId:'start-services',expectedVersion:(await view()).stateVersion,turns:1,stopOnImportant:false};
  const advanceResult=await s.call(path+'/advance',command);
  expect(advanceResult.data.status).toBe('completed');
  expect((await s.call(path+'/advance',command)).data).toEqual(advanceResult.data);
  expect(await view()).toMatchObject({
   inventory:[{status:'maintenance',task:'refurbish',dueTurn:9}],
   garage:{fleet:[{status:'maintenance',dueTurn:10},{status:'available'}]},
   pendingOrders:[],
  });
  expect((await action('/garage/vehicle-car-b/maintenance','garage-full')).data.code).toBe('GARAGE_SERVICE_CAPACITY');
  const summary=(await s.call(path+'/advances/start-services/summary')).data;
  expect(summary).toMatchObject({expensesCents:0,financial:[]});
  await advance(4,'next-in-line');
  expect(await view()).toMatchObject({
   inventory:[{status:'available',condition:100,supplies:100}],
   garage:{fleet:[{status:'available',condition:100},{status:'maintenance',dueTurn:14}]},
  });
  await advance(4,'finished');
  expect((await view()).garage.fleet[1]).toMatchObject({status:'available',condition:100});
  expect((await s.call(path)).data.cashCents).toBe(12000);
 }finally{s.db.close();}
});

it('ofertas maiores publicam capacidade e pagam mais antes de escolher o transporte',async()=>{
 const fixed=async()=> '0'.repeat(64);
 const months=await Promise.all([0,1,2,3].map(month=>offers('return-capacity',month,fixed)));
 const recoveries=months.slice(0,3).map(month=>month.find(offer=>offer.type==='recovery')!);
 const security=months.slice(0,2).map(month=>month.find(offer=>offer.type==='security')!);
 expect(security.map(offer=>JSON.parse(offer.intel_json).securityCoverage.turns)).toEqual([2,5]);
 expect(security.map(offer=>offer.minimum_operators)).toEqual([2,3]);
 expect(security[1].reward_cents).toBeGreaterThan(security[0].reward_cents);
 const surveys=months.slice(0,3).map(month=>month.find(offer=>offer.type==='reconnaissance')!);
 expect(surveys.map(offer=>JSON.parse(offer.intel_json).returnObjective.sites)).toEqual([1,3,5]);
 expect(surveys[1].reward_cents).toBeGreaterThan(surveys[0].reward_cents);
 expect(surveys[2].reward_cents).toBeGreaterThan(surveys[1].reward_cents);
 const escorts=months.slice(0,3).map(month=>month.find(offer=>offer.type==='escort')!);
 expect(escorts.map(offer=>JSON.parse(offer.intel_json).returnObjective.escortCarrier)).toEqual(['client','company','company']);
 expect(escorts[1].reward_cents).toBeGreaterThan(escorts[0].reward_cents);
 expect(escorts[2].reward_cents).toBeGreaterThan(escorts[1].reward_cents);
 expect(recoveries.map(offer=>JSON.parse(offer.intel_json).returnObjective.units)).toEqual([2,14,19]);
 expect(recoveries[1].reward_cents).toBeGreaterThan(recoveries[0].reward_cents);
 expect(recoveries[2].difficulty).toBeGreaterThan(recoveries[1].difficulty);
 expect(months.map(month=>JSON.parse(month.find(offer=>offer.type==='rescue')!.intel_json).returnObjective.modes))
  .toEqual([['car','helicopter'],['helicopter'],['airplane'],['helicopter','airplane']]);
});

it('recuperação leve pode usar exatamente a capacidade a pé',async()=>{
 const s=await fixture();
 try{
  const formation=await crew(s);
  expect((await s.action('/equipment/purchases','buy',{catalogId:'explosives-1',quantity:1})).status).toBe(201);
  await s.advance(4,'delivery');
  const [kit]=(await s.view()).inventory;
  const offer=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='recovery');
  const route='/contracts/'+offer.id;
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  const preview=await s.call(s.path+route+'/plan',{...formation.plan,equipmentIds:[kit.id]});
  expect(preview.data.returnPlan).toMatchObject({
   transport:'foot',capacity:{load:{used:2,reserved:2,limit:4,free:0}},
  });
 }finally{s.db.close()}
});

it.each([true,false])('recuperação pesada reserva carga e só paga com objetivo entregue (%s)',async delivered=>{
 const s=await fixture();
 try{
  const formation=await crew(s);
  s.db.prepare("UPDATE online_hq_modules SET level=3 WHERE type='garage'").run();
  expect((await s.action('/garage/purchases','pickup',{catalogId:'car-1'})).status).toBe(201);
  expect((await s.action('/garage/purchases','suv',{catalogId:'car-3'})).status).toBe(201);
  expect((await s.action('/equipment/purchases','buy',{catalogId:'explosives-2',quantity:1})).status).toBe(201);
  await s.advance(4,'delivery');
  const [kit]=(await s.view()).inventory;
  const offer=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='recovery');
  expect(offer.returnObjective).toMatchObject({kind:'cargo',units:2,modes:['foot','car','airplane']});
  s.db.prepare("UPDATE online_contracts SET difficulty=1,risk=1,intel_json=json_set(intel_json,'$.returnObjective',json(?)) WHERE id=?")
   .run(JSON.stringify({kind:'cargo',name:'Gerador industrial',units:14,modes:['car','airplane']}),offer.id);
  const route='/contracts/'+offer.id;
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  const plan={...formation.plan,equipmentIds:[kit.id]};
  expect((await s.call(s.path+route+'/plan',plan)).data.code).toBe('RETURN_TRANSPORT_REQUIRED');
  expect((await s.call(s.path+route+'/plan',{...plan,vehicleId:'vehicle-pickup'})).data.code).toBe('RETURN_LOAD');
  expect((await s.action(route+'/start','failed-start',{...plan,vehicleId:'vehicle-pickup'})).data.code).toBe('RETURN_LOAD');
  const command={...plan,vehicleId:'vehicle-suv'};
  const preview=await s.call(s.path+route+'/plan',command);
  expect(preview.data.returnPlan.capacity.load).toEqual({used:3,reserved:14,limit:18,free:1});
  const started=await s.action(route+'/start','start',command);
  expect(started.status).toBe(201);
  const missionRoute='/missions/'+started.data.missionId;
  expect((await s.call(s.path+missionRoute)).data.returnPlan).toEqual(preview.data.returnPlan);
  await s.advance(3,'execute');
  if(!delivered)s.db.prepare("UPDATE online_vehicles SET condition=0 WHERE id='vehicle-suv'").run();
  await s.advance(1,'return');
  const reports=(await s.call(s.path+missionRoute+'/reports')).data;
  expect(reports.at(-1)).toMatchObject({outcome:delivered?'completed':'failed',returnObjective:{delivered}});
  if(!delivered)expect(reports.at(-1).totalPaidCents).toBe(0);
 }finally{s.db.close()}
});

it('resgate conta reforços e passageiros, aceita avião na pista e registra retirada',async()=>{
 const s=await fixture();
 try{
  const formation=await crew(s,4);
  s.db.prepare("UPDATE online_hq_modules SET level=5 WHERE type='garage'").run();
  expect((await s.action('/garage/purchases','plane',{catalogId:'airplane-3'})).status).toBe(201);
  expect((await s.action('/garage/purchases','helicopter',{catalogId:'helicopter-3'})).status).toBe(201);
  expect((await s.action('/equipment/purchases','buy',{catalogId:'medical-1',quantity:1})).status).toBe(201);
  await s.advance(8,'delivery');
  const [kit]=(await s.view()).inventory;
  const offer=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='rescue');
  s.db.prepare("UPDATE online_contracts SET intel_json=json_set(intel_json,'$.returnObjective',json(?)) WHERE id=?")
   .run(JSON.stringify({kind:'passengers',people:5,modes:['airplane']}),offer.id);
  const route='/contracts/'+offer.id;
  expect((await s.action(route+'/accept','accept')).status).toBe(200);
  const [a,b,c,d]=formation.ids;
  const plan={...formation.plan,memberIds:[a,b],reinforcementIds:[c],equipmentIds:[kit.id],vehicleId:'vehicle-plane'};
  expect((await s.call(s.path+route+'/plan',{...plan,vehicleId:'vehicle-helicopter'})).data.code).toBe('VEHICLE_INCOMPATIBLE');
  expect((await s.call(s.path+route+'/plan',{...plan,reinforcementIds:[c,d]})).data.code).toBe('RETURN_SEATS');
  const preview=await s.call(s.path+route+'/plan',plan);
  expect(preview.data.returnPlan.capacity.seats).toEqual({used:3,reserved:5,limit:8,free:0});
  const started=await s.action(route+'/start','start',plan);
  expect(started.status).toBe(201);
  const missionRoute='/missions/'+started.data.missionId;
  expect((await s.action(missionRoute+'/withdraw','withdraw')).status).toBe(200);
  await s.advance(1,'return');
  expect((await s.call(s.path+missionRoute+'/reports')).data.at(-1)).toMatchObject({
   outcome:'withdrawn',returnObjective:{kind:'passengers',people:5,delivered:false},totalPaidCents:0,
  });
 }finally{s.db.close()}
});

it('agenda mantém entregas e exclui reparo, reposição e recuperação de kits',async()=>{
 const s=await fixture();
 try{
  await s.action('/equipment/purchases','buy',{catalogId:'medical-1',quantity:1});
  const kit=(await s.view()).inventory[0];
  const agenda=async()=>(await s.call(s.path+'/command-center')).data.agenda;
  expect(await agenda()).toContainEqual(expect.objectContaining({id:kit.id,title:expect.stringContaining('entrega')}));
  for(const task of ['maintenance','resupply','refurbish']){
   s.db.prepare("UPDATE online_equipment SET status='maintenance',task=?,due_turn=5,condition=50,supplies=20 WHERE id=?").run(task,kit.id);
   expect(await agenda()).not.toContainEqual(expect.objectContaining({id:kit.id}));
   expect((await s.view()).inventory[0]).toMatchObject({id:kit.id,task,status:'maintenance'});
  }
 }finally{s.db.close()}
});
