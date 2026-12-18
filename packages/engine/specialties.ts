import rules from '../rules/specialties.json' with {type:'json'};

type Specialist={name:string;specialization:string;health:number;fatigue:number;morale:number;eligible:boolean};
export function specialtyEffects(crew:readonly Specialist[],type:string,stage:number){
 let remaining=rules.maximumCapacityBonus;
 const contributions:{specialization:string;label:string;operator:string;impact:number}[]=[];
 for(const rule of rules.rules){
  if(rule.stage!==stage||!rule.types.includes(type))continue;
  const candidates=crew.filter(operator=>operator.eligible&&operator.specialization===rule.specialization)
   .map(operator=>({...operator,condition:Math.max(0,Math.min(1,operator.health/100))*Math.max(0,1-operator.fatigue/180)*(0.8+operator.morale/500)}))
   .sort((a,b)=>b.condition-a.condition||a.name.localeCompare(b.name,'en'));
  if(!candidates.length||remaining<=0)continue;
  const best=candidates[0]!;
  const impact=Math.min(remaining,rule.bonus*Math.min(1,best.condition));
  if(impact<=0)continue;
  remaining-=impact;
  contributions.push({specialization:rule.specialization,label:rule.label,operator:best.name,impact});
 }
 return {capacity:rules.maximumCapacityBonus-remaining,contributions};
}
