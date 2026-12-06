export interface SecurityCoverage {
 turns:number;
 minimumOperators:number;
}

const securityCoverageOffers=[
 {coverage:{turns:2,minimumOperators:2},premiumCents:0},
 {coverage:{turns:5,minimumOperators:3},premiumCents:400000},
];

export function securityCoverageOffer(type:string,variant:number){
 return type==='security'?securityCoverageOffers[variant%securityCoverageOffers.length]:undefined;
}

export function securityCoverageFromIntel(intelJson?:string):SecurityCoverage|null{
 return intelJson?JSON.parse(intelJson).securityCoverage??null:null;
}

export const extraSecurityTurns=(coverage:SecurityCoverage|null)=>Math.max(0,(coverage?.turns??2)-2);

// The first and last stages are travel and handover. The two middle stages cover the post.
export function coveredSecurityTurns(coverage:SecurityCoverage,completedStages:number){
 return Math.min(coverage.turns,Math.max(0,completedStages-1));
}
