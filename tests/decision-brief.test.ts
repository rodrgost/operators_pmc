import {expect,it} from 'vitest'
import {decisionBrief} from '../apps/web/utils/decisionBrief.ts'

const operator=(id:string,name:string,extra={})=>({id,name,specialization:'assault',health:90,fatigue:12,shakenTurns:0,injurySeverity:'none',...extra})
const mission=(report:any,extra={})=>({
 leaderId:'a',deputyId:'b',crew:['a','b','c'].map(operatorId=>({operatorId})),totalStages:4,completedStages:2,successPoints:3,
 advanceCents:100000,directives:{riskTolerance:'medium'},recentReports:[{outcome:'decision',description:'Texto do relatório.',...report}],...extra,
})
const contract={rewardCents:800000,estimatedRisk:{min:50,max:74}}
const standard={id:'decision-m-2',fallbackAction:'withdraw',description:'Genérico.'}
const crew=[operator('a','Ana Melo'),operator('b','Bia Reis'),operator('c','Caio Luz')]
const plain=(text:string)=>text.replace(/\u00a0/g,' ')

it('decisão: risco acima do plano cita limite, tolerância e líder',()=>{
 const brief=decisionBrief(standard,mission({decisionReason:'exposure'}),contract,crew)
 expect(brief.reason).toBe('O risco avaliado, de até 74 em 100, passou do limite de 60 que você aceitou no plano (tolerância média).')
 expect(brief.people.map(person=>person.operator.name)).toEqual(['Ana Melo'])
 expect(plain(brief.progress!)).toBe('A equipe tem 3 pontos e pode chegar a 7. Concluir a missão exige 3 e paga até US$ 7.000 no total.')
 expect(plain(brief.options.withdraw!)).toContain('devolve o adiantamento de US$ 1.000 e perde 2 de reputação')
 expect(brief.options.safer).toContain('40% menos chance de complicação')
})

it('decisão: resultado fraco mostra os pontos obtidos',()=>{
 const brief=decisionBrief(standard,mission({decisionReason:'results'},{successPoints:1}),contract,crew)
 expect(brief.reason).toContain('renderam 1 ponto de 4 possíveis')
})

it('decisão: abalo nomeia o ferido e quem ficou abalado',()=>{
 const people=[operator('a','Ana Melo',{shakenTurns:3}),operator('b','Bia Reis',{health:30,injurySeverity:'serious'}),operator('c','Caio Luz',{shakenTurns:3})]
 const brief=decisionBrief({...standard,id:'shock-decision-m-2'},mission({}),contract,people)
 expect(brief.reason).toBe('Bia Reis sofreu um ferimento grave. Ana Melo e Caio Luz estão abalados e rendem menos sob pressão.')
 expect(brief.people.every(person=>person.alert)).toBe(true)
 expect(brief.people).toHaveLength(3)
})

it('decisão: campanha salva sem motivo estruturado e sem contrato mantém o texto do relatório, sem inventar valores',()=>{
 const brief=decisionBrief(standard,mission({}),undefined,[])
 expect(brief.reason).toBe('Texto do relatório.')
 expect(brief.people).toEqual([])
 expect(brief.progress).not.toContain('paga')
})
