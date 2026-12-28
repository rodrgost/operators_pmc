export type RiskBand='low'|'moderate'|'high';

export function riskBand(estimate:{min:number;max:number}):RiskBand {
 const center=(estimate.min+estimate.max)/2;
 return center>=60?'high':center>=35?'moderate':'low';
}
