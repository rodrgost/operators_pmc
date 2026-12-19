import specialtyRules from '../../../packages/rules/specialties.json' with {type:'json'}
import operationRules from '../../../packages/rules/operations.json' with {type:'json'}
import {missionTypeNames} from './gameLabels.ts'

export function specialtyProfile(specialization:string|undefined){
 if(specialization==='medic')return {
  missions:'Todas as missões',
  effect:`Reduz em ${Math.round(operationRules.medicInjuryReduction*100)}% o dano de ferimentos`,
 }
 const rule=specialtyRules.rules.find(item=>item.specialization===specialization)
 if(!rule)return null
 return {
  missions:rule.types.map(type=>missionTypeNames[type]??type).join(' · '),
  effect:`${operationRules.stages[rule.stage]}: até +${rule.bonus} de desempenho`,
 }
}
