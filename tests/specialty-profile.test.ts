import {it,expect} from 'vitest'
import {specialtyProfile} from '../apps/web/utils/specialtyProfile.ts'
import rules from '../packages/rules/specialties.json' with {type:'json'}
import operations from '../packages/rules/operations.json' with {type:'json'}

it('apresenta as missões e o bônus conforme as regras de cada especialidade',()=>{
 for(const rule of rules.rules){
  const profile=specialtyProfile(rule.specialization)!
  expect(profile.effect).toBe(`${operations.stages[rule.stage]}: até +${rule.bonus} de desempenho`)
  expect(profile.missions.split(' · ')).toHaveLength(rule.types.length)
 }
 expect(specialtyProfile('explosives')?.missions).toBe('Recuperação')
 expect(specialtyProfile('medic')?.effect).toContain(`${operations.medicInjuryReduction*100}%`)
 expect(specialtyProfile('unknown')).toBeNull()
})
