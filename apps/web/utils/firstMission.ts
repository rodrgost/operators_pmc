export interface PreparationStep {id:string;title:string;done:boolean;tab:string}
export function firstMissionGuide(command:{steps?:PreparationStep[];pendingOrders?:{kind:string}[];agenda?:{tab:string;dueTurn:number;title:string}[];planningError?:string|null;firstMission?:{acceptedContractId?:string|null;queuedContractId?:string|null}}|null,employed=0){
 const steps=command?.steps??[]
 if(!steps.length||steps.some(step=>step.id==='mission'&&step.done))return null
 const next=steps.find(step=>!step.done)
 if(!next)return null
 const content:Record<string,{description:string;action:string;section:string}>={
  recruit:{description:'Escolha pelo menos dois operadores. As contratações ficam agendadas até você avançar o tempo.',action:'Recrutar operadores',section:'recruitment'},
  kits:{description:'Consulte os contratos para saber quais kits serão exigidos. Agende a compra e avance o tempo para receber a entrega.',action:'Escolher kits',section:'catalog'},
  mission:{description:'Escolha um contrato, selecione os operadores e defina o líder para a missão. Aceitar inicia o prazo de mobilização.',action:'Encontrar contrato',section:''}
 }
 const hint=content[next.id]??{description:'Continue a preparação da companhia.',action:'Continuar',section:''}
 const queuedHires=command?.pendingOrders?.filter(order=>order.kind==='hire').length??0
 const waitingForHires=next.id==='recruit'&&employed+queuedHires>=2
 const queuedPurchase=next.id==='kits'&&command?.pendingOrders?.some(order=>order.kind==='purchase')
 const delivery=next.id==='kits'?command?.agenda?.find(item=>item.tab==='infrastructure'&&item.title.includes('entrega')):null
 const launchQueued=command?.firstMission?.queuedContractId
 const missionStep=steps.find(step=>step.id==='mission')
 const accepted=command?.firstMission?.acceptedContractId
 if(command?.planningError)return {steps,completed:steps.filter(step=>step.done).length,total:steps.length,next:{...(launchQueued&&missionStep?missionStep:next),title:'Revise o planejamento',description:'Há ordens incompatíveis. Revise o plano antes de avançar.',action:'Revisar ordens',section:'',review:true}}
 if(launchQueued&&missionStep)return {steps,completed:steps.filter(step=>step.done).length,total:steps.length,next:{...missionStep,title:'Confirme a mobilização',description:'A formação já foi selecionada. Avance 1 dia para confirmar a mobilização.',action:'Revisar contrato',section:'',contractId:launchQueued,review:false}}
 return {steps,completed:steps.filter(step=>step.done).length,total:steps.length,next:{...next,...hint,...(waitingForHires?{title:'Confirme as contratações',description:'Você já agendou os operadores necessários. Avance 1 dia para confirmar as ordens. Confira os custos antes de avançar.',action:'Revisar operadores',section:'roster'}:{}),...(delivery?{title:'Acompanhe a entrega dos kits',description:'Há kits em entrega. Confira os prazos no estoque e avance o tempo até a chegada. Cada contrato pode exigir categorias diferentes.',action:'Ver entregas',section:'inventory'}:queuedPurchase?{title:'Confirme a compra dos kits',description:'A compra já foi agendada. Avance 1 dia para iniciar a entrega.',action:'Revisar estoque',section:'inventory'}:{}),...(next.id==='mission'&&accepted?{title:'Monte a formação',description:'O contrato foi aceito. Selecione os operadores, defina o líder e confirme a mobilização antes do prazo.',action:'Preparar missão',contractId:accepted}:{})}}
}
