import type {Database} from './persistence.ts';
import type {Order} from './planning.ts';

// Mission assignments are the source of truth. A snapshot represents the original
// role; the mission's leader can change during a stage without altering that snapshot.
const participationSelect=`SELECT a.operator_id AS operatorId,m.id AS missionId,c.title AS title,c.type AS contractType,m.status,
 m.started_turn AS startedTurn,m.ended_turn AS endedTurn,a.role AS initialRole,
 CASE WHEN m.leader_id=a.operator_id THEN 'leader'
      WHEN m.deputy_id=a.operator_id THEN 'deputy' ELSE 'member' END AS currentRole
 FROM online_mission_assignments a
 JOIN online_missions m ON m.game_id=a.game_id AND m.id=a.mission_id
 JOIN online_contracts c ON c.game_id=m.game_id AND c.id=m.contract_id`;

export async function operatorMissionContext(db:Database,gameId:string,orders:Order[]){
 // Include the participant ID only in the roster lookup, not the individual history.
 const rows=await db.prepare(participationSelect+
  " WHERE a.game_id=? AND m.status IN ('active','awaiting_decision','returning') ORDER BY a.operator_id").bind(gameId).all();
 const current=new Map(rows.results.map(({operatorId,...mission})=>[operatorId,mission]));
 const starts=orders.filter(order=>order.kind==='start');
 const pending=new Map<string,any>();
 if(starts.length){
  const contracts=await db.prepare("SELECT id,title,type FROM online_contracts WHERE game_id=? AND id IN (SELECT value FROM json_each(?))").bind(gameId,JSON.stringify(starts.map(order=>order.target))).all();
  const byId=new Map(contracts.results.map(c=>[c.id,c]));
  for(const order of starts){
   const c=byId.get(order.target);
   if(!c)continue;
   for(const operatorId of order.command.memberIds??[]){
    pending.set(operatorId,{contractId:c.id,title:c.title,contractType:c.type,role:order.command.leaderId===operatorId?'leader':order.command.deputyId===operatorId?'deputy':'member'});
   }
  }
 }
 return {current,pending};
}

export async function operatorParticipations(db:Database,gameId:string,operatorId:string,limit:number,offset:number){
 const rows=await db.prepare(participationSelect+
  ' WHERE a.game_id=? AND a.operator_id=? ORDER BY m.started_turn DESC,m.id DESC LIMIT ? OFFSET ?').bind(gameId,operatorId,limit,offset).all();
 if(!rows.results.length)return [];
 const crew=await db.prepare(`SELECT mission_id AS missionId,operator_id AS operatorId,role,
 json_extract(snapshot_json,'$.name') AS name
 FROM online_mission_assignments WHERE game_id=? AND operator_id<>?
 AND mission_id IN (SELECT value FROM json_each(?)) ORDER BY name,operator_id`).bind(gameId,operatorId,JSON.stringify(rows.results.map(m=>m.missionId))).all();
 return rows.results.map(({operatorId,...m})=>({...m,companions:crew.results.filter(c=>c.missionId===m.missionId).map(({missionId,...c})=>c)}));
}

export async function operatorRelationships(db:Database,gameId:string,operatorId:string,limit:number,offset:number){
 // Only ended missions build familiarity, including withdrawals and failures.
 // Count actual joint assignments rather than deriving past missions from a capped score.
 const rows=await db.prepare(`WITH shared AS (
  SELECT b.operator_id AS partnerId,COUNT(*) AS jointMissions,MAX(m.ended_turn) AS lastMissionTurn
  FROM online_mission_assignments a
  JOIN online_mission_assignments b ON b.game_id=a.game_id AND b.mission_id=a.mission_id AND b.operator_id<>a.operator_id
  JOIN online_missions m ON m.game_id=a.game_id AND m.id=a.mission_id
  WHERE a.game_id=? AND a.operator_id=? AND m.ended_turn IS NOT NULL
  GROUP BY b.operator_id
 ), pairs AS (
  SELECT CASE WHEN operator_low=? THEN operator_high ELSE operator_low END AS partnerId,score
  FROM online_familiarity WHERE game_id=? AND (operator_low=? OR operator_high=?)
 ), partners AS (SELECT partnerId FROM shared UNION SELECT partnerId FROM pairs)
 SELECT participants.partnerId AS operatorId,json_extract(o.profile_json,'$.name') AS name,
 COALESCE(pairs.score,0) AS score,COALESCE(shared.jointMissions,0) AS jointMissions,shared.lastMissionTurn
 FROM partners participants
 JOIN online_operators o ON o.game_id=? AND o.id=participants.partnerId
 LEFT JOIN shared ON shared.partnerId=participants.partnerId
 LEFT JOIN pairs ON pairs.partnerId=participants.partnerId
 ORDER BY score DESC,jointMissions DESC,name,operatorId LIMIT ? OFFSET ?`)
 .bind(gameId,operatorId,operatorId,gameId,operatorId,operatorId,gameId,limit,offset).all();
 return rows.results;
}
