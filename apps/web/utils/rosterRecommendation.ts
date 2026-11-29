export type RosterAction='recovery'|'rest'

type RosterCondition={
 employment?:object|null
 reservation?:unknown
 availability?:string
 health:number
 fatigue:number
}

export function rosterRecommendation(operator:RosterCondition,hasOrders:boolean):RosterAction|null{
 if(hasOrders||!operator.employment||operator.reservation)return null

 const recoveryFirst=operator.availability==='recovery_needed'||(operator.health<100&&operator.availability!=='exhausted')
 const activity=recoveryFirst?'recovery':operator.fatigue>0?'rest':null
 return activity
}
