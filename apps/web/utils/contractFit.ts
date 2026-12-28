import operations from '../../../packages/rules/operations.json' with {type:'json'}
import {riskBand,type RiskBand} from '../../../packages/engine/risk-band.ts'
import {extraSecurityTurns} from '../../../packages/engine/security-coverage.ts'
import {missionFitWeights} from './missionFitScore.ts'

interface Estimate {min:number;max:number}
interface FitOperator {attributes?:Record<string,number>;health?:number;fatigue?:number;morale?:number}
export type FitLevel='ready'|'close'|'below'
export interface ContractFit {level:FitLevel;capacity:number;difficulty:Estimate}

export const riskBandLabels:Record<RiskBand,string>={low:'Risco baixo',moderate:'Risco moderado',high:'Risco elevado'}
export const fitLabels:Record<FitLevel,string>={ready:'Equipe preparada',close:'Equipe no limite',below:'Equipe abaixo'}

/** Same condition factor the engine applies to each attribute at the start of a mission. */
function condition(operator:FitOperator){
 const health=Math.max(operations.minimumConditionFactor,(operator.health??100)/100)
 return health*(1-(operator.fatigue??0)/operations.fatigueDivisor)*(operations.moraleBase+(operator.morale??100)/operations.moraleDivisor)
}

/** Expected score before kits, specialties, familiarity, approach and luck. */
export function teamCapacity(weights:readonly [string,number][],crew:readonly FitOperator[]){
 if(!crew.length)return 0
 const skills=weights.reduce((total,[attribute,weight])=>{
  const [best=0,second=best]=crew.map(operator=>(operator.attributes?.[attribute]??0)*condition(operator)).sort((a,b)=>b-a)
  return total+(best*operations.bestSpecialistWeight+second*operations.secondSpecialistWeight)*weight
 },0)
 return skills+Math.max(...crew.map(operator=>operator.attributes?.leadership??0))*operations.leaderWeight
}

/** Adds, one by one, the operator that helps most. A quick suggestion, not an exhaustive search. */
function strongestTeam<T extends FitOperator>(weights:readonly [string,number][],roster:readonly T[],minimum:number,limit:number){
 const team:T[]=[]
 let capacity=0
 while(team.length<limit){
  let pick:T|undefined,best=-Infinity
  for(const operator of roster){
   if(team.includes(operator))continue
   const value=teamCapacity(weights,[...team,operator])
   if(value>best){best=value;pick=operator}
  }
  if(!pick||team.length>=minimum&&best<=capacity)break
  team.push(pick);capacity=best
 }
 return capacity
}

/** Null when the difficulty is unknown or there are not enough operators to compare. */
export function contractFit(contract:any,roster:readonly FitOperator[],seatLimit:number):ContractFit|null{
 const minimum=Math.max(2,contract.minimumOperators??2)
 const difficulty:Estimate|null=contract.intelligence?contract.intelligence.topics?.difficulty?.estimate??null:contract.estimatedDifficulty??null
 const weights=missionFitWeights(contract.type)
 if(!difficulty||!weights.length||roster.length<minimum)return null
 const capacity=strongestTeam(weights,roster,minimum,Math.max(minimum,seatLimit))
 // Judged against the whole estimated range, with the margins the engine uses for full and partial results.
 const level=capacity-difficulty.max>=operations.successMargin?'ready':capacity-difficulty.min<operations.partialMargin?'below':'close'
 return {level,capacity:Math.round(capacity),difficulty}
}

export function contractRisk(contract:any){
 const estimate:Estimate|null=contract.intelligence?contract.intelligence.topics?.risk?.estimate??null:contract.estimatedRisk??null
 return estimate?{band:riskBand(estimate),estimate}:null
}

/** Duration without delays. */
export function contractTurns(contract:any){
 return operations.stages.length+extraSecurityTurns(contract.securityCoverage??null)
}
