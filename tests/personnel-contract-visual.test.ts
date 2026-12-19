import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { parse, compileScript, compileStyle } from 'vue/compiler-sfc'
import { gameStatus } from '../apps/web/utils/gameStatus.ts'

const read = (name:string) => readFileSync('apps/web/components/'+name+'.vue','utf8')
describe('Operadores e contratos: integração visual do comando',()=>{
 for(const name of ['PersonnelPanel','OperationsPanel','MetricBar']){
  it('compila '+name,()=>{
   const filename='apps/web/components/'+name+'.vue'
   const {descriptor,errors}=parse(read(name),{filename})
   expect(errors).toEqual([])
   expect(()=>compileScript(descriptor,{id:name,inlineTemplate:true,fs:{fileExists:existsSync,readFile:p=>readFileSync(p,'utf8')}})).not.toThrow()
   for(const style of descriptor.styles)expect(compileStyle({source:style.content,filename,id:name,scoped:style.scoped}).errors).toEqual([])
  })
 }
 it('mantém o estilo papel e ações de operadores, com capacidade no painel externo',()=>{
  const source=read('PersonnelPanel')
  expect(source).toContain('personnel-overview visual-panel')
  expect(source).toContain('label="Vínculos ativos" :value="data.employed" :maximum="data.capacity"')
  expect(source).toContain('operator-card operator-dossier roster-dossier')
  expect(source).toContain('background:linear-gradient(130deg,#fbf4e3,#ecdfc5)')
  expect(source).toContain('@pointerup="finishDossierSwipe"')
  expect(source).toContain('<PersonnelDossierProfile')
  expect(source).toContain("run('/recruitment/hire',{candidateId:c.id})")
 })
 it('mantém requisitos, impedimentos, ação de contrato e seleção originais',()=>{
  const source=read('OperationsPanel')
  expect(source).toContain('contract-list-card visual-panel visual-focus')
  expect(source).toContain('contract-list-terms')
  expect(source).toContain("{{c.minimumOperators}} {{c.minimumOperators===1?'operador':'operadores'}}")
  expect(source).toContain('impediments(c)[0]')
  expect(source).toContain('@click="showDossier(c.id)"')
  expect(source).toContain('@click="actOnContract(dossier)"')
  expect(source).toContain('formation-summary visual-panel')
  expect(source).toContain(':display-value="o.fit+\'/100\'" hide-label')
  expect(source).toContain(':disabled="!members.includes(o.id)&&(!canSelectOperator(o)||operatorCount>=maxFormationSize)"')
  expect(source).toContain('@change="toggleMember(o)"')
  expect(source).toContain('<ContractEstimates :contract="dossier" />')
  expect(gameStatus('rival_active').tone).toBe('active')
 })
})
