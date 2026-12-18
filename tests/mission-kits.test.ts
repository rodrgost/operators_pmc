import {it,expect} from 'vitest';
import {missionKitRequirements} from '../packages/engine/mission-kits.ts';
import {contractReturnScope,returnObjectiveText} from '../packages/engine/return-transport.ts';
import {seedLogistics} from '../packages/engine/logistics.ts';
import {equipmentPlan} from '../worker/logistics.ts';
import {market} from '../packages/engine/personnel.ts';
import {offers} from '../packages/engine/operations.ts';
import {rules} from '../packages/rules/index.ts';
import {createHash} from 'node:crypto';

it('missões comuns não exigem kits, mas apresentam recomendações',()=>{
 for(const type of ['security','escort','reconnaissance','extraction','recovery','rescue']){
  expect(missionKitRequirements(type).required).toEqual([]);
  expect(missionKitRequirements(type).recommended.length).toBeGreaterThan(0);
 }
 expect(missionKitRequirements('reconnaissance').recommended).toEqual(expect.arrayContaining(['drone','sniper']));
});

it('início de campanha oferece composição acessível em dez sementes',async()=>{
 const digest=async(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
 for(let n=0;n<10;n++){
  const seed='initial-balance-'+n;
  const candidates=await market(seed,0,rules.initialReputation,digest);
  expect(new Set(candidates.map(c=>JSON.parse(c.profile_json).specialization)).size).toBe(5);
  const cheapest=candidates.map(c=>c.salary_cents).sort((a,b)=>a-b).slice(0,2);
  const hiresAndMobilization=cheapest.reduce((a,b)=>a+b,0)+2*20000;
  expect(hiresAndMobilization).toBeLessThan(rules.initialCashCents);
  const contracts=await offers(seed,0,digest);
  expect(contracts.some(c=>c.type==='security'&&missionKitRequirements(c.type,JSON.parse(c.intel_json).returnObjective).required.length===0)).toBe(true);
 }
});

it('a recuperação com ameaça explosiva exige o equipamento e declara a condição',()=>{
 const scope=contractReturnScope('recovery',2)!;
 const objective=scope.objective;
 expect(returnObjectiveText(objective,'recovery')).toContain('ameaça explosiva');
 expect(missionKitRequirements('recovery',objective).required).toEqual(['explosives']);
 const logistics=seedLogistics(0);
 expect(()=>equipmentPlan(logistics,'recovery',[],undefined,objective)).toThrow(/Explosivos/);
 logistics.equipment.push({id:'kit',catalog_id:'explosives-1',condition:100,supplies:100,status:'available'});
 expect(equipmentPlan(logistics,'recovery',['kit'],undefined,null).requiredEquipment).toEqual([]);
 expect(equipmentPlan(logistics,'recovery',['kit'],undefined,objective).requiredEquipment).toEqual(['explosives']);
 expect(missionKitRequirements('recovery',contractReturnScope('recovery',0)!.objective).required).toEqual([]);
});
