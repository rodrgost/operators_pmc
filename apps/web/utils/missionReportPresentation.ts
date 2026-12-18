export function missionReportTitle(title:string){
 return title.replace(/ · (sucesso|resultado parcial|atraso|falha|complicação)$/i,'')
}

export function missionReportOutcome(outcome:string){
 switch(outcome){
  case 'success': return {label:'Sucesso',status:'ready'}
  case 'partial': return {label:'Parcial',status:'planned'}
  case 'delay': return {label:'Atraso',status:'planned'}
  case 'failure': return {label:'Falha',status:'failed'}
  case 'complication': return {label:'Complicação',status:'planned'}
  case 'decision': return {label:'Decisão solicitada',status:'awaiting_decision'}
  default: return null
 }
}

export function missionCrewMetrics(operator?:{health?:number;fatigue?:number;morale?:number}){
 return [
  {label:'Saúde',value:operator?.health},
  {label:'Fadiga',value:operator?.fatigue},
  {label:'Moral',value:operator?.morale},
 ]
}

export function missionKitMetrics(kit:{condition:number;supplies:number}){
 return [{label:'Condição',value:kit.condition},{label:'Suprimentos',value:kit.supplies}]
}

export function missionKitContribution(kit:{effect?:{points:number;injuryReduction:number;fatigueReduction:number}}){
 if(!kit.effect)return undefined
 const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2})
 const percent=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1})
 const details=[]
 if(kit.effect.points>0)details.push('+'+number.format(kit.effect.points)+' de capacidade')
 if(kit.effect.injuryReduction>0)details.push('−'+percent.format(kit.effect.injuryReduction)+' de dano em complicações')
 if(kit.effect.fatigueReduction>0)details.push('−'+number.format(kit.effect.fatigueReduction)+' de fadiga')
 return details.length?details.join(' · '):'Sem efeito nesta etapa'
}

export function missionCashImpact(missionId:string,ledger:{sourceId:string;entryType:string;amountCents:number}[]){
 const prefix='mission:'+missionId+':'
 const entries=ledger.filter(entry=>entry.sourceId.startsWith(prefix))
 const mobilization=entries.find(entry=>entry.entryType==='mission_mobilization')
 if(!mobilization)return null
 return {netCents:entries.reduce((sum,entry)=>sum+entry.amountCents,0),mobilizationCents:-mobilization.amountCents}
}

// Goals describe only the current stage, never the outcome of the whole contract.
const stageGoals: Record<string,string> = {
 'Assumir o posto':'assumir a cobertura da instalação',
 'Conferir a instalação':'conferir as áreas e os horários da instalação',
 'Manter a cobertura':'cumprir a cobertura prevista para este período',
 'Entregar o posto':'registrar as ocorrências e entregar o posto',
 'Encontrar o grupo':'estabelecer contato com o grupo no ponto de partida',
 'Conferir o grupo':'conferir o grupo e o prazo do deslocamento',
 'Acompanhar o deslocamento':'acompanhar o deslocamento do grupo',
 'Confirmar a chegada':'confirmar a chegada do grupo ao destino',
 'Chegar à região':'se posicionar na região do levantamento',
 'Verificar os dados iniciais':'verificar os dados iniciais do levantamento',
 'Coletar informações':'reunir as informações solicitadas',
 'Entregar o relatório':'consolidar e apresentar o relatório ao cliente',
 'Reunir a equipe':'reunir a equipe e conferir o transporte',
 'Confirmar o encontro':'confirmar o encontro com o pessoal previsto',
 'Concluir a evacuação':'concluir a saída do pessoal previsto nesta etapa',
 'Conferir os evacuados':'concluir a conferência dos evacuados',
 'Chegar à área':'se apresentar na área indicada pelo cliente',
 'Localizar o item':'localizar e identificar o item solicitado',
 'Recuperar o item':'recolher o item e registrar sua condição',
 'Entregar ao cliente':'confirmar a entrega do item ao cliente',
 'Mobilizar para a busca':'se preparar e partir para a busca',
 'Localizar a pessoa':'localizar e identificar a pessoa procurada',
 'Retirar a pessoa':'acompanhar a pessoa até o ponto de entrega',
 'Confirmar o atendimento':'confirmar o recebimento da pessoa pelo responsável',
 'Mobilização':'concluir os preparativos da operação',
 'Reconhecimento':'concluir o reconhecimento da área',
 'Execução':'cumprir o objetivo desta etapa',
 'Retorno':'concluir os procedimentos de retorno',
}

type StageAssessment = {
 baseOutcome:string; rolledOutcome:string
 conditionImpact?:number; leadershipImpact?:number; familiarityImpact?:number
 approachImpact?:number; kitImpact?:number; specialtyImpact?:number; leaderName?:string; approach?:string
 complication?:boolean
}

type StageReport = {
 id?:string; title?:string; turn?:number; outcome?:string; description?:string
 assessment?:StageAssessment; decisiveFactor?:string; injury?:unknown
}

