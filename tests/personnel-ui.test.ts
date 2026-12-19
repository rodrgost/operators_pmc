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
