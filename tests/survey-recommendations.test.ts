import {it,expect} from 'vitest';
import {contractReturnScope,type SurveyObjective} from '../packages/engine/return-transport.ts';
import {surveyRecommendations,evaluateSurveyPreparation} from '../packages/engine/survey-recommendations.ts';
import {emptyPersonnel} from '../packages/engine/personnel.ts';
import {emptyOperations,operationsTurn} from '../packages/engine/operations.ts';

it('define recomendações de preparo para cada grau de levantamento',()=>{
 const expected=[
  {detail:'básico',recommendedPerception:null,recommendedKitQuality:1},
  {detail:'detalhado',recommendedPerception:55,recommendedKitQuality:2},
  {detail:'especializado',recommendedPerception:65,recommendedKitQuality:3},
 ];
 for(const [index,values] of expected.entries()){
  const objective=contractReturnScope('reconnaissance',index)!.objective as SurveyObjective;
  expect(surveyRecommendations(objective)).toEqual({...values,recommendedAttributes:['perception','stealth'],recommendedKitCategories:['drone','sniper']});
 }
});

it('maior percepção aumenta capacidade real no reconhecimento sem introduzir penalidade por referência',async()=>{
 const simulate=async(perception:number)=>{
  const p=emptyPersonnel(),o=emptyOperations();
  const profile={name:'Operador',level:1,xp:0,specialization:'medic',attributes:{combat:50,stealth:50,technical:50,perception, endurance:50,leadership:50},traits:[]};
  p.operators.push({id:'a',profile_json:JSON.stringify(profile),health:100,fatigue:0,morale:100});
  p.contracts.push({operator_id:'a',status:'active',start_turn:0,end_turn:100});
  o.assignments.push({mission_id:'m',operator_id:'a',snapshot_json:JSON.stringify(profile)});
  o.contracts.push({id:'c',type:'reconnaissance',title:'Levantamento',difficulty:40,risk:1,status:'active'});
  o.missions.push({id:'m',contract_id:'c',leader_id:'a',status:'active',stage_due_turn:1,stage_index:1,delays:0,success_points:0,completed_stages:1,directives_json:JSON.stringify({posture:'balanced',priority:'team_safety',riskTolerance:'high',withdrawalPolicy:'normal'})});
  const result=await operationsTurn(o,p,1,100000,10,'seed',async()=>('80000000'.repeat(8)));
  return JSON.parse(result.reports[0].audit_json).capacity;
 };
 expect((await simulate(60))-(await simulate(50))).toBeCloseTo(3.5);
 expect((await simulate(66))-(await simulate(64))).toBeCloseTo(0.7);
});

it('avalia melhor percepção e kit selecionado sem exigir especialidade específica',()=>{
 const objective=contractReturnScope('reconnaissance',2)!.objective as SurveyObjective;
 const crew=[{id:'a',name:'Ana',attributes:{perception:64}},{id:'b',name:'Bia',attributes:{perception:65}}];
 expect(evaluateSurveyPreparation(objective,crew,[{id:'k',category:'sniper',quality:3}])).toMatchObject({
  perception:{recommended:65,best:{id:'b',value:65},met:true},kit:{recommendedQuality:3,best:{id:'k'},met:true},
 });
 expect(evaluateSurveyPreparation(objective,crew.slice(0,1),[{id:'k',category:'drone',quality:2}])).toMatchObject({perception:{met:false},kit:{met:false}});
 expect(evaluateSurveyPreparation(objective,[],[{id:'k',category:'medical',quality:3}])).toMatchObject({perception:{best:null,met:false},kit:{best:null,met:false}});
 const basic=contractReturnScope('reconnaissance',0)!.objective as SurveyObjective;
 expect(evaluateSurveyPreparation(basic,[],[]).perception).toMatchObject({recommended:null,met:null});
});
