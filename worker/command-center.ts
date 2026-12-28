import {analysisTitle} from '../packages/rules/intelligence-labels.ts';
import {navigationNews} from './navigation-news.ts';
import {readHeadlines} from './headlines.ts';
import {orders,prepareOrders} from './planning.ts';
import {financialForecast} from '../packages/engine/forecast.ts';
import {contractDeadline} from '../packages/engine/operations.ts';
import {missionKitRequirements} from '../packages/engine/mission-kits.ts';
import {type Database,type Campaign,ApiError,snapshot} from './persistence.ts';
import {readPersonnel} from './personnel.ts';
import {readOperations} from './operations.ts';
import {readLogistics} from './logistics.ts';
import {monthlyMaintenance,nextHeadquartersBill,itemType,ready,config as logisticsConfig} from '../packages/engine/logistics.ts';
import {employment,missionEligible,type Digest} from '../packages/engine/personnel.ts';
import {nextRecruitmentTurn} from '../packages/engine/personnel.ts';
const automaticTypes=['salary_payment','mission_completion','advance_refund','headquarters_maintenance','logistics_kit_refund'];
export async function advanceSummary(db:Database,g:Campaign,requestId:string){const {entry}=await snapshot(db,g.id,g.owner,requestId);if(!entry)throw new ApiError(404,'NOT_FOUND','Avanço não encontrado.');const end=entry.result.currentTurn,start=end-entry.processed;
 const rows=await db.batch([db.prepare('SELECT event_type AS type,title,count(*) AS count FROM online_events WHERE game_id=? AND turn>? AND turn<=? AND event_type!=? GROUP BY event_type,title ORDER BY min(turn),min(sequence)').bind(g.id,start,end,'turn_completed'),db.prepare(`SELECT entry_type AS type,sum(amount_cents) AS amountCents,count(*) AS count FROM online_ledger WHERE game_id=? AND turn>? AND turn<=? AND (entry_type IN ('salary_payment','mission_completion','advance_refund','headquarters_maintenance','logistics_kit_refund') OR source_id LIKE 'auto-kit:%' OR source_id LIKE 'auto-vehicle:%' OR EXISTS(SELECT 1 FROM online_pending_orders p WHERE p.game_id=online_ledger.game_id AND p.status='committed' AND p.committed_turn=online_ledger.turn AND (source_id='logistics:'||p.id OR source_id='hire:'||p.id OR source_id='facility:'||p.id OR source_id='analysis-'||p.id OR substr(source_id,1,length('mission:mission-'||p.id||':'))='mission:mission-'||p.id||':'))) GROUP BY entry_type ORDER BY entry_type`).bind(g.id,start,end)]);
 const financial=rows[1].results,receipts=financial.reduce((n,r)=>n+Math.max(0,r.amountCents),0),expenses=financial.reduce((n,r)=>n+Math.max(0,-r.amountCents),0);return {...entry.result,command:entry.command,startTurn:start,endTurn:end,receiptsCents:receipts,expensesCents:expenses,cashMovementCents:receipts-expenses,financial,headlines:await readHeadlines(db,g.id,start,end),events:rows[0].results,eventCount:rows[0].results.reduce((n,r)=>n+r.count,0)};
}
export async function commandCenter(db:Database,g:Campaign,digest:Digest){const pending=await orders(db,g.id);const p=g.personnelInitialized?(await readPersonnel(db,g.id,g.owner)).p:null,o=g.operationsInitialized?await readOperations(db,g.id):null,l=g.logisticsInitialized?await readLogistics(db,g.id):null;
 let planned:any=null,planningError:string|null=null;
 if(pending.length){try{planned=(await prepareOrders(db,g,digest,pending)).context;}catch(e){if(!(e instanceof ApiError))throw e;planningError=e.message;}}
 const advanceForecasts=planningError?[]:financialForecast(g.state.turn,planned?.g.state.cashCents??g.state.cashCents,planned?.p??p,planned?.l??l,planned?.o??o,g.startDate,g.dailyFromTurn);
 const monthTurns=nextRecruitmentTurn(g.startDate,g.state.turn,g.dailyFromTurn)-g.state.turn-1;
 const monthForecast=planningError?[]:financialForecast(g.state.turn,planned?.g.state.cashCents??g.state.cashCents,planned?.p??p,planned?.l??l,planned?.o??o,g.startDate,g.dailyFromTurn,monthTurns);
 const rows=await db.batch([db.prepare('SELECT request_id FROM online_commands WHERE game_id=? ORDER BY last_turn DESC,rowid DESC LIMIT 1').bind(g.id),db.prepare("SELECT a.id,a.topic,a.target_type,a.target_id,a.due_turn,c.title AS contract_title,c.type AS contract_type FROM online_intel_analyses a LEFT JOIN online_contracts c ON c.game_id=a.game_id AND a.target_type='contract' AND c.id=a.target_id WHERE a.game_id=? AND a.status='pending' ORDER BY a.due_turn,a.id").bind(g.id),db.prepare('SELECT count(*) n FROM online_missions WHERE game_id=?').bind(g.id)]);
 const active=p?.contracts.filter(c=>c.status==='active'&&c.start_turn<=g.state.turn)??[],salary=active.reduce((n,c)=>n+c.salary_cents,0),salaryDebt=p?.contracts.reduce((n,c)=>n+c.arrears_cents,0)??0,hqDebt=l?.headquarters.arrears_cents??0,infrastructure=l?monthlyMaintenance(l):0,total=salary+infrastructure,debt=salaryDebt+hqDebt;
 const pendingStarts=new Map(pending.filter(order=>order.kind==='start').map(order=>[order.target,order]));
 const pendingDecisions=new Set(pending.filter(order=>order.kind==='decision').map(order=>order.target));
 const pendingCancellations=new Set(pending.filter(order=>order.kind==='cancel').map(order=>order.target));
 const committedPeople=new Set(pending.filter(order=>order.kind==='start').flatMap(order=>order.command.memberIds??[]));
 const alerts:any[]=[],agenda:any[]=[];const alert=(id:string,title:string,description:string,tab:string,severity='warning')=>alerts.push({id,title,description,tab,severity});
 if(planningError)alert('planning','Revise o planejamento',planningError,'overview','critical');
 const unanswered=o?.decisions.filter(d=>d.status==='pending'&&(planningError||!pendingDecisions.has(d.id)))??[];
 if(unanswered.length)alert('decisions','Decisões do comandante',unanswered.length+' decisão(ões) com prazo. Sem resposta será aplicada a política automática.','operations','critical');
 if(salaryDebt)alert('salary-debt','Salários em atraso','Dívida salarial pendente; a quitação exige caixa e ocorre ao avançar.','finance','critical');if(hqDebt)alert('hq-debt','Manutenção da sede em atraso','Novos investimentos, missões suspensas até a quitação.','infrastructure','critical');
 const unfit=p?.operators.filter(op=>employment(p,op.id,g.state.turn)&&!committedPeople.has(op.id)&&!p.reservations.some(r=>r.operator_id===op.id&&r.kind==='mission')&&!missionEligible(p,op,g.state.turn,l?.activities)).length??0;if(unfit)alert('unfit','Operadores precisam de recuperação',unfit+' operador(es) sem condições para novo envio. Consulte saúde, fadiga e atividades.','operators');
 const readyKits=l?.equipment.filter(k=>ready(k))??[];const unprepared=l?o?.contracts.filter(c=>c.status==='accepted'&&(!pendingCancellations.has(c.id)||planningError)&&(!pendingStarts.has(c.id)||planningError)&&!missionKitRequirements(c.type,JSON.parse(c.intel_json).returnObjective).required.every(category=>readyKits.some(k=>itemType(k).category===category)))??[]:[];if(unprepared.length)alert('equipment','Prepare equipamento para os contratos',unprepared.length+' contrato(s) aceito(s) sem todas as categorias obrigatórias aptas. Confira entrega, reparo e suprimentos.','infrastructure');
 if(total>0&&g.state.cashCents-debt<total)alert('runway','Caixa abaixo de um mês de despesas','A estimativa considera salários, infraestrutura e dívida, sem receitas futuras ou despesas pontuais.','finance','critical');
 if(p)for(const r of p.reservations.filter(r=>r.kind!=='mission'))agenda.push({id:'activity-'+r.operator_id,title:JSON.parse(p.operators.find(op=>op.id===r.operator_id)!.profile_json).name+' · '+({rest:'descanso',training:'treino',recovery:'tratamento'} as any)[r.kind],dueTurn:r.end_turn,firstPeriodPending:r.start_turn===g.state.turn,tab:'operators',targetId:r.operator_id});
 for(const c of active){const name=JSON.parse(p!.operators.find(op=>op.id===c.operator_id)!.profile_json).name;agenda.push({id:'salary-'+c.id,title:'Salário · '+name,dueTurn:c.next_pay_turn,tab:'finance'});}
 if(l){for(const k of l.equipment.filter(k=>k.due_turn!==null&&k.task==='delivery'&&itemType(k).category!=='logistics')){
  const kit=itemType(k);
  agenda.push({id:k.id,title:'Kit '+kit.name+' · entrega',dueTurn:k.due_turn,tab:'infrastructure',targetId:k.id,labelIcon:{kind:'kit',code:kit.category}});
 }for(const m of l.modules.filter(m=>m.due_turn!==null))agenda.push({id:'module-'+m.type,title:'Melhoria · '+logisticsConfig.modules.find(rule=>rule.id===m.type)!.name,dueTurn:m.due_turn,tab:'infrastructure',targetId:m.type});agenda.push({id:'hq-maintenance',title:'Pagamento mensal da infraestrutura',dueTurn:nextHeadquartersBill(l.headquarters,g.state.turn,g),tab:'finance'});}
 if(o)for(const m of o.missions.filter(m=>['active','returning'].includes(m.status))){
  const contract=o.contracts.find(c=>c.id===m.contract_id);
  agenda.push({id:'mission-'+m.id,title:(m.status==='returning'?'Retorno · ':'Próxima etapa · ')+(contract?.title??'Missão'),dueTurn:m.stage_due_turn,tab:'operations',targetId:m.id,labelIcon:{kind:'mission',code:contract?.type}});
 }
 if(o)for(const d of o.decisions.filter(d=>d.status==='pending')){
  const mission=o.missions.find(m=>m.id===d.mission_id),contract=o.contracts.find(c=>c.id===mission?.contract_id);
  agenda.push({id:d.id,title:contract?(pendingDecisions.has(d.id)&&!planningError?'Decisão registrada · ':'Decidir · ')+contract.title:'Prazo de decisão da missão',dueTurn:d.expires_turn,tab:'operations',targetId:d.id,labelIcon:{kind:'mission',code:contract?.type},requiresAction:!pendingDecisions.has(d.id)||!!planningError});
 }
 if(o)for(const c of o.contracts.filter(c=>c.status==='accepted'&&(!pendingCancellations.has(c.id)||planningError))){
  const queued=pendingStarts.has(c.id);
  agenda.push({id:'mobilization-'+c.id,title:(queued&&!planningError?'Mobilização agendada · ':'Mobilizar · ')+c.title,dueTurn:contractDeadline(c),tab:'contracts',targetId:c.id,labelIcon:{kind:'mission',code:c.type},requiresAction:!queued||!!planningError});
 }
 for(const j of rows[1].results)agenda.push({id:j.id,title:analysisTitle(j.topic,j.target_type,j.target_id,j.contract_title),dueTurn:j.due_turn,tab:j.target_type==='contract'?'contracts':'world',targetId:j.target_id,...(j.contract_type?{labelIcon:{kind:'mission',code:j.contract_type}}:{})});
 const firstAccepted=o?.contracts.filter(c=>c.status==='accepted'&&!pendingCancellations.has(c.id)).sort((a,b)=>contractDeadline(a)-contractDeadline(b)||a.id.localeCompare(b.id))[0];
 const firstMission={acceptedContractId:firstAccepted?.id??null,queuedContractId:pending.find(order=>order.kind==='start')?.target??null};
 const firstKitsReady=firstAccepted?missionKitRequirements(firstAccepted.type,JSON.parse(firstAccepted.intel_json).returnObjective).required.every(category=>readyKits.some(k=>itemType(k).category===category)):readyKits.length>0;
 const steps=[{id:'recruit',title:'Contratar pelo menos dois operadores',done:active.length>=2,tab:'operators'},{id:'kits',title:'Receber e preparar kits para a missão',done:firstKitsReady,tab:'infrastructure'},{id:'mission',title:'Escolher contrato, montar formação e mobilizar',done:rows[2].results[0].n>0,tab:'contracts'}];
 return {advanceForecasts,monthForecast,planningError,firstMission,navigationNews:await navigationNews(db,g.id),currentTurn:g.state.turn,stateVersion:g.stateVersion,pendingOrders:pending,plannedExpensesCents:pending.reduce((n,o)=>n+Math.max(0,o.costCents),0),plannedIncomeCents:pending.reduce((n,o)=>n+Math.max(0,-o.costCents),0),projectedCashCents:g.state.cashCents-pending.reduce((n,o)=>n+o.costCents,0),alerts,agenda:agenda.sort((a,b)=>a.dueTurn-b.dueTurn||a.id.localeCompare(b.id)).map(a=>({...a,remainingTurns:Math.max(0,a.dueTurn-g.state.turn),requiresAction:a.requiresAction??false})),steps,finance:{monthlySalariesCents:salary,monthlyInfrastructureCents:infrastructure,monthlyTotalCents:total,salaryArrearsCents:salaryDebt,infrastructureArrearsCents:hqDebt,totalArrearsCents:debt,runwayMonths:total?Math.floor(Math.max(0,g.state.cashCents-debt)/total):null},latestAdvance:rows[0].results[0]?await advanceSummary(db,g,rows[0].results[0].request_id):null};
}