export function missionStageReason(report:StageReport) {
 const assessment=report.assessment
 if(!assessment)return ''
 const outcome=assessment.rolledOutcome
 const heading=missionReportTitle(report.title??'')
 const goal=stageGoals[heading]??(heading.startsWith('Cobertura do posto')
  ?'cumprir a cobertura prevista para este período':'cumprir o objetivo desta etapa')
 // Stable phrasing: reopening a saved report never rolls or changes its account.
 const seed=[report.id,report.turn,heading,outcome].join(':')
 const variation=Array.from(seed).reduce((hash,char)=>(hash*31+char.charCodeAt(0))>>>0,0)%2
 const endings:Record<string,string[]>={
  success:[`A equipe conseguiu ${goal}.`,`O trabalho em campo permitiu ${goal}.`],
  partial:[`A equipe avançou, mas não conseguiu ${goal} por completo.`,`Parte do trabalho foi realizada, mas faltou ${goal} por completo.`],
  delay:[`A equipe precisou de mais tempo para ${goal}. A etapa será retomada no próximo dia.`,`O trabalho levou mais tempo que o previsto. A equipe tentará ${goal} no próximo dia.`],
  failure:[`A equipe encerrou a tentativa sem conseguir ${goal}.`,`Mesmo após os esforços em campo, não foi possível ${goal}.`],
 }
 if(!endings[outcome])return ''
 const sentences=[endings[outcome][variation]]
 const factors=[
  {id:'condition',impact:assessment.conditionImpact,negative:'A condição da equipe limitou o desempenho em campo.',positive:'A boa condição da equipe ajudou a sustentar o trabalho.'},
  {id:'leadership',impact:assessment.leadershipImpact,negative:'A liderança teve dificuldades para coordenar a equipe.',positive:assessment.leaderName?`A liderança de ${assessment.leaderName} ajudou a coordenar os esforços.`:'A liderança ajudou a coordenar os esforços.'},
  {id:'familiarity',impact:assessment.familiarityImpact,negative:'A falta de entrosamento dificultou a atuação conjunta.',positive:'O entrosamento ajudou a equipe a trabalhar em conjunto.'},
  {id:'approach',impact:assessment.approachImpact,negative:assessment.approach==='Abordagem cautelosa'?'A postura cautelosa reduziu o ritmo de execução.':'A abordagem adotada limitou a execução desta etapa.',positive:'A abordagem adotada favoreceu a execução desta etapa.'},
  {id:'equipment',impact:assessment.kitImpact,negative:'As condições dos kits limitaram o apoio à equipe.',positive:'Os kits deram apoio à execução do trabalho.'},
  {id:'specialty',impact:assessment.specialtyImpact,negative:'As especialidades tiveram pouco impacto nesta etapa.',positive:'As especialidades contribuíram para esta etapa.'},
 ].filter((factor):factor is typeof factor & {impact:number}=>typeof factor.impact==='number'&&Number.isFinite(factor.impact)&&factor.impact!==0)
 // One obstacle and one support, at most. Impact describes contribution, not an
 // invented event or a claim that this factor alone caused the final outcome.
 const strongest=(positive:boolean)=>factors.filter(f=>positive?f.impact>0:f.impact<0)
  .sort((a,b)=>Math.abs(b.impact)-Math.abs(a.impact))[0]
 const selected=outcome==='success'?[strongest(true),strongest(false)]:[strongest(false),strongest(true)]
 for(const factor of selected)if(factor)sentences.push(factor.impact>0?factor.positive:factor.negative)
 const outcomeRank:Record<string,number>={failure:0,delay:1,partial:2,success:3}
 if(assessment.baseOutcome!==outcome&&assessment.baseOutcome in outcomeRank)
  sentences.push(outcomeRank[outcome]>outcomeRank[assessment.baseOutcome]?'A execução em campo terminou melhor do que a avaliação inicial indicava.':'A execução encontrou dificuldades além do previsto na avaliação inicial.')
 if(assessment.complication&&!report.injury)sentences.push('A equipe atravessou a complicação sem novos ferimentos.')
 if(report.description?.includes('A equipe continuou com cautela após o abalo.'))sentences.push('A equipe continuou com cautela após o abalo.')
 return sentences.join(' ')
}

export function missionClosingReason(
 closing: {outcome:string;description:string;earlyPartial?:boolean;successPoints?:number;requiredSuccessPoints?:number;maximumSuccessPoints?:number;evacuationChoice?:{automatic?:boolean}},
 execution?: {outcome:string},
 withdrawal?: {description:string},
) {
 if(closing.outcome==='withdrawn')return withdrawal?.description??'A equipe retornou antes de concluir a operação.'
 if(closing.earlyPartial||closing.description==='A equipe encerrou a evacuação com parte do objetivo cumprida.')
  return closing.description+' '+(closing.evacuationChoice?.automatic?'O prazo da decisão venceu e o encerramento parcial foi aplicado automaticamente.':'O comandante escolheu encerrar após o atraso no transporte.')
 if(closing.successPoints===undefined||closing.requiredSuccessPoints===undefined||closing.maximumSuccessPoints===undefined)
  return closing.description
 const score=closing.successPoints+' de '+closing.maximumSuccessPoints+' pontos (mínimo de '+closing.requiredSuccessPoints+').'
 if(closing.outcome==='failed')return 'A operação fracassou porque a pontuação ficou abaixo do mínimo. A equipe somou '+score
 if(execution?.outcome==='failure')return 'A Execução falhou. A pontuação das demais etapas permitiu concluir o contrato com '+score
 if(execution?.outcome==='partial')return 'A Execução foi parcial. A pontuação prevista no contrato permitiu concluir a operação com '+score
 return 'A equipe atingiu a pontuação de conclusão da operação com '+score
}
