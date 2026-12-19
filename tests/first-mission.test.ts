import {it,expect} from 'vitest'
import {firstMissionGuide} from '../apps/web/utils/firstMission.ts'
const steps=[{id:'recruit',title:'Recrutar',tab:'operators',done:false},{id:'kits',title:'Kits',tab:'infrastructure',done:false},{id:'mission',title:'Missão',tab:'contracts',done:false}]
it('primeira missão: aponta o primeiro requisito pendente usando o progresso salvo',()=>{
 const saved={steps:steps.map(s=>({...s,done:s.id==='recruit'}))}
 const guide=firstMissionGuide(saved)!
 expect(guide.completed).toBe(1);expect(guide.next.id).toBe('kits');expect(guide.next.section).toBe('catalog')
 expect(firstMissionGuide(JSON.parse(JSON.stringify(saved)))).toEqual(guide)
})
it('primeira missão: contratação planejada não conta como concluída e orienta confirmação',()=>{
 const guide=firstMissionGuide({steps,pendingOrders:[{kind:'hire'},{kind:'hire'}]})!
 expect(guide.completed).toBe(0);expect(guide.next.title).toBe('Confirme as contratações');expect(guide.next.section).toBe('roster')
 expect(firstMissionGuide({steps,pendingOrders:[{kind:'hire'}]},0)!.next.section).toBe('recruitment')
 expect(firstMissionGuide({steps,pendingOrders:[{kind:'hire'}]},1)!.next.section).toBe('roster')
})
it('primeira missão: entrega em andamento leva ao estoque sem sugerir outra compra',()=>{
 const guide=firstMissionGuide({steps:steps.map(s=>({...s,done:s.id==='recruit'})),agenda:[{tab:'infrastructure',title:'Kit Combate I · entrega',dueTurn:4}]})!
 expect(guide.next.section).toBe('inventory');expect(guide.completed).toBe(1)
})
it('primeira missão: missão já iniciada encerra o roteiro mesmo se requisitos atuais mudarem',()=>{
 expect(firstMissionGuide({steps:steps.map(s=>({...s,done:s.id==='mission'}))})).toBeNull()
 expect(firstMissionGuide(null)).toBeNull()
})



it('primeira missão: contrato aceito orienta composição direta e abre o contrato',()=>{
 const guide=firstMissionGuide({steps:steps.map(step=>({...step,done:step.id!=='mission'})),firstMission:{acceptedContractId:'c'}})!
 expect(guide.total).toBe(3)
 expect(guide.next).toMatchObject({id:'mission',title:'Monte a formação',contractId:'c'})
})
it('primeira missão: compra agendada não sugere comprar novamente',()=>{
 const guide=firstMissionGuide({steps:steps.map(step=>({...step,done:step.id==='recruit'})),pendingOrders:[{kind:'purchase'}]})!
 expect(guide.next).toMatchObject({id:'kits',title:'Confirme a compra dos kits',section:'inventory'})
})
it('primeira missão: lançamento planejado aguarda confirmação e prioriza conflitos',()=>{
 const command={steps,firstMission:{queuedContractId:'c'}}
 expect(firstMissionGuide(command)!.next).toMatchObject({id:'mission',title:'Confirme a mobilização',contractId:'c',review:false})
 expect(firstMissionGuide({...command,planningError:'Conflito'})!.next).toMatchObject({title:'Revise o planejamento',review:true})
})

it('primeira missão: conflito em qualquer etapa deve ser resolvido antes de avançar',()=>{
 expect(firstMissionGuide({steps,pendingOrders:[{kind:'hire'},{kind:'hire'}],planningError:'Conflito'})!.next).toMatchObject({title:'Revise o planejamento',review:true})
})
