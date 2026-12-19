import {describe,expect,it} from 'vitest'
import {existsSync,readFileSync} from 'node:fs'
import {parse,compileScript,compileStyle} from 'vue/compiler-sfc'
import {commandOperationPreview,commandOperations,type CommandOperation} from '../apps/web/utils/commandOperations.ts'

function card(id:string,tone:CommandOperation['tone'],decision=false):CommandOperation{
 return {id,title:id,type:'escort',status:'Em andamento',tone,...(decision?{decision:{id:'d-'+id,missionId:id,status:'pending',expiresTurn:10,title:'Decidir'}}:{})}
}
describe('Comando: visão operacional resumida',()=>{
 it('limita cards rotineiros sem ocultar decisões pendentes',()=>{
  const cards=[card('urgent','decision',true),card('one','active'),card('two','active'),card('three','active'),card('scheduled','preparation')]
  expect(commandOperationPreview(cards).map(item=>item.id)).toEqual(['urgent','one','two'])
  expect(cards).toHaveLength(5)
  expect(commandOperationPreview(['a','b','c','d'].map(id=>card(id,'decision',true))).map(item=>item.id)).toEqual(['a','b','c','d'])
 })
 it('usa tons semânticos distintos para decisões agendadas e pendentes',()=>{
  const missions=[{id:'a',contractId:'c',status:'awaiting_decision'},{id:'b',contractId:'c',status:'awaiting_decision'},{id:'r',contractId:'c',status:'returning',stageDueTurn:2}]
  const decisions=[{id:'d-a',missionId:'a',status:'pending',expiresTurn:1,title:'Responder'},{id:'d-b',missionId:'b',status:'pending',expiresTurn:1,title:'Responder'}]
  const rows=commandOperations({missions,decisions},[],[{kind:'decision',target:'d-b'}],0).current
  expect(rows.find(r=>r.id==='a')?.state).toBe('awaiting_decision')
  expect(rows.find(r=>r.id==='b')?.state).toBe('planned')
  expect(rows.find(r=>r.id==='r')?.state).toBe('returning')
 })
 for(const filename of ['apps/web/components/CommandOperationCard.vue','apps/web/components/CommandMobilization.vue','apps/web/components/CommandCountryContext.vue','apps/web/pages/index.vue']){
  it('compila '+filename,()=>{
   const {descriptor,errors}=parse(readFileSync(filename,'utf8'),{filename})
   expect(errors).toEqual([])
   expect(()=>compileScript(descriptor,{id:filename,inlineTemplate:true,fs:{fileExists:existsSync,readFile:p=>readFileSync(p,'utf8')}})).not.toThrow()
   for(const style of descriptor.styles)expect(compileStyle({source:style.content,filename,id:filename,scoped:style.scoped}).errors).toEqual([])
  })
 }
 it('mantém mapa, agenda, destinos e decisões no comando',()=>{
  const source=readFileSync('apps/web/pages/index.vue','utf8')
  expect(source).toContain('v-model:expanded="commandMapExpanded"')
  expect(source).toContain('@open="openCommandOperation(operation)"')
  expect(source).toContain('@click="openAgendaItem(item)"')
  expect(source).toContain('commandOperationPreview(commandCards.value.current)')
  expect(source).toContain('commandDeadlines.slice(0,3)')
 })
})
