import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
for(const failAt of ['write','refresh'] as const){
 it(`UI pessoal: retry após perda em ${failAt} mantém comando mesmo ao reabrir o painel`,async()=>{
  const source=readFileSync('apps/web/components/PersonnelPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'');
  const store:Record<string,any>={},actions=new Map<string,any>(),posted:any[]=[];let fail=true,ids=0;
  const transport=async(_path:string,options:any={})=>{
   if(options.method){posted.push(options.body);actions.set(options.body.requestId,options.body);if(failAt==='write'&&fail){fail=false;throw Error('response lost')}return {action:'dismiss'};}
   if(failAt==='refresh'&&fail&&actions.size){fail=false;throw Error('refresh lost')}
   return {operators:[],candidates:[],squads:[],stateVersion:actions.size};
  };
  function mount(){
   const context:any={useNavigationNews:()=>({sync:()=>{},markRead:()=>{},status:()=>''}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),defineProps:()=>({game:{id:'g',stateVersion:0}}),defineEmits:()=>()=>{},ref:(value:any)=>({value}),computed:(input:any)=>typeof input==='function'?{get value(){return input()}}:{get value(){return input.get()},set value(v){input.set(v)}},useState:(key:string,init:any)=>store[key]??(store[key]={value:init()}),watch:()=>{},onMounted:()=>{},crypto:{randomUUID:()=>`action-${++ids}`},$fetch:transport};
   runInNewContext(ts.transpileModule(source+';globalThis.harness={run,refresh,pending,notice};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context);
   return context.harness;
  }
  let h=mount();await h.refresh();await h.run('/operators/a/dismiss',{});expect(h.pending.value).not.toBeNull();
  h=mount();await h.refresh();await h.run('/operators/a/dismiss',{});
  expect(posted).toHaveLength(2);expect(posted[1]).toEqual(posted[0]);expect(actions.size).toBe(1);expect(h.pending.value).toBeNull();expect(h.notice.value).toContain('Operador dispensado');
 });
}
it('UI pessoal: ordem de missão aparece em todos os operadores selecionados',()=>{
 const source=readFileSync('apps/web/components/PersonnelPanel.vue','utf8')
 const declaration=source.split('\n').find(line=>line.startsWith('const scheduled='))
 expect(declaration).toBeDefined()
 const start={kind:'start',target:'contract',command:{memberIds:['a','b']}}
 const rest={kind:'activity',target:'c',command:{}}
 const context:any={data:{value:{pendingOrders:[start,rest]}}}
 runInNewContext(ts.transpileModule(declaration+';globalThis.scheduled=scheduled;', {compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context)
 expect(context.scheduled('a')).toEqual([start])
 expect(context.scheduled('b')).toEqual([start])
 expect(context.scheduled('c')).toEqual([rest])
 expect(context.scheduled('d')).toEqual([])
})

it('UI pessoal: trocar de ficha ou aba descarta respostas antigas e pagina sem duplicar',async()=>{
 const source=readFileSync('apps/web/components/PersonnelPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'');
 const store:Record<string,any>={},requests:{url:string;resolve:(value:any)=>void}[]=[];
 const context:any={useNavigationNews:()=>({}),useActionFeedback:()=>({}),defineProps:()=>({game:{id:'g',stateVersion:0}}),defineEmits:()=>()=>{},
  ref:(value:any)=>({value}),computed:(input:any)=>typeof input==='function'?{get value(){return input()}}:{get value(){return input.get()},set value(v){input.set(v)}},
  useState:(key:string,init:any)=>store[key]??(store[key]={value:init()}),watch:()=>{},onMounted:()=>{},nextTick:()=>{},
  $fetch:(url:string)=>new Promise(resolve=>requests.push({url,resolve}))};
 runInNewContext(ts.transpileModule(source+';globalThis.harness={showOperatorHistory,selectHistoryTab,loadHistoryPage,closeOperatorHistory,history,historyStatus,historyHasMore};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context);
 const h=context.harness;
 const a=h.showOperatorHistory('a');
 h.selectHistoryTab('familiarity');
 const b=h.showOperatorHistory('b');
 expect(requests.map(r=>r.url)).toEqual([
  '/api/v1/games/g/operators/a/participations?limit=20&offset=0',
  '/api/v1/games/g/operators/a/familiarity?limit=20&offset=0',
  '/api/v1/games/g/operators/b/participations?limit=20&offset=0',
 ]);
 const first=Array.from({length:20},(_,i)=>({missionId:'m'+i}));
 requests[2].resolve(first);await b;
 requests[0].resolve([{missionId:'old'}]);await a;
 requests[1].resolve([{operatorId:'stale'}]);await Promise.resolve();
 expect(h.history.value).toEqual(first);expect(h.historyHasMore.value).toBe(true);
 const more=h.loadHistoryPage();expect(requests[3].url).toContain('offset=20');
 requests[3].resolve([{missionId:'m20'}]);await more;
 expect(h.history.value).toEqual([...first,{missionId:'m20'}]);expect(h.historyHasMore.value).toBe(false);
 h.selectHistoryTab('history');h.closeOperatorHistory('b');
 requests[4].resolve([{title:'late'}]);await Promise.resolve();
 expect(h.history.value).toEqual([]);
});
