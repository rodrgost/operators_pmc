import type {CommandOperation} from './commandOperations.ts'

type Country = {id:string;regions?:{id:string}[]}
export type CommandMapContract = {
 id:string;status:string;regionId?:string|null;expiresTurn?:number|null;
 title?:string;type?:string;countryName?:string;regionName?:string;rewardCents?:number
}
type Contract = CommandMapContract
type Cards = {current:CommandOperation[];recent:CommandOperation[]}

function emptyScope<T extends Contract>() {
 return {
  availableContracts:[] as T[], operations:[] as CommandOperation[],
  preparations:[] as CommandOperation[], recent:[] as CommandOperation[],
 }
}

/** The same selected lists supply both counters and the future drawer. */
export function commandMapSummary<T extends Contract>(countries:Country[],contracts:T[],cards:Cards,currentTurn:number) {
 const countryIds=new Set(countries.map(country=>country.id))
 const regionCountries=new Map(countries.flatMap(country=>(country.regions??[]).map(region=>[region.id,country.id] as const)))
 const countryFor=(regionId:string|null|undefined)=>regionId
  ?countryIds.has(regionId)?regionId:regionCountries.get(regionId)
  :undefined
 const byCountry=Object.fromEntries(countries.map(country=>[country.id,emptyScope<T>()]))
 const global=emptyScope<T>(),unmapped=emptyScope<T>()
 function scopes(regionId:string|null|undefined) {
  const countryId=countryFor(regionId)
  return [global,countryId?byCountry[countryId]:unmapped]
 }
 const seenOperations=new Set<string>(),activeContracts=new Set<string>()
 for(const operation of cards.current) {
  if(operation.tone==='preparation'||seenOperations.has(operation.id))continue
  seenOperations.add(operation.id)
  if(operation.contractId)activeContracts.add(operation.contractId)
  for(const scope of scopes(operation.regionId))scope.operations.push(operation)
 }
 const seenPreparations=new Set<string>()
 for(const preparation of cards.current) {
  const contractId=preparation.contractId??preparation.id
  if(preparation.tone!=='preparation'||activeContracts.has(contractId)||seenPreparations.has(contractId))continue
  seenPreparations.add(contractId)
  for(const scope of scopes(preparation.regionId))scope.preparations.push(preparation)
 }
 const seenContracts=new Set<string>()
 for(const contract of contracts) {
  if(contract.status!=='available'||seenContracts.has(contract.id)||activeContracts.has(contract.id)||seenPreparations.has(contract.id))continue
  if(contract.expiresTurn!=null&&contract.expiresTurn<=currentTurn)continue
  seenContracts.add(contract.id)
  for(const scope of scopes(contract.regionId))scope.availableContracts.push(contract)
 }
 const seenRecent=new Set<string>()
 for(const operation of cards.recent) {
  if(seenRecent.has(operation.id))continue
  seenRecent.add(operation.id)
  for(const scope of scopes(operation.regionId))scope.recent.push(operation)
 }
 function withCounts(scope:ReturnType<typeof emptyScope<T>>) {
  return {...scope,counts:{
   available:scope.availableContracts.length,operations:scope.operations.length,
   preparations:scope.preparations.length,recent:scope.recent.length,
   decisions:scope.operations.filter(operation=>operation.decision).length,
   total:scope.availableContracts.length+scope.operations.length+scope.preparations.length,
  }}
 }
 return {global:withCounts(global),unmapped:withCounts(unmapped),
  byCountry:Object.fromEntries(Object.entries(byCountry).map(([id,scope])=>[id,withCounts(scope)]))}
}

export type CommandMapCounts = ReturnType<typeof commandMapSummary>['global']['counts']
export type CommandMapScope = ReturnType<typeof commandMapSummary>['global']
