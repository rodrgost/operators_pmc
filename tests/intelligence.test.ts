import {it,expect} from 'vitest';
import {createHash} from 'node:crypto';
import {navigationNews} from '../worker/navigation-news.ts';
import {setupImmediate as setup} from './online-helpers.ts';
import {appendRecord,emptyIntelligence,topicView,dossier,perceivedRisk,recordProjection} from '../packages/engine/intelligence.ts';
const digest=async(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
async function fixture(hook?:(sql:string,args:any[])=>void,activate=true){const s=setup(hook),g=(await s.call('/games',{requestId:'create',name:'Intelligence PMC',seed:'intelligence-qa'})).data,path='/games/'+g.id;if(activate)expect((await s.call(path+'/intelligence')).status).toBe(200);async function action(url:string,id:string,extra:any={}){const g=(await s.call(path)).data;return s.call(path+url,{requestId:id,expectedVersion:g.stateVersion,...extra})}const advance=(turns:number,id='advance')=>action('/advance',id,{turns,stopOnImportant:false});const view=async(type='region',id='karsen')=>(await s.call(path+'/intelligence?targetType='+type+'&targetId='+id)).data;return {...s,g,path,action,advance,view};}
async function mission(s:Awaited<ReturnType<typeof fixture>>,type='reconnaissance',equipmentIds:string[]=[]){for(let n=0;n<2;n++){const p=(await s.call(s.path+'/personnel')).data;expect((await s.action('/recruitment/hire','hire-'+n,{candidateId:p.candidates[0].id,weeks:4})).status).toBe(201)}const p=(await s.call(s.path+'/personnel')).data,ids=p.operators.map((o:any)=>o.id),squad=(await s.action('/squads','squad',{name:'Alfa',memberIds:ids,leaderId:ids[0],deputyId:ids[1]})).data.squadId,c=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type===type);s.db.prepare('UPDATE online_contracts SET difficulty=1,risk=1 WHERE id=?').run(c.id);if(c.status==='available')expect((await s.action('/contracts/'+c.id+'/accept','accept')).status).toBe(200);const started=await s.action('/contracts/'+c.id+'/start','start',{squadId:squad,memberIds:ids,reinforcementIds:[],equipmentIds,leaderId:ids[0],deputyId:ids[1]});expect(started.status,JSON.stringify(started.data)).toBe(201);return {c,m:started.data.missionId};}
it('inteligência: importação estável de registros, níveis e projeções sem verdade privada',async()=>{const s=await fixture();try{const a=await s.view(),b=await s.view();expect(a).toEqual(b);expect(Object.keys(a.topics)).toHaveLength(4);expect(a.topics.security).toMatchObject({level:1,confidence:55,source:'public',collectedTurn:0});expect((s.db.prepare('SELECT count(*) n FROM online_intel_records').get() as any).n).toBe(32);expect(JSON.stringify(a)).not.toMatch(/"(seed|resources|budget_cents|effects_json|audit_json|risk|difficulty)":\d/);expect((await s.call(s.path+'/intelligence',undefined,'intruder')).status).toBe(404);expect((await s.call(s.path+'/intelligence?targetType=region&targetId=missing')).status).toBe(404);expect((await s.call(s.path+'/intelligence?targetType=region&targetId=karsen&topic=risk')).status).toBe(400);}finally{s.db.close()}});
it('inteligência: níveis desconhecido/detalhado, idade e validade por assunto',async()=>{const i=emptyIntelligence();expect(topicView(i,'contract','c','risk',0).level).toBe(0);await appendRecord(i,{targetType:'contract',targetId:'c',topic:'risk',source:'in_mission',turn:0,estimate:{min:20,max:30}},digest);await appendRecord(i,{targetType:'region',targetId:'r',topic:'economy',source:'recon_mission',turn:0,estimate:{min:60,max:74}},digest);expect(topicView(i,'contract','c','risk',0).level).toBe(3);expect(topicView(i,'contract','c','risk',5)).toMatchObject({level:1,confidence:40,stale:true});expect(topicView(i,'region','r','economy',5)).toMatchObject({level:2,confidence:70,stale:false});expect(topicView(i,'contract','c','risk',12)).toMatchObject({level:0,estimate:null});expect(perceivedRisk(i,'c',12).evaluation).toBe(100);});
it('inteligência: fontes conflitantes permanecem visíveis e análise não substitui reconhecimento melhor',async()=>{const i=emptyIntelligence();await appendRecord(i,{targetType:'contract',targetId:'c',topic:'risk',source:'client',turn:0,estimate:{min:10,max:20}},digest);await appendRecord(i,{targetType:'contract',targetId:'c',topic:'risk',source:'in_mission',turn:0,estimate:{min:70,max:80}},digest);await appendRecord(i,{targetType:'contract',targetId:'c',topic:'risk',source:'analysis',turn:0,estimate:{min:30,max:40}},digest);const t=topicView(i,'contract','c','risk',0);expect(t.sources).toHaveLength(3);expect(t.conflicting).toBe(true);expect(t.source).toBe('in_mission');expect(perceivedRisk(i,'c',0).evaluation).toBe(80);});
it('inteligência regional: cobra uma vez e entrega após dois turnos',async()=>{
 const s=await fixture();
 try{
  const g=(await s.call(s.path)).data;
  const command={requestId:'analysis',expectedVersion:g.stateVersion,targetType:'region',targetId:'karsen',topic:'security'};
  const result=await s.call(s.path+'/intelligence/analyses',command);
  expect(result.status).toBe(201);
  expect((await s.call(s.path+'/intelligence/analyses',command)).data).toEqual(result.data);
  expect((await s.call(s.path)).data.cashCents).toBe(g.cashCents-25000);
  await s.advance(1,'one');
  expect((await s.view()).topics.security.sources.some((r:any)=>r.source==='analysis')).toBe(false);
  await s.advance(1,'two');
  const view=await s.view();
  expect(view.topics.security.sources).toContainEqual(expect.objectContaining({source:'analysis',collectedLevel:2}));
  expect(view.analyses[0]).toMatchObject({status:'completed',completedTurn:2});
  expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='intelligence_analysis')).toHaveLength(1);
 }finally{s.db.close();}
});
it('inteligência regional: valida assunto, alvo, caixa e duplicidade',async()=>{
 const s=await fixture();
 try{
  const request=(id:string,targetId:string,topic:string)=>s.action('/intelligence/analyses',id,{targetType:'region',targetId,topic});
  expect((await request('bad-topic','karsen','risk')).data.code).toBe('INVALID_TOPIC');
  expect((await request('missing','missing','tension')).status).toBe(404);
  expect((await request('first','karsen','tension')).status).toBe(201);
  expect((await request('duplicate','karsen','tension')).data.code).toBe('ANALYSIS_PENDING');
  s.db.prepare('UPDATE online_games SET cash_cents=1').run();
  expect((await request('poor','arken','security')).data.code).toBe('INSUFFICIENT_CASH');
 }finally{s.db.close();}
});
it('inteligência: registros históricos não são sobrescritos e apontam atualização da mesma fonte',async()=>{const s=await fixture();try{const first=s.db.prepare("SELECT * FROM online_intel_records WHERE target_type='region' AND target_id='karsen' AND topic='security'").get() as any;await s.advance(4);expect(s.db.prepare('SELECT * FROM online_intel_records WHERE id=?').get(first.id)).toEqual(first);const v=await s.view();let pointer=v.topics.security.sources[0].id;const chain:string[]=[];while(pointer){chain.push(pointer);pointer=(s.db.prepare('SELECT supersedes_id FROM online_intel_records WHERE id=?').get(pointer) as any)?.supersedes_id}expect(chain).toContain(first.id);expect(chain.length).toBeGreaterThan(1);const page=await s.call(s.path+'/intelligence?targetType=region&targetId=karsen&limit=2');expect(page.data.history).toHaveLength(2);expect((await s.call(s.path+'/intelligence?targetType=region&targetId=karsen&limit=2&offset=2')).data.history).not.toEqual(page.data.history);}finally{s.db.close()}});
it('inteligência: bloqueia pedido sem prazo suficiente para a entrega',async()=>{
 const s=await fixture();
 try{
  const c=(await s.call(s.path+'/contracts')).data[0];
  s.db.prepare('UPDATE online_contracts SET expires_turn=1 WHERE id=?').run(c.id);
  const result=await s.action('/intelligence/analyses','expiring',{targetType:'contract',targetId:c.id,topic:'operational'});
  expect(result.data.code).toBe('OFFER_UNAVAILABLE');
  expect((await s.view('contract',c.id)).analyses).toEqual([]);
 }finally{s.db.close();}
});
it('inteligência: reconhecimento em missão atualiza contrato e missão independente informa região',async()=>{const s=await fixture();try{
 expect((await s.call(s.path+'/logistics')).status).toBe(200);
 const offer=(await s.call(s.path+'/contracts')).data.find((contract:any)=>contract.type==='reconnaissance');
 expect((await s.action('/contracts/'+offer.id+'/accept','accept-recon')).status).toBe(200);
 expect((await s.action('/equipment/purchases','buy-recon',{catalogId:'recon-1'})).status).toBe(201);
 await s.advance(4,'kit-delivery');
 const [kit]=(await s.call(s.path+'/logistics')).data.inventory;
 const {c,m}=await mission(s,'reconnaissance',[kit.id]);const snapshot=(await s.call(s.path+'/missions/'+m)).data.intelligenceAtDeparture;expect(snapshot.contract.targetId).toBe(c.id);await s.advance(2,'field');const during=await s.view('contract',c.id);expect(during.topics.risk.sources.some((r:any)=>r.source==='in_mission')).toBe(true);expect((await s.call(s.path+'/missions/'+m)).data.intelligenceAtDeparture).toEqual(snapshot);expect((await s.advance(2,'return')).data.status).toBe('completed');const region=await s.view('region',c.regionId);expect(region.topics.security.sources.some((r:any)=>r.source==='recon_mission'&&r.collectedLevel===2)).toBe(true);const news=await navigationNews(s.DB,s.g.id);expect(news['world.regions.'+c.regionId+'.intelligence:security']).toBeUndefined();expect(news['operations.history:'+m]).toBeGreaterThan(0);expect((await s.call(s.path+'/missions/'+m)).data.intelligenceAtDeparture).toEqual(snapshot);}finally{s.db.close()}});
