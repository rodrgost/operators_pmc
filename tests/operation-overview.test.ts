import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import * as vue from 'vue'
import ts from 'typescript'
import * as presentation from '../apps/web/utils/headquartersPresentation.ts'
import { assignedMissionResources } from '../apps/web/utils/operationPresentation.ts'

const resources = {
 inventory: [
  {id:'a',name:'Kit A',missionId:'m'}, {id:'b',name:'Kit B',missionId:'other'},
  {id:'c',name:'Kit C',missionId:null},
 ],
 garage:{fleet:[{id:'v',name:'Veículo A',missionId:'m'},{id:'w',name:'Veículo B',missionId:null}]},
}
const componentPath = (name:string) => 'apps/web/components/'+name+'.vue'
function compile(name:string):any {
 const filename=componentPath(name)
 const {descriptor,errors}=parse(readFileSync(filename,'utf8'),{filename})
 expect(errors).toEqual([])
 const compiled=compileScript(descriptor,{id:name,inlineTemplate:true,fs:{fileExists:existsSync,readFile:p=>readFileSync(p,'utf8')}})
 for(const style of descriptor.styles)expect(compileStyle({source:style.content,filename,id:name,scoped:style.scoped}).errors).toEqual([])
 const code=ts.transpileModule(compiled.content,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
 const module={exports:{} as any}
 function require(path:string){
  if(path==='vue')return vue
  if(path.endsWith('/headquartersPresentation'))return presentation
  if(path==='./MetricBar.vue')return {default:compile('MetricBar')}
  if(path==='./MissionThumbnail.vue')return {default:{render:()=>h('span',{class:'mission-thumbnail'})}}
  if(path==='./StateBadge.vue')return {default:{props:['label'],render(this:{label:string}){return h('span',this.label)}}}
  throw Error(path)
 }
 runInNewContext(code,{module,exports:module.exports,require})
 return module.exports.default
}
const base={title:'Reconhecimento',status:'active',statusLabel:'Em execução',timingLabel:'Próxima etapa',timingValue:'04/01',completedStages:2,totalStages:5,operatorCount:3}
const render=(props:Record<string,unknown>,slots={})=>renderToString(createSSRApp({render:()=>h(compile('OperationOverviewCard'),{...base,...props},slots)}))
describe('Operações: visão resumida',()=>{
 it('conta somente equipamentos realmente vinculados à missão',()=>{
  const assigned=assignedMissionResources({id:'m',endedTurn:null},resources)
  expect(assigned.kits?.map(k=>k.id)).toEqual(['a'])
  expect(assigned.vehicles?.map(v=>v.id)).toEqual(['v'])
  expect(assignedMissionResources({id:'other',endedTurn:null},resources).vehicles).toEqual([])
  expect(resources.inventory).toHaveLength(3)
 })
 it('não atribui equipamentos atuais a uma missão histórica; diferencia ausência de dados de zero',()=>{
  expect(assignedMissionResources({id:'m',endedTurn:5},resources)).toEqual({})
  expect(assignedMissionResources({id:'m',endedTurn:null},null)).toEqual({})
  expect(assignedMissionResources({id:'m',endedTurn:null},{inventory:[]})).toEqual({kits:[],vehicles:undefined})
 })
 it('renderiza status, progresso por etapas, recursos conhecidos e ação principal',async()=>{
  const html=await render({id:'operations-m-m',kitCount:0,vehicleCount:1})
  expect(html).toContain('id="operations-m-m"')
  expect(html).toContain('data-action-card')
  expect(html).toContain('2/5')
  expect(html).toContain('width:40%')
  expect(html).toContain('Kits')
  expect(html).toContain('<dd>0</dd>')
  expect(html).toContain('Veículos próprios')
  expect(html).toContain('Consultar operação')
 })
 it('histórico não inventa quantidades; decisões permanecem no card',async()=>{
  const html=await render({archived:true,ended:true,status:'completed',statusLabel:'Concluído'},{urgent:()=>h('p',{id:'operations-d-d'},'Decisão pendente')})
  expect(html).toContain('operation-archive')
  expect(html).toContain('Consultar resultado')
  expect(html).not.toContain('Veículos próprios')
  expect(html).not.toContain('Kits')
  expect(html).toContain('operations-d-d')
 })
 it('valida compilação do painel e preserva acesso direto aos relatórios e decisões',()=>{
  const filename=componentPath('OperationsPanel')
  const source=readFileSync(filename,'utf8')
  const {descriptor,errors}=parse(source,{filename})
  expect(errors).toEqual([])
  expect(()=>compileScript(descriptor,{id:'operations',inlineTemplate:true,fs:{fileExists:existsSync,readFile:p=>readFileSync(p,'utf8')}})).not.toThrow()
  expect(source).toContain("details(mission,'reports')")
  expect(source).toContain("resolveDecision(missionDecisions.get(m.id).id,$event)")
  expect(source).toContain('missionDetailTab')
  expect(source).not.toContain('briefingPages')
 })
 it('retirada requer confirmação da missão selecionada, status elegível e ausência de outra ordem',()=>{
  const source=readFileSync(componentPath('OperationsPanel'),'utf8')
  const fn=source.slice(source.indexOf('function confirmWithdrawal('),source.indexOf('async function details('))
  const posts:string[]=[],mission={id:'m',status:'active'}
  const ctx:any={selectedMission:{value:mission},withdrawal:{value:null},locked:{value:false},scheduled:()=>[],run:(path:string)=>posts.push(path)}
  runInNewContext(ts.transpileModule(fn+';globalThis.confirm=confirmWithdrawal;',{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText,ctx)
  ctx.confirm(mission);expect(posts).toEqual([])
  ctx.withdrawal.value=mission
  ctx.confirm({...mission,status:'completed'});expect(posts).toEqual([])
  ctx.locked.value=true;ctx.confirm(mission);expect(posts).toEqual([])
  ctx.locked.value=false;ctx.scheduled=()=>[{}];ctx.confirm(mission);expect(posts).toEqual([])
  ctx.scheduled=()=>[];ctx.confirm(mission);expect(posts).toEqual(['/missions/m/withdraw'])
 })
})
