export type MobilizationRow = {
 id:string; title:string; icon:string; tab:string; section:string; total:number;
 clear:number; caution:number; blocked:number; occupied:number; reserved:number;
 reasons:string[]; clearLabel:string; pendingHires?:number; pendingHiresReserved?:number
}
const live=new Set(['active','awaiting_decision','returning'])
const available=(op:any)=>op.missionAvailable??op.availability==='available'
const joinCounts=(items:Map<string,number>)=>[...items].map(([label,count])=>`${count} ${label}`)
function add(counts:Map<string,number>,label:string){counts.set(label,(counts.get(label)??0)+1)}

// Eligibility comes from the same server projections used in mission preparation.
export function commandMobilization(people:any,logistics:any,missions:any[]=[],orders:any[]=[]):MobilizationRow[]{
 const starts=orders.filter(o=>o.kind==='start')
 const reservedPeople=new Set(starts.flatMap(o=>[...(o.command?.memberIds??[])]))
 const reservedKits=new Set(starts.flatMap(o=>o.command?.equipmentIds??[]))
 const reservedVehicles=new Set(starts.map(o=>o.command?.vehicleId).filter(Boolean))
 const row=(id:string,title:string,icon:string,tab:string,section:string,clearLabel='sem restrições'):MobilizationRow=>({id,title,icon,tab,section,total:0,clear:0,caution:0,blocked:0,occupied:0,reserved:0,reasons:[],clearLabel})
 const operators=row('operators','Operadores','company','operators','roster')
 const operatorReasons=new Map<string,number>()
 const existingPeople=new Set((people?.operators??[]).filter((op:any)=>op.employment).map((op:any)=>op.id))
 const futureHires=new Set(orders.filter(o=>o.kind==='hire'&&o.command?.candidateId).map(o=>'operator-'+o.command.candidateId).filter(id=>!existingPeople.has(id)))
 operators.pendingHires=futureHires.size
 operators.pendingHiresReserved=[...futureHires].filter(id=>reservedPeople.has(id)).length
 const occupiedPeople=new Set(missions.filter(m=>live.has(m.status)).flatMap(m=>(m.crew??[]).map((member:any)=>member.operatorId)))
 const blockedLabels:Record<string,string>={exhausted:'exaustos',recovery_needed:'precisam de recuperação',recovery:'em recuperação',contract_pending:'com vínculo pendente',training:'em treinamento',rest:'em descanso'}
 for(const op of people?.operators??[]){
  if(!op.employment)continue
  operators.total++
  if(occupiedPeople.has(op.id)||op.reservation?.kind==='mission'||op.availability==='mission'){operators.occupied++;continue}
  if(reservedPeople.has(op.id)){operators.reserved++;continue}
  if(!available(op)){
   operators.blocked++
   add(operatorReasons,blockedLabels[op.availability]??'indisponíveis')
   continue
  }
  const reasons=[]
  if(op.health<100)reasons.push('com ferimentos')
  if(op.fatigue>0)reasons.push('com cansaço')
  if(['rest','training','recovery'].includes(op.reservation?.kind))reasons.push('com atividade interrompível')
  if(reasons.length)operators.caution++;else operators.clear++
  for(const reason of reasons)add(operatorReasons,reason)
 }
 operators.reasons=joinCounts(operatorReasons)
 function resources(items:any[],target:MobilizationRow,reserved:Set<any>,kit=false){
  const reasons=new Map<string,number>()
  for(const item of items){
   target.total++
   if(item.missionId||['in_mission','in_use'].includes(item.status)){target.occupied++;continue}
   if(reserved.has(item.id)||item.status==='reserved'){target.reserved++;continue}
   if(item.status==='in_delivery'){target.blocked++;add(reasons,'em entrega');continue}
   if(item.status==='destroyed'){target.blocked++;add(reasons,'destruídos');continue}
   if(!item.ready){
    target.blocked++
    if(item.condition<(kit?logistics.minimumCondition:logistics.garage.minimumCondition))add(reasons,'abaixo da condição mínima')
    if(kit&&item.supplies<logistics.minimumSupplies)add(reasons,'abaixo do suprimento mínimo')
    continue
   }
   const service=item.status==='maintenance'
   const worn=item.condition<100
   const low=kit&&item.supplies<100
   if(service||worn||low){
    target.caution++
    if(service)add(reasons,'com serviço interrompível')
    if(worn)add(reasons,'com desgaste')
    if(low)add(reasons,'com suprimentos reduzidos')
   }else target.clear++
  }
  target.reasons=joinCounts(reasons)
  return target
 }
 return [operators,resources(logistics?.garage?.fleet??[],row('vehicles','Veículos','kit-technical','infrastructure','garage'),reservedVehicles),resources(logistics?.inventory??[],row('kits','Kits','kit-logistics','infrastructure','inventory','completos'),reservedKits,true)]
}
