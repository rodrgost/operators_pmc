import {expect,it} from 'vitest'
import {contractFit,contractRisk,contractTurns,teamCapacity} from '../apps/web/utils/contractFit.ts'
import {contractImpediments} from '../apps/web/utils/contractImpediments.ts'
import {missionFitWeights} from '../apps/web/utils/missionFitScore.ts'
import operations from '../packages/rules/operations.json' with {type:'json'}

const operator=(value:number,extra={})=>({attributes:{combat:value,stealth:value,technical:value,perception:value,endurance:value,leadership:value},health:100,fatigue:0,morale:100,...extra})
const contract=(min:number,max:number)=>({type:'rescue',minimumOperators:2,estimatedDifficulty:{min,max},estimatedRisk:{min:30,max:50}})

it('encaixe: usa os pesos, a condição e a liderança do motor',()=>{
 const weights=missionFitWeights('rescue')
 expect(teamCapacity(weights,[operator(50),operator(50)])).toBeCloseTo(50+50*operations.leaderWeight)
 const tired=(1-90/operations.fatigueDivisor)
 expect(teamCapacity(weights,[operator(50,{fatigue:90})])).toBeCloseTo(50*tired+50*operations.leaderWeight)
})

it('encaixe: compara com toda a faixa estimada de dificuldade',()=>{
 const roster=[operator(50),operator(50),operator(10)]
 expect(contractFit(contract(30,54),roster,8)).toMatchObject({level:'ready',capacity:54})
 expect(contractFit(contract(40,55),roster,8)?.level).toBe('close')
 expect(contractFit(contract(69,80),roster,8)?.level).toBe('close')
 expect(contractFit(contract(70,80),roster,8)?.level).toBe('below')
})

it('encaixe: respeita as vagas do transporte',()=>{
 const zero=operator(0)
 const roster=[{...zero,attributes:{...zero.attributes,combat:90}},{...zero,attributes:{...zero.attributes,perception:90}},{...zero,attributes:{...zero.attributes,endurance:90}}]
 expect(contractFit(contract(0,10),roster,2)!.capacity).toBeLessThan(contractFit(contract(0,10),roster,3)!.capacity)
})

it('encaixe e risco: não inventam valor sem estimativa ou sem equipe mínima',()=>{
 const unknown={...contract(0,100),intelligence:{topics:{difficulty:{estimate:null},risk:{estimate:null}}}}
 expect(contractFit(unknown,[operator(50),operator(50)],8)).toBeNull()
 expect(contractRisk(unknown)).toBeNull()
 expect(contractFit(contract(10,20),[operator(50)],8)).toBeNull()
 expect(contractRisk(contract(10,20))?.band).toBe('moderate')
})

it('duração e efetivo: cobertura longa soma dias, e a falta de gente vira impedimento',()=>{
 expect(contractTurns({})).toBe(4)
 expect(contractTurns({securityCoverage:{turns:5,minimumOperators:3}})).toBe(7)
 expect(contractImpediments({status:'available',minimumOperators:3},null,[],1)).toEqual(['Faltam 2 operadores disponíveis'])
 expect(contractImpediments({status:'available',minimumOperators:3},null,[],3)).toEqual([])
})
