import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import * as campaignTime from '../packages/rules/campaign-time.ts';
import {contractImpediments} from '../apps/web/utils/contractImpediments.ts';
import {bankLedgerNewest} from '../apps/web/utils/companyBank.ts';
import {isRecentMissionEnd} from '../apps/web/utils/missionVisibility.ts';
function root(transport:any){let ids=0;const source=readFileSync('apps/web/pages/index.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'').replace(/^import .*$/gm,''),context:any={...campaignTime,isRecentMissionEnd,useRuntimeConfig:()=>({public:{storageMode:"server"}}),watch:()=>{},useNavigationNews:()=>({sync:()=>{},markRead:()=>{},status:()=>''}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),useHead:()=>{},ref:(value:any)=>({value}),computed:(fn:any)=>({get value(){return fn()}}),useState:(_key:string,init:any)=>({value:init()}),onMounted:()=>{},localStorage:{setItem:()=>{}},crypto:{randomUUID:()=>`advance-${++ids}`},$fetch:transport};runInNewContext(ts.transpileModule(source+';globalThis.h={select,advance,game,result,pendingAdvance,error,load,create,authState,setupReady,canCreate,games,registrationCountries,difficultyOptions,formatGameDate,activeOperations,operationsToShow};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context);return context.h}
it('UI comando: resposta salva com refresh perdido mantém requestId para recuperação',async()=>{let fail=true;const commands=new Map<string,any>(),posted:any[]=[];let result:any=null;const h=root(async(url:string,options:any={})=>{if(options.method){posted.push(options.body);commands.set(options.body.requestId,options.body);result={requestId:options.body.requestId,status:'completed',currentTurn:4,processedTurns:4,requestedTurns:4};return result}if(url.endsWith('/command-center')){if(result&&fail){fail=false;throw Error('refresh lost')}return {latestAdvance:result}}if(url.endsWith('/games/g'))return {id:'g',stateVersion:result?4:0,currentTurn:result?4:0};return []});await h.select('g');await h.advance();expect(h.pendingAdvance.value).not.toBeNull();expect(h.game.value.currentTurn).toBe(0);await h.advance();expect(posted[1]).toEqual(posted[0]);expect(commands.size).toBe(1);expect(h.pendingAdvance.value).toBeNull();expect(h.game.value.currentTurn).toBe(4);expect(h.result.value.status).toBe('completed');});
it('UI comando: reabrir avanço em processamento recupera comando original',async()=>{const original={requestId:'original',expectedVersion:0,turns:28,stopOnImportant:false};const h=root(async(url:string)=>url.endsWith('/command-center')?{latestAdvance:{status:'processing',currentTurn:3,processedTurns:3,command:original}}:url.endsWith('/games/g')?{id:'g',stateVersion:3,currentTurn:3}:[]);await h.select('g');expect(h.pendingAdvance.value).toEqual(original);});
it('UI comando: resultado permanece visível no turno final e no seguinte',async()=>{
 const active={id:'active',status:'active',endedTurn:null};
 const ended=[
  {id:'completed',status:'completed',endedTurn:9},
  {id:'failed',status:'failed',endedTurn:9},
  {id:'withdrawn',status:'withdrawn',endedTurn:9},
 ];
 const h=root(async(url:string)=>{
  if(url.endsWith('/games/g'))return {id:'g',stateVersion:9,currentTurn:9};
  if(url.endsWith('/operations'))return {missions:[...ended,active],decisions:[]};
  return {};
 });
 await h.select('g');
 expect(h.activeOperations.value).toEqual([active]);
 expect(h.operationsToShow.value).toEqual([active,...ended]);
 h.game.value.currentTurn=10;
 expect(h.operationsToShow.value).toEqual([active,...ended]);
 h.game.value.currentTurn=11;
 expect(h.operationsToShow.value).toEqual([active]);
});
it('UI inteligência: resposta tardia de outro alvo não substitui o dossiê atual',async()=>{const source=readFileSync('apps/web/components/IntelligencePanel.vue','utf8').replace(/^import .*$/gm,'').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,''),props={game:{id:'g',stateVersion:0},targetType:'region',targetId:'old'},requests:any[]=[];const ctx:any={contractImpediments,useNavigationNews:()=>({sync:()=>{},markRead:()=>{},status:()=>''}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),defineProps:()=>props,defineEmits:()=>()=>{},ref:(value:any)=>({value}),computed:(x:any)=>typeof x==='function'?{get value(){return x()}}:{get value(){return x.get()},set value(v){x.set(v)}},useState:(_k:string,init:any)=>({value:init()}),watch:()=>{},onMounted:()=>{},$fetch:()=>new Promise(resolve=>requests.push(resolve))};runInNewContext(ts.transpileModule(source+';globalThis.h={refresh,data};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx);const old=ctx.h.refresh();props.targetId='new';const fresh=ctx.h.refresh();requests[1]({targetId:'new',history:[]});await fresh;requests[0]({targetId:'old',history:[]});await old;expect(ctx.h.data.value.targetId).toBe('new');});
it('UI contratos: rivais aparecem na lista inicial e podem ser buscados pelo nome',()=>{const source=readFileSync('apps/web/components/OperationsPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,''),props={game:{id:'g'},mode:'contracts',regionId:''},ctx:any={contractImpediments,useNavigationNews:()=>({sync:()=>{},markRead:()=>{},status:()=>''}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),defineProps:()=>props,defineEmits:()=>()=>{},ref:(value:any)=>({value}),computed:(x:any)=>typeof x==='function'?{get value(){return x()}}:{get value(){return x.get()},set value(v){x.set(v)}},useState:(_k:string,init:any)=>({value:init()}),watch:()=>{},onMounted:()=>{},onBeforeUnmount:()=>{}};runInNewContext(ts.transpileModule(source+';globalThis.h={data,contracts,filter,statusFilter,search};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx);const h=ctx.h;h.data.value.contracts=[{id:'a',status:'available',type:'security',regionId:'karsen',title:'Proteção',regionName:'Varkov'},{id:'b',status:'accepted',type:'rescue',regionId:'arken',title:'Resgate',regionName:'Capital'},{id:'c',status:'rival_active',type:'security',regionId:'karsen',title:'Escolta',regionName:'Varkov',rival:{id:'pmc-aegis',name:'Aegis'}}];expect(h.contracts.value.map((c:any)=>c.id)).toEqual(['b','a','c']);h.search.value='varkov';expect(h.contracts.value.map((c:any)=>c.id)).toEqual(['a','c']);h.search.value='aegis';expect(h.contracts.value.map((c:any)=>c.id)).toEqual(['c']);h.statusFilter.value='available';expect(h.contracts.value).toHaveLength(0);h.statusFilter.value='rival_active';expect(h.contracts.value.map((c:any)=>c.id)).toEqual(['c']);h.filter.value='rescue';expect(h.contracts.value).toHaveLength(0);});

it('entrada pública: visitante vê login e não tenta criar nem carregar dados protegidos',async()=>{
 const calls:string[]=[];const h=root(async(url:string)=>{calls.push(url);if(url.endsWith('/session'))return {authenticated:false};throw Error('protected request')});
 await h.load();expect(h.authState.value).toBe('signedOut');expect(h.setupReady.value).toBe(false);expect(h.canCreate.value).toBe(false);await h.create();expect(calls).toEqual(['/api/v1/session']);
});
it('entrada: falha de configuração bloqueia criação, retry recupera dados completos',async()=>{
 let fail=true,writes=0;const h=root(async(url:string,options:any={})=>{if(options.method){writes++;return {}}if(url.endsWith('/session'))return {authenticated:true};if(url.endsWith('/games'))return [];if(url.endsWith('/difficulties')){if(fail)throw Error('offline');return [{id:'normal'}]}if(url.endsWith('/registration-countries'))return [{id:'valdoria'}]});
 await expect(h.load()).rejects.toThrow();expect(h.authState.value).toBe('error');await h.create();expect(writes).toBe(0);fail=false;await h.load();expect(h.authState.value).toBe('signedIn');expect(h.canCreate.value).toBe(true);
});

it('UI finanças: lançamentos recentes primeiro, sem mutar registros, e horário da campanha em UTC',()=>{const h=root(()=>{});const rows=[{turn:0,sourceId:'capital'},{turn:3,sourceId:'a'},{turn:1,sourceId:'b'},{turn:3,sourceId:'c'}];expect(bankLedgerNewest(rows).map(r=>r.sourceId)).toEqual(['a','c','b','capital']);expect(rows[0].sourceId).toBe('capital');expect(h.formatGameDate('2030-01-01T00:00:00Z')).toBe('ter, 1 jan 2030');expect(h.formatGameDate('inválida')).toBe('Data indisponível');});