it('inteligência: avaliação de risco conhecido pode pedir decisão sem modificar a verdade',async()=>{const s=await fixture();try{const {c,m}=await mission(s,'security');s.db.prepare('UPDATE online_missions SET stage_index=2,stage_due_turn=1,success_points=4 WHERE id=?').run(m);s.db.prepare("UPDATE online_intel_records SET estimate_json=? WHERE target_type='contract' AND target_id=? AND topic='risk'").run(JSON.stringify({min:80,max:95}),c.id);expect((await s.advance(1)).data).toMatchObject({status:'interrupted',reason:'critical_decision'});expect((s.db.prepare('SELECT risk FROM online_contracts WHERE id=?').get(c.id) as any).risk).toBe(1);const reports=(await s.call(s.path+'/missions/'+m+'/reports')).data;expect(reports.some((r:any)=>r.intelligence?.level===1)).toBe(true);}finally{s.db.close()}});
it('inteligência: falha na coleta desfaz análise e retoma sem duplicar custo ou registros',async()=>{let fail=false;const s=await fixture((sql,args)=>{if(fail&&sql.startsWith('INSERT INTO online_intel_records')&&String(args[1]).includes('"source":"analysis"')){fail=false;throw Error('intel fault')}});try{await s.action('/intelligence/analyses','analysis',{targetType:'region',targetId:'karsen',topic:'security'});fail=true;expect((await s.advance(2,'fault')).data).toMatchObject({status:'failed',currentTurn:1,processedTurns:1});expect((await s.view()).analyses[0].status).toBe('pending');const g=(await s.call(s.path)).data;expect((await s.call(s.path+'/advances/fault/resume',{expectedVersion:g.stateVersion})).data).toMatchObject({status:'completed',currentTurn:2});expect((await s.view()).topics.security.sources.filter((r:any)=>r.source==='analysis')).toHaveLength(1);expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='intelligence_analysis')).toHaveLength(1);}finally{s.db.close()}});
it('inteligência: concorrência com revisão única não cria cobranças duplas',async()=>{const s=await fixture();try{const g=(await s.call(s.path)).data;const results=await Promise.all(['a','b'].map(requestId=>s.call(s.path+'/intelligence/analyses',{requestId,expectedVersion:g.stateVersion,targetType:'region',targetId:'karsen',topic:'security'})));expect(results.filter(r=>r.status===201)).toHaveLength(1);expect((s.db.prepare('SELECT count(*) n FROM online_intel_analyses').get() as any).n).toBe(1);}finally{s.db.close()}});
it('inteligência: 336 turnos em lotes/individuais produzem mesmos hashes e fontes',async()=>{const a=await fixture(),b=await fixture();try{for(const s of [a,b])await s.action('/intelligence/analyses','analysis',{targetType:'region',targetId:'karsen',topic:'economy'});for(let week=0;week<12;week++)expect((await a.advance(28,'week-'+week)).data.status).toBe('completed');for(let t=0;t<336;t++)expect((await b.advance(1,'turn-'+t)).data.status).toBe('completed');expect(a.db.prepare('SELECT turn,state_hash FROM online_turn_summaries ORDER BY turn').all()).toEqual(b.db.prepare('SELECT turn,state_hash FROM online_turn_summaries ORDER BY turn').all());expect(await a.view()).toEqual(await b.view());const ledger=(await a.call(a.path+'/finances/ledger')).data;expect(ledger.reduce((n:number,r:any)=>n+r.amountCents,0)).toBe((await a.call(a.path)).data.cashCents);}finally{a.db.close();b.db.close()}},30000);
it('inteligência: ativação preserva resumos e política de missão já enviada',async()=>{const s=await fixture(undefined,false);try{const {m}=await mission(s,'security');await s.advance(1,'before');const hashes=s.db.prepare('SELECT state_hash FROM online_turn_summaries').all();expect((await s.call(s.path+'/intelligence')).status).toBe(200);expect(s.db.prepare('SELECT state_hash FROM online_turn_summaries').all()).toEqual(hashes);expect((await s.call(s.path+'/missions/'+m)).data.intelligenceAtDeparture).toBeNull();expect((await s.advance(3,'finish')).data.status).toBe('completed');}finally{s.db.close()}});

