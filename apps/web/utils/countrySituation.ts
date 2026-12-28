export type CountrySituation = 'conflict'|'tension'
/** The same public estimate that the country dossier uses to warn about high tension. */
export const highTensionMinimum = 60
type Country = {regions?:{activeConflicts?:number;publicIndicators?:{indicators?:Record<string,{min:number;max:number}>}}[]}

export function countrySituation(country:Country):CountrySituation|undefined {
 const regions=country.regions??[]
 if(regions.some(region=>(region.activeConflicts??0)>0))return 'conflict'
 if(regions.some(region=>(region.publicIndicators?.indicators?.tension?.min??0)>=highTensionMinimum))return 'tension'
}
export const situationLabel:Record<CountrySituation,string>={conflict:'Conflito',tension:'Tensão alta'}
export const situationAdvice:Record<CountrySituation,string>={
 conflict:'Conflito em andamento. Confira o risco antes de aceitar um contrato.',
 tension:'O boletim indica tensão alta. Novos contratos podem ter risco maior.',
}
