import {it,expect} from 'vitest';
import {contractReturnScope,type SurveyObjective} from '../packages/engine/return-transport.ts';
import {surveyRecommendations} from '../packages/engine/survey-recommendations.ts';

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
