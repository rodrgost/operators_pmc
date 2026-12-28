import {it,expect} from 'vitest'
import {offerMilestone,offerAdvanceNote,nothingUnderway} from '../apps/web/utils/offerMilestone.ts'
import {nextAdvance} from '../apps/web/utils/turnSelection.ts'

const offer=(expiresTurn:number,extra={})=>({source:'commercial',status:'available',expiresTurn,...extra})
const suggest=(turn:number,operations:any,agenda:any[]=[{dueTurn:31}])=>{
 const milestone=offerMilestone(turn,operations)
 return nextAdvance(turn,{agenda:milestone?[...agenda,milestone]:agenda}).turns
}
it('para na véspera do vencimento e depois na chegada das novas ofertas',()=>{
 const operations={capacity:1,contracts:[offer(7),offer(7)],missions:[]}
 expect(suggest(0,operations)).toBe(6)
 expect(offerAdvanceNote(offerMilestone(0,operations)!)).toBe('2 ofertas a vencer')
 expect(suggest(6,operations)).toBe(1)
 expect(offerAdvanceNote(offerMilestone(6,operations)!)).toBe('novos contratos')
})
it('sem oferta comercial aberta, vai até a próxima renovação',()=>{
 const operations={capacity:1,contracts:[offer(20,{source:'world'}),offer(14,{status:'rival_active'})],missions:[]}
 expect(suggest(8,operations)).toBe(6)
})
it('não interrompe quando todas as vagas de operação estão ocupadas',()=>{
 const missions=[{status:'active'}],contracts=[offer(7)]
 expect(offerMilestone(0,{capacity:1,contracts,missions})).toBeNull()
 expect(offerMilestone(0,{capacity:1,contracts:[...contracts,{status:'accepted'}],missions:[]})).toBeNull()
 expect(offerMilestone(0,{capacity:2,contracts,missions})).not.toBeNull()
 expect(offerMilestone(0,null)).toBeNull()
})
it('compromisso mais próximo continua valendo',()=>{
 expect(suggest(0,{capacity:1,contracts:[offer(7)],missions:[]},[{dueTurn:3}])).toBe(3)
})
it('missões encerradas não contam como em andamento',()=>{
 expect(nothingUnderway({missions:[{status:'completed'}]})).toBe(true)
 expect(nothingUnderway({missions:[{status:'awaiting_decision'}]})).toBe(false)
})
