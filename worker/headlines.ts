import {headlines} from '../packages/domain/headlines.ts';
import type {Database} from './persistence.ts';
export async function readHeadlines(db:Database,id:string,start:number,end:number){
 const [conflicts,events,treatments]=await db.batch([
  db.prepare('SELECT c.id,c.region_id AS regionId,r.name AS regionName,c.cause_id AS causeId,c.started_turn AS startedTurn,c.ended_turn AS endedTurn FROM online_world_conflicts c JOIN online_world_regions r ON r.game_id=c.game_id AND r.id=c.region_id WHERE c.game_id=? AND c.started_turn<=? AND (c.started_turn>? OR c.ended_turn>?) ORDER BY c.id').bind(id,end,start,start),
  db.prepare("SELECT e.id,e.type,e.region_id AS regionId,r.name AS regionName,e.contract_id AS contractId,e.summary,e.created_turn AS turn FROM online_world_events e JOIN online_world_regions r ON r.game_id=e.game_id AND r.id=e.region_id WHERE e.game_id=? AND e.created_turn>? AND e.created_turn<=? AND e.type IN ('control_changed','rival_claimed') ORDER BY e.id").bind(id,start,end),
  db.prepare("SELECT o.id AS operatorId,json_extract(o.profile_json,'$.name') AS name,h.turn FROM online_personnel_history h JOIN online_operators o ON o.game_id=h.game_id AND o.id=json_extract(h.data_json,'$.operatorId') WHERE h.game_id=? AND h.turn>? AND h.turn<=? AND h.event_type='activity_completed' AND json_extract(h.data_json,'$.kind')='recovery' ORDER BY h.id").bind(id,start,end),
 ]);
 return headlines({conflicts:conflicts.results,controlChanges:events.results.filter(e=>e.type==='control_changed'),
  claims:events.results.filter(e=>e.type==='rival_claimed'),treatments:treatments.results} as any,start,end);
}
