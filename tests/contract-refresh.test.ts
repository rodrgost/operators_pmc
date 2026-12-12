import {createHash} from 'node:crypto';
import {expect,it} from 'vitest';
import {offers,emptyOperations,operationsTurn} from '../packages/engine/operations.ts';
import {emptyPersonnel} from '../packages/engine/personnel.ts';
import {nextCommercialContractRefresh} from '../apps/web/utils/campaignTime.ts';
import {setup} from './online-helpers.ts';

const digest=async(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

it('renova seis tipos a cada sete dias, preservando aceite e ofertas de eventos',async()=>{
 let o=emptyOperations();
 o.contracts=await offers('weekly',0,digest);
 expect(new Set(o.contracts.map(c=>c.type)).size).toBe(6);
 expect(o.contracts.every(c=>c.offered_turn===0&&c.expires_turn===7)).toBe(true);
 const accepted=o.contracts[0];
 accepted.status='accepted';
 accepted.intel_json=JSON.stringify({...JSON.parse(accepted.intel_json),mobilizationDueTurn:14});
 const eventOffer={...o.contracts[1],id:'event-offer',source:'world_event',expires_turn:28};
 o.contracts.push(eventOffer);
 for(let turn=1;turn<=28;turn++){
  const result=await operationsTurn(o,emptyPersonnel(),turn,10000000,10,'weekly',digest);
  o=result.operations;
  expect(result.events.filter(e=>e.type==='contracts_refreshed')).toHaveLength(turn%7===0?1:0);
  if(turn%7===0){
   const fresh=o.contracts.filter(c=>c.source==='commercial'&&c.offered_turn===turn);
   expect(fresh).toHaveLength(6);
   expect(new Set(fresh.map(c=>c.type)).size).toBe(6);
   expect(fresh.every(c=>c.expires_turn===turn+7)).toBe(true);
  }
  if(turn===7){
   expect(o.contracts.find(c=>c.id===accepted.id)?.status).toBe('accepted');
   expect(o.contracts.filter(c=>c.source==='commercial'&&c.offered_turn===0&&c.status==='expired')).toHaveLength(5);
   expect(o.contracts.find(c=>c.id===eventOffer.id)).toEqual(eventOffer);
   const retry=await operationsTurn(o,emptyPersonnel(),turn,10000000,10,'weekly',digest);
   expect(retry.operations.contracts).toHaveLength(o.contracts.length);
  }
 }
 expect(o.contracts.find(c=>c.id===accepted.id)?.status).toBe('expired');
 expect(nextCommercialContractRefresh(0)).toBe(7);
 expect(nextCommercialContractRefresh(7)).toBe(14);
 expect(nextCommercialContractRefresh(27)).toBe(28);
});

it('inicialização tardia usa o catálogo da semana atual',async()=>{
 const s=setup();
 try{
  const g=(await s.call('/games',{requestId:'create',name:'Weekly PMC',seed:'weekly'})).data;
  s.db.prepare('UPDATE online_games SET current_turn=9 WHERE id=?').run(g.id);
  expect((await s.call('/games/'+g.id+'/contracts')).status).toBe(200);
  const contracts=s.db.prepare('SELECT offered_turn,expires_turn FROM online_contracts WHERE game_id=?').all(g.id);
  expect(contracts).toHaveLength(6);
  expect(contracts.every(c=>c.offered_turn===7&&c.expires_turn===14)).toBe(true);
 }finally{s.db.close();}
});
