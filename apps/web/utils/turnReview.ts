import {campaignDuration as turnDuration} from '../../../packages/rules/campaign-time.ts'
export {turnDuration}
export function turnReview(currentTurn:number,turns:number,command:any){
 const orders=command?.pendingOrders??[]
 const throughTurn=currentTurn+turns
 const agenda=command?.agenda??[]
 const startingActivities=agenda.filter((item:any)=>item.firstPeriodPending)
 const milestones=agenda.filter((item:any)=>!item.firstPeriodPending&&item.dueTurn<=throughTurn)
 const forecast=command?.advanceForecasts?.find((f:any)=>f.turns===turns)??null
 const duration=turnDuration(turns)
 return {orders,throughTurn,startingActivities,milestones,forecast,duration}
}
