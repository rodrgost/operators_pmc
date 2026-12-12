import {recruitmentCycleOffset} from '../packages/engine/personnel.ts';
import {rules} from '../packages/rules/index.ts';
import type {Database} from './persistence.ts';
import {contractBoardFilter} from './operations.ts';
export async function navigationNews(db:Database,id:string){
 // Item cursors stay stable while a card is unchanged, including across save reloads.
 const items=await db.prepare(`
  WITH campaign AS (SELECT id,current_turn FROM online_games WHERE id=?),
  contracts AS (
   SELECT c.* FROM online_contracts c WHERE c.game_id=(SELECT id FROM campaign) ${contractBoardFilter}
  ),
  missions AS (
   SELECT m.* FROM online_missions m JOIN campaign g ON g.id=m.game_id
   ORDER BY m.started_turn DESC,m.rowid DESC LIMIT 30
  )
  SELECT 'contracts.'||id||'.offer:new' AS key,offered_turn+1 AS cursor FROM contracts
   WHERE status='available'
  UNION ALL
  SELECT 'operations.history:'||id,ended_turn+1 FROM missions WHERE ended_turn IS NOT NULL
  UNION ALL
  SELECT 'operators.recruitment:'||r.id,CASE WHEN r.week>=${recruitmentCycleOffset} THEN r.week-${recruitmentCycleOffset}+1 ELSE r.week*${rules.turnsPerMonth}+1 END FROM online_recruitment r JOIN campaign g ON g.id=r.game_id
   WHERE r.hired=0 AND r.week=(SELECT MAX(week) FROM online_recruitment WHERE game_id=g.id)
  UNION ALL
  SELECT CASE WHEN r.target_type='region' THEN 'world.regions.' ELSE 'contracts.' END
   ||r.target_id||'.intelligence:'||r.topic,MAX(r.collected_turn)+1
   FROM online_intel_current c JOIN campaign g ON g.id=c.game_id
   JOIN online_intel_records r ON r.game_id=c.game_id AND r.id=c.record_id
   WHERE r.source='analysis'
   AND COALESCE(r.origin_id,'') NOT GLOB 'analysis-operational/*'
   AND COALESCE(r.origin_id,'') NOT GLOB 'analysis-contact/*'
   AND (r.target_type='region' OR r.target_id IN (SELECT id FROM contracts))
   GROUP BY r.target_type,r.target_id,r.topic
  UNION ALL
  SELECT 'contracts.'||id||'.intelligence:operational',
   json_extract(intel_json,'$.operationalReport.collectedTurn')+1 FROM contracts
   WHERE json_extract(intel_json,'$.operationalReport.collectedTurn') IS NOT NULL
 `).bind(id).all();
 return Object.fromEntries(items.results.map(row=>[row.key,row.cursor]));
}
