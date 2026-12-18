import {it,expect} from 'vitest';
import {contractReturnScope,type SurveyObjective} from '../packages/engine/return-transport.ts';
import {surveyRecommendations,evaluateSurveyPreparation} from '../packages/engine/survey-recommendations.ts';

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
