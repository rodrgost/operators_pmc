import type {ReturnObjective} from './return-transport.ts';

const recommended:Record<string,string[]>={
 security:['combat','sniper','communication'],escort:['combat','communication'],
 reconnaissance:['sniper','drone','communication'],extraction:['combat','sniper','drone','communication'],
 recovery:['explosives','communication'],rescue:['combat','medical','communication'],
};
export function missionKitRequirements(type:string,objective?:ReturnObjective|null){
 const required=type==='recovery'&&objective?.kind==='cargo'&&objective.explosiveHazard?['explosives']:[];
 return {required,recommended:(recommended[type]??[]).filter(category=>!required.includes(category))};
}
