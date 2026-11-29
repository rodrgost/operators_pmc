import {expect,it} from 'vitest'
import {rosterRecommendation} from '../apps/web/utils/rosterRecommendation.ts'

const ready={employment:{end_turn:null},health:100,fatigue:0,availability:'available'}

it('prioriza tratamento ou descanso conforme a indisponibilidade',()=>{
 expect(rosterRecommendation({...ready,health:30,availability:'recovery_needed'},false)).toBe('recovery')
 expect(rosterRecommendation({...ready,health:80,fatigue:90,availability:'exhausted'},false)).toBe('rest')
 expect(rosterRecommendation(ready,false)).toBeNull()
})

it('omite recomendações para operadores sem vínculo',()=>{
 expect(rosterRecommendation({...ready,employment:null,health:5},false)).toBeNull()
})

it('omite recomendações quando há ordem agendada ou reserva',()=>{
 expect(rosterRecommendation({...ready,health:30},true)).toBeNull()
 expect(rosterRecommendation({...ready,health:30,reservation:{kind:'mission'}},false)).toBeNull()
})
