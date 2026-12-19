import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {expect,it} from 'vitest'

it('D1: rebuild de missões conserva registros dependentes com foreign_keys permanentemente ativo',()=>{
 const db=new DatabaseSync(':memory:')
 try{
  db.exec('PRAGMA foreign_keys=ON')
  const files=readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()
  const apply=(file:string)=>{
   db.exec('BEGIN IMMEDIATE')
   try{db.exec(readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));db.exec('COMMIT')}
   catch(error){db.exec('ROLLBACK');throw error}
  }
  for(const f of files.filter(f=>f<'0017'))apply(f)
  db.exec(`
   INSERT INTO online_games(id,owner,creation_request_id,creation_payload,name,seed,rules_version,start_date,cash_cents,reputation,status,commit_token,created_order)
    VALUES ('g','owner','create','{}','Migration','seed','v','2030-01-01',1000000,10,'active','token',1);
   INSERT INTO online_operators(game_id,id,profile_json,hired_turn) VALUES ('g','op','{}',0);
   INSERT INTO online_squads VALUES ('g','s','Squad','assault','op',NULL,'{}');
   INSERT INTO online_squad_members VALUES ('g','s','op',0,0,NULL);
   INSERT INTO online_contracts(game_id,id,type,title,region_id,client_id,source,offered_turn,expires_turn,difficulty,risk,intel_json,reward_cents,minimum_operators,status)
    VALUES ('g','c','security','Contract','rg','client','market',0,10,1,1,'{}',10000,2,'active');
   INSERT INTO online_missions(game_id,id,contract_id,squad_id,leader_id,directives_json,status,started_turn,stage_index,stage_due_turn,delays,success_points,completed_stages,advance_cents,paid_cents)
    VALUES ('g','m','c','s','op','{}','active',0,0,1,0,0,0,0,0);
   INSERT INTO online_mission_assignments VALUES ('g','m','op','member','leader','{}');
   INSERT INTO online_decisions VALUES ('g','d','m',0,0,2,'withdraw',NULL,NULL,'pending');
   INSERT INTO online_mission_reports VALUES ('g','report','m',0,'{}','{}');
   INSERT INTO online_equipment(game_id,id,catalog_id,condition,supplies,status,mission_id) VALUES ('g','kit','combat-1',100,100,'in_use','m');
   INSERT INTO online_mission_equipment VALUES ('g','m','kit','{}','assigned',NULL);
   INSERT INTO online_mission_intelligence VALUES ('g','m','{}');
  `)
  const children=['online_mission_assignments','online_decisions','online_mission_reports','online_equipment','online_mission_equipment','online_mission_intelligence']
  const before=children.map(table=>db.prepare('SELECT * FROM '+table).all())
  for(const f of files.filter(f=>f>='0017')){
   apply(f)
   expect(db.prepare('PRAGMA foreign_keys').get()).toMatchObject({foreign_keys:1})
   expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
   expect(children.map(table=>db.prepare('SELECT * FROM '+table).all())).toEqual(before)
  }
  expect(db.prepare('SELECT id,leader_id FROM online_missions').get()).toMatchObject({id:'m',leader_id:'op'})
  expect(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '__formation_backup_%' OR name IN ('online_squads','online_squad_members')").all()).toEqual([])
 }finally{db.close()}
})