it('inteligência: missão equipada, análise, mundo e finanças compartilham commit consistente',async()=>{const s=await fixture();try{await s.call(s.path+'/logistics');const offer=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.type==='reconnaissance');await s.action('/contracts/'+offer.id+'/accept','reserve');await s.action('/equipment/purchases','buy',{catalogId:'recon-1',quantity:1});await s.advance(4,'delivery');const kit=(await s.call(s.path+'/equipment/inventory')).data[0],{m,c}=await mission(s,'reconnaissance',[kit.id]);await s.action('/intelligence/analyses','study',{targetType:'region',targetId:c.regionId,topic:'economy'});expect((await s.advance(4,'complete')).data.status).toBe('completed');expect((await s.call(s.path+'/missions/'+m)).data.status).toBe('completed');expect((await s.call(s.path+'/equipment/inventory')).data[0]).toMatchObject({status:'maintenance',task:'resupply',condition:88,supplies:68});expect((await s.view('region',c.regionId)).topics.economy.sources.map((r:any)=>r.source)).toEqual(expect.arrayContaining(['public','analysis','recon_mission']));const ledger=(await s.call(s.path+'/finances/ledger')).data;expect(ledger.reduce((n:number,r:any)=>n+r.amountCents,0)).toBe((await s.call(s.path)).data.cashCents);}finally{s.db.close()}});

