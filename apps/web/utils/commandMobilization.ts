import personnelRules from '../../../packages/rules/personnel.json' with {type:'json'}

export type MobilizationRow = {
 id:string; title:string; icon:string; tab:string; section:string; total:number;
 clear:number; caution:number; blocked:number; occupied:number; reserved:number;
 reasons:string[]; clearLabel:string
}
const live=new Set(['active','awaiting_decision','returning'])
const available=(op:any)=>op.missionAvailable??op.availability==='available'
const joinCounts=(items:Map<string,number>)=>[...items].map(([label,count])=>`${count} ${label}`)
function add(counts:Map<string,number>,label:string){counts.set(label,(counts.get(label)??0)+1)}

// Eligibility comes from the same server projections used in mission preparation.
export function commandMobilization(people:any,logistics:any,missions:any[]=[],orders:any[]=[]):MobilizationRow[]{
 const starts=orders.filter(o=>o.kind==='start')
 const reservedPeople=new Set(starts.flatMap(o=>[...(o.command?.memberIds??[]),...(o.command?.reinforcementIds??[])]))
 const reservedKits=new Set(starts.flatMap(o=>o.command?.equipmentIds??[]))
 const reservedVehicles=new Set(starts.map(o=>o.command?.vehicleId).filter(Boolean))
 const row=(id:string,title:string,icon:string,tab:string,section:string,clearLabel='sem restrições'):MobilizationRow=>({id,title,icon,tab,section,total:0,clear:0,caution:0,blocked:0,occupied:0,reserved:0,reasons:[],clearLabel})
 const teams=row('squads','Equipes','company','operators','squads')
 const teamReasons=new Map<string,number>()
 for(const squad of people?.squads??[]){
  teams.total++
  const members=(squad.memberIds??[]).map((id:string)=>(people.operators??[]).find((op:any)=>op.id===id))
  if(missions.some(m=>live.has(m.status)&&m.squadId===squad.id)){teams.occupied++;continue}
  if(starts.some(o=>o.command?.squadId===squad.id)||members.some((op:any)=>op&&reservedPeople.has(op.id))){teams.reserved++;continue}
  const reasons=new Set<string>()
  if(!(squad.missionReady??squad.ready)){
   teams.blocked++
   if(members.length<personnelRules.squadMin)reasons.add('formação incompleta')
   if(!squad.missionLeaderId&&!squad.effectiveLeaderId)reasons.add('sem líder apto')
   if(members.some((op:any)=>!op||!available(op)))reasons.add('integrantes impedidos')
   if(!reasons.size)reasons.add('formação impedida')
  }else{
   if(members.some((op:any)=>op?.health<100))reasons.add('com feridos aptos')
   if(members.some((op:any)=>op?.fatigue>0))reasons.add('com cansaço')
   if(members.some((op:any)=>['rest','training','recovery'].includes(op?.reservation?.kind)))reasons.add('com atividade interrompível')
   if(reasons.size)teams.caution++;else teams.clear++
  }
  for(const reason of reasons)add(teamReasons,reason)
 }
 teams.reasons=joinCounts(teamReasons)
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
 return [teams,resources(logistics?.garage?.fleet??[],row('vehicles','Veículos','kit-technical','infrastructure','garage'),reservedVehicles),resources(logistics?.inventory??[],row('kits','Kits','kit-logistics','infrastructure','inventory','completos'),reservedKits,true)]
}
