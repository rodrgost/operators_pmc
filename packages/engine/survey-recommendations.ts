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
