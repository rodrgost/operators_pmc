import {expect,it} from 'vitest'
import {missionCashImpact,missionClosingReason,missionStageReason} from '../apps/web/utils/missionReportPresentation.ts'

it('saldo da missão soma as movimentações da própria missão, incluindo devolução',()=>{
 const ledger=[
  {sourceId:'mission:abc:mobilization',entryType:'mission_mobilization',amountCents:-40000},
  {sourceId:'mission:abc:advance',entryType:'mission_advance',amountCents:90000},
  {sourceId:'mission:abc:refund',entryType:'advance_refund',amountCents:-90000},
  {sourceId:'mission:abc-other:advance',entryType:'mission_advance',amountCents:200000},
  {sourceId:'salary:abc',entryType:'salary_payment',amountCents:-100000},
 ]
 expect(missionCashImpact('abc',ledger)).toEqual({netCents:-40000,mobilizationCents:40000})
 expect(missionCashImpact('abc-other',ledger)).toBeNull()
})

it('narra a etapa usando contribuições reais sem expor o sorteio ou inventar incidentes',()=>{
 const report={id:'mission:1',title:'Conferir os evacuados · falha',turn:4,
  assessment:{baseOutcome:'partial',rolledOutcome:'failure',conditionImpact:-9.7,leadershipImpact:4,leaderName:'Jonas Tavares',approachImpact:-3}}
 const narrative=missionStageReason(report)
 expect(narrative).toContain('conferência dos evacuados')
 expect(narrative).toContain('A condição da equipe limitou')
 expect(narrative).toContain('liderança de Jonas Tavares')
 expect(narrative).toContain('dificuldades além do previsto')
 expect(narrative).not.toMatch(/sorteio|pontuação|emboscada|pane|morreu|ritmo/)
 expect(missionStageReason(report)).toBe(narrative)
})

it('reconhece melhora em campo mesmo quando o desfecho continua parcial',()=>{
 const narrative=missionStageReason({assessment:{baseOutcome:'failure',rolledOutcome:'partial'}})
 expect(narrative).toContain('melhor do que a avaliação inicial')
 expect(narrative).not.toContain('dificuldades além do previsto')
})

it('não inventa fatores para relatórios antigos sem contribuições registradas',()=>{
 const narrative=missionStageReason({decisiveFactor:'condition',assessment:{baseOutcome:'partial',rolledOutcome:'partial'}})
 expect(narrative).toContain('por completo')
 expect(narrative).not.toMatch(/condição|liderança|kits/)
 expect(missionStageReason({})).toBe('')
})

it('distingue atraso, complicação e ferimento sem prometer conclusão da missão',()=>{
 expect(missionStageReason({title:'Localizar o item · atraso',assessment:{baseOutcome:'delay',rolledOutcome:'delay'}})).toContain('próximo dia')
 const report={title:'Recuperar o item · complicação',assessment:{baseOutcome:'success',rolledOutcome:'success',complication:true}}
 expect(missionStageReason(report)).toContain('sem novos ferimentos')
 expect(missionStageReason({...report,injury:{damage:11}})).not.toContain('sem novos ferimentos')
 expect(missionStageReason(report)).not.toContain('contrato concluído')
})

it('usa contexto de cobertura e preserva a continuação após abalo',()=>{
 const narrative=missionStageReason({title:'Cobertura do posto · 2/4 · sucesso',
  description:'Abordagem cautelosa. A equipe continuou com cautela após o abalo.',
  assessment:{baseOutcome:'success',rolledOutcome:'success',conditionImpact:0,kitImpact:0}})
 expect(narrative).toContain('cobertura prevista para este período')
 expect(narrative).toContain('continuou com cautela após o abalo')
 expect(narrative).not.toContain('kits')
})

it('explains a completed mission whose execution stage failed',()=>{
 expect(missionClosingReason({
  outcome:'completed',description:'',successPoints:4,requiredSuccessPoints:3,maximumSuccessPoints:8,
 },{outcome:'failure'})).toContain('A Execução falhou.')
})

it('explains automatic partial evacuation separately from normal completion',()=>{
 expect(missionClosingReason({
  outcome:'completed',description:'A equipe encerrou a evacuação com parte do objetivo cumprida.',
  earlyPartial:true,evacuationChoice:{automatic:true},
 })).toContain('aplicado automaticamente')
})
