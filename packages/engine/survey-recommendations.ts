import type {SurveyObjective} from './return-transport.ts';

export type SurveyRecommendation = {
 detail:SurveyObjective['detail'];
 recommendedAttributes:readonly ['perception','stealth'];
 recommendedPerception:number|null;
 recommendedKitQuality:SurveyObjective['minimumKitQuality'];
 recommendedKitCategories:readonly ['drone','sniper'];
};

// Advice only: the contract's transport and equipment requirements are validated elsewhere.
export function surveyRecommendations(objective:SurveyObjective):SurveyRecommendation {
 return {
  detail:objective.detail,
  recommendedAttributes:['perception','stealth'],
  recommendedPerception:objective.minimumPerception||null,
  recommendedKitQuality:objective.minimumKitQuality,
  recommendedKitCategories:['drone','sniper'],
 };
}

type SurveyOperator={id:string;name:string;attributes?:{perception?:number}};
type SurveyKit={id:string;category:string;quality:number};

// Evaluates only the selected formation and equipment; it does not validate or block a mission.
export function evaluateSurveyPreparation(objective:SurveyObjective,crew:readonly SurveyOperator[],kits:readonly SurveyKit[]){
 const recommendation=surveyRecommendations(objective);
 const ranked=crew.filter(operator=>Number.isFinite(operator.attributes?.perception))
  .map(operator=>({id:operator.id,name:operator.name,value:operator.attributes!.perception!}))
  .sort((a,b)=>b.value-a.value||a.id.localeCompare(b.id,'en'));
 const best=ranked[0]??null;
 const compatible=kits.filter(kit=>recommendation.recommendedKitCategories.some(category=>category===kit.category))
  .sort((a,b)=>b.quality-a.quality||a.id.localeCompare(b.id,'en'));
 const bestKit=compatible[0]??null;
 return {
  recommendation,
  perception:{recommended:recommendation.recommendedPerception,best,met:recommendation.recommendedPerception===null?null:!!best&&best.value>=recommendation.recommendedPerception},
  kit:{recommendedQuality:recommendation.recommendedKitQuality,best:bestKit,met:!!bestKit&&bestKit.quality>=recommendation.recommendedKitQuality},
 };
}
