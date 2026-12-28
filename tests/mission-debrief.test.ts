import {it,expect} from 'vitest'
import {debriefCrew,debriefHighlight,debriefReason,debriefTone,endedSince,type DebriefReport} from '../apps/web/utils/missionDebrief.ts'

const closing=(extra:Partial<DebriefReport>={}):DebriefReport=>({outcome:'completed',description:'',paymentCents:400,totalPaidCents:500,rewardCents:500,successPoints:8,requiredSuccessPoints:3,maximumSuccessPoints:8,...extra} as DebriefReport)
const stage=(skillSpecialists:Record<string,string[]>,extra:Partial<DebriefReport>={}):DebriefReport=>({outcome:'success',assessment:{skillSpecialists},...extra})

it('reúne só as missões encerradas neste avanço, em ordem',()=>{
 const missions=[{id:'late',endedTurn:9},{id:'old',endedTurn:4},{id:'live',endedTurn:null},{id:'early',endedTurn:6}]
 expect(endedSince(missions,4)).toEqual(['early','late'])
 expect(endedSince(missions,9)).toEqual([])
})
it('tom diferencia sucesso, resultado parcial, retirada e fracasso',()=>{
 expect(debriefTone(closing())).toBe('success')
 expect(debriefTone(closing({totalPaidCents:250}))).toBe('warning')
 expect(debriefTone(closing({earlyPartial:true}))).toBe('warning')
 expect(debriefTone(closing({outcome:'withdrawn'}))).toBe('warning')
 expect(debriefTone(closing({outcome:'failed'}))).toBe('danger')
})
it('destaque é quem ficou em primeiro mais vezes; empate não inventa vencedor',()=>{
 const reports=[stage({combat:['Ana','Beto'],perception:['Beto','Ana']}),stage({combat:['Ana','Beto']}),closing()]
 expect(debriefHighlight(reports)).toEqual({name:'Ana',best:2,checks:3})
 const tie=[stage({combat:['Ana','Beto'],perception:['Beto','Ana']})]
 expect(debriefHighlight(tie)).toBeNull()
 tie[0].assessment!.specialtyContributions=[{operator:'Beto',impact:2}]
 expect(debriefHighlight(tie)?.name).toBe('Beto')
 expect(debriefHighlight([closing()])).toBeNull()
})
it('equipe junta experiência, promoção e ferimento desta missão',()=>{
 const reports=[
  stage({}, {injury:{name:'Ana',severity:'serious',damage:35}}),
  closing({
   crewAtReturn:[{operatorId:'a',name:'Ana',health:65},{operatorId:'b',name:'Beto',health:90}],
   progression:[{operatorId:'a',name:'Ana',xpGained:60,level:2,xp:5}],promotions:[{operatorId:'a',level:2}],
  }),
 ]
 const [ana,beto]=debriefCrew(reports)
 expect(ana).toMatchObject({xpGained:60,level:2,promoted:true,injury:'Ferimento grave'})
 expect(beto).toMatchObject({promoted:false,injury:''})
 expect(beto.xpGained).toBeUndefined()
})
it('motivo usa o relatório e trata retirada por abalo',()=>{
 expect(debriefReason([closing()])).toContain('8 de 8 pontos')
 expect(debriefReason([closing({outcome:'withdrawn',shockWithdrawal:true})])).toBe('A equipe se retirou após o abalo.')
 expect(debriefReason([])).toBe('')
})