it('cobra US$ 500 uma vez pelo relatório completo e permite outros pedidos avulsos simultâneos',async()=>{
 const s=await fixture();
 try{
  const contract=(await s.call(s.path+'/contracts')).data.find((c:any)=>c.status==='available');
  const truth=s.db.prepare('SELECT risk,difficulty FROM online_contracts WHERE id=?').get(contract.id);
  await s.action('/intelligence/analyses','regional-one',{targetType:'region',targetId:'karsen',topic:'security'});
  const initial=(await s.call(s.path)).data;
  s.db.prepare('UPDATE online_games SET cash_cents=1').run();
  const poor=await s.action('/intelligence/analyses','insufficient',{targetType:'contract',targetId:contract.id,topic:'operational'});
  expect(poor.data.code).toBe('INSUFFICIENT_CASH');
  s.db.prepare('UPDATE online_games SET cash_cents=?').run(initial.cashCents);
  const body={requestId:'operational-test',expectedVersion:initial.stateVersion,targetType:'contract',targetId:contract.id,topic:'risk',operational:true};
  const request=await s.call(s.path+'/intelligence/analyses',body);
  expect(request.status).toBe(201);
  expect(request.data).toMatchObject({dueTurn:initial.currentTurn+1,payment:'cash',costCents:50000});
  const replay=await s.call(s.path+'/intelligence/analyses',body);
  expect(replay.data).toEqual(request.data);
  const pending=await s.action('/intelligence/analyses','another-analysis',{targetType:'contract',targetId:contract.id,topic:'risk',operational:true});
  expect(pending.data.code).toBe('ANALYSIS_PENDING');
  expect((await s.call(s.path)).data.cashCents).toBe(initial.cashCents-50000);
  const regional={targetType:'region',targetId:'karsen',topic:'economy'};
  expect((await s.action('/intelligence/analyses','regional-two',regional)).status).toBe(201);
  expect((s.db.prepare("SELECT count(*) n FROM online_intel_analyses WHERE status='pending'").get() as any).n).toBe(3);
  expect((await s.advance(1)).status).toBe(200);
  const report=(await s.view('contract',contract.id)).operational.report;
  expect((await navigationNews(s.DB,s.g.id))['contracts.'+contract.id+'.intelligence:operational']).toBe(report.collectedTurn+1);
  expect(report).toMatchObject({complication:'injury',kitCategory:'medical',specialist:'medic',collectedTurn:initial.currentTurn+1,stale:false});
  expect(Object.keys(report.estimates)).toEqual(['difficulty','risk']);
  expect(report.preparation).toMatchObject({minimumOperators:contract.minimumOperators,rewardCents:contract.rewardCents,baseTurns:4});
  expect(report.preparation.skills.length).toBeGreaterThan(0);
  expect(s.db.prepare('SELECT risk,difficulty FROM online_contracts WHERE id=?').get(contract.id)).toEqual(truth);
  expect((await s.call(s.path+'/finances/ledger')).data.filter((e:any)=>e.entryType==='intelligence_analysis')).toHaveLength(3);
  const row=s.db.prepare('SELECT intel_json FROM online_contracts WHERE id=?').get(contract.id) as {intel_json:string};
  const intel=JSON.parse(row.intel_json);
  s.db.prepare('UPDATE online_contracts SET intel_json=? WHERE id=?').run(JSON.stringify({...intel,offerUpdate:{turn:2,summary:'Condições atualizadas.'}}),contract.id);
  const updated=await s.view('contract',contract.id);
  expect(updated.operational).toMatchObject({report:{stale:true},available:false});
  expect((await s.action('/intelligence/analyses','stale-retry',{targetType:'contract',targetId:contract.id,topic:'difficulty'})).data.code).toBe('ANALYSIS_CURRENT');
 }finally{s.db.close();}
});
