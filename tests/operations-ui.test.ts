import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';
import {contractImpediments} from '../apps/web/utils/contractImpediments.ts';
import {evaluateSurveyPreparation} from '../packages/engine/survey-recommendations.ts';
for(const failAt of ['write','refresh'] as const){
 it(`UI operações: retry após perda em ${failAt} mantém comando mesmo ao reabrir o painel`,async()=>{
  const source=readFileSync('apps/web/components/OperationsPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'');
  const store:Record<string,any>={},actions=new Map<string,any>(),posted:any[]=[];let fail=true,ids=0;
  const transport=async(_path:string,options:any={})=>{
   if(options.method){posted.push(options.body);actions.set(options.body.requestId,options.body);if(failAt==='write'&&fail){fail=false;throw Error('response lost')}return {};}
   if(failAt==='refresh'&&fail&&actions.size){fail=false;throw Error('refresh lost')}
   return {operators:[],candidates:[],squads:[],contracts:[],missions:[],decisions:[],stateVersion:actions.size};
  };
  function mount(){
   const context:any={useNavigationNews:()=>({sync:()=>{},markRead:()=>{},status:()=>''}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),defineProps:()=>({game:{id:'g',stateVersion:0}}),defineEmits:()=>()=>{},ref:(value:any)=>({value}),computed:(input:any)=>typeof input==='function'?{get value(){return input()}}:{get value(){return input.get()},set value(v){input.set(v)}},useState:(key:string,init:any)=>store[key]??(store[key]={value:init()}),watch:()=>{},onMounted:()=>{},onBeforeUnmount:()=>{},crypto:{randomUUID:()=>`action-${++ids}`},$fetch:transport};
   runInNewContext(ts.transpileModule(source+';globalThis.harness={run,refresh,pending};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context);
   return context.harness;
  }
  let h=mount();await h.refresh();await h.run('/contracts/contract/accept',{});expect(h.pending.value).not.toBeNull();
  h=mount();await h.refresh();await h.run('/contracts/contract/accept',{});
  expect(posted).toHaveLength(2);expect(posted[1]).toEqual(posted[0]);expect(actions.size).toBe(1);expect(h.pending.value).toBeNull();
 });
}

it('UI contratos: aceitos e aceites agendados precedem ofertas, com próximos prazos e sem alterar a origem',()=>{
 const source=readFileSync('apps/web/components/OperationsPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'');
 const ctx:any={contractImpediments,missionOperatorEligible:()=>true,missionFitWeights:()=>[],missionFitScore:()=>0,useNavigationNews:()=>({markRead:()=>{}}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),defineProps:()=>({game:{id:'g'},mode:'contracts'}),defineEmits:()=>()=>{},ref:(value:any)=>({value}),computed:(input:any)=>typeof input==='function'?{get value(){return input()}}:{get value(){return input.get()},set value(v){input.set(v)}},useState:(_key:string,init:any)=>({value:init()}),watch:()=>{},onMounted:()=>{},onBeforeUnmount:()=>{}};
 runInNewContext(ts.transpileModule(source+';globalThis.h={data,people,contracts,contractGroups,operationSlotFree};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx);
 const h=ctx.h;const rows=[{id:'blocked',status:'available',expiresTurn:1,diplomacy:{restricted:true}},{id:'rival',status:'rival_active',expiresTurn:0},{id:'late',status:'available',expiresTurn:20},{id:'soon',status:'available',expiresTurn:3},{id:'queued',status:'available',expiresTurn:10},{id:'accepted',status:'accepted',expiresTurn:12}];
 h.people.value={operators:[{id:'a',employment:{}},{id:'b',employment:{}}]};
 h.data.value={contracts:rows,missions:[],capacity:1,pendingOrders:[{kind:'accept',target:'queued'}]};
 expect(h.contracts.value.map((c:any)=>c.id)).toEqual(['accepted','queued','soon','late','blocked','rival']);expect(rows.map(c=>c.id)).toEqual(['blocked','rival','late','soon','queued','accepted']);
 const groups=()=>h.contractGroups.value.map((group:any)=>[group.title,...group.contracts.map((c:any)=>c.id)]);
 expect(groups()).toEqual([['Posso fazer agora','accepted','queued','soon','late'],['O que falta para fazer','blocked'],['Agendados, com rivais ou encerrados','rival']]);
 h.data.value={...h.data.value,missions:[{id:'m',status:'active'}]};
 expect(groups()[0][0]).toBe('Prontos, à espera de vaga de operação');
});

it('UI levantamento atualiza recomendações conforme equipe e kits selecionados',()=>{
 const source=readFileSync('apps/web/components/OperationsPanel.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'');
 const ctx:any={evaluateSurveyPreparation,useNavigationNews:()=>({}),useActionFeedback:()=>({feedbackTarget:{value:''},captureAction:()=>{}}),defineProps:()=>({game:{id:'g'},mode:'contracts'}),defineEmits:()=>()=>{},ref:(value:any)=>({value}),computed:(input:any)=>typeof input==='function'?{get value(){return input()}}:{get value(){return input.get()},set value(v){input.set(v)}},useState:(_key:string,init:any)=>({value:init()}),watch:()=>{},onMounted:()=>{},onBeforeUnmount:()=>{}};
 runInNewContext(ts.transpileModule(source+';globalThis.h={data,people,selectedContract,members,equipmentIds,surveyPreparation};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx);
 const h=ctx.h;
 h.selectedContract.value={returnObjective:{kind:'survey',detail:'detalhado',minimumPerception:55,minimumKitQuality:2}};
 h.people.value={operators:[{id:'a',name:'Ana',attributes:{perception:50}},{id:'b',name:'Bia',attributes:{perception:60}}]};
 h.data.value={logistics:{inventory:[{id:'kit',category:'sniper',quality:2,ready:true}]},pendingOrders:[]};
 h.members.value=['a'];
 expect(h.surveyPreparation.value.perception.met).toBe(false);
 expect(h.surveyPreparation.value.kit.met).toBe(false);
 h.members.value=['a','b'];h.equipmentIds.value=['kit'];
 expect(h.surveyPreparation.value.perception.best.name).toBe('Bia');
 expect(h.surveyPreparation.value.perception.met).toBe(true);
 expect(h.surveyPreparation.value.kit.met).toBe(true);
 h.equipmentIds.value=[];expect(h.surveyPreparation.value.kit.met).toBe(false);
});

it('UI operações: histórico individual consegue abrir missão fora das últimas 30 e descarta resposta de campanha antiga',async()=>{
 const source=readFileSync('apps/web/components/OperationsPanel.vue','utf8');
 const start=source.indexOf('let loadingArchiveTarget');
 const code=source.slice(start,source.indexOf('watch(()=>[props.cardTarget',start));
 const props:any={game:{id:'g'},active:true,cardTarget:{id:'operations-m-old',report:true}};
 const focusedArchive={value:null as any},calls:string[]=[],resolvers:((m:any)=>void)[]=[];
 const context:any={props,focusedArchive,missionDirectory:{value:[]},base:()=>'/api/v1/games/'+props.game.id,error:{value:''},emit:()=>{},$fetch:(url:string)=>{calls.push(url);return new Promise(resolve=>resolvers.push(resolve))}};
 runInNewContext(ts.transpileModule(code+';globalThis.load=loadArchiveTarget;',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,context);
 const first=context.load(props.cardTarget);await context.load(props.cardTarget);
 expect(calls).toEqual(['/api/v1/games/g/missions/old']);
 resolvers[0]({id:'old',crew:[],endedTurn:10});await first;
 expect(focusedArchive.value).toMatchObject({gameId:'g',mission:{id:'old'}});
 props.cardTarget={id:'operations-m-other',report:true};
 const second=context.load(props.cardTarget);props.game={id:'new'};
 resolvers[1]({id:'other'});await second;
 expect(focusedArchive.value.mission.id).toBe('old');
});
