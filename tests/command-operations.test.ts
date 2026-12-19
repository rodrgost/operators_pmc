import {expect,it} from 'vitest'
import {commandOperations} from '../apps/web/utils/commandOperations.ts'

it('prioriza decisões por prazo, separa preparação e resultados e ignora decisões já ordenadas na faixa',()=>{
 const operations={
  contracts:[
   {id:'port',title:'Porto',type:'security',status:'in_progress',regionName:'Solmar',regionId:'solmar'},
   {id:'road',title:'Estrada',type:'escort',status:'accepted',regionId:'karsen',mobilizationDueTurn:14},
   {id:'cancelled',title:'Cancelar',type:'escort',status:'accepted'},
  ],
  missions:[
   {id:'routine',contractId:'port',status:'active',stageDueTurn:11},
   {id:'late',contractId:'port',status:'awaiting_decision'},
   {id:'urgent',contractId:'port',status:'awaiting_decision',leaderId:'a',crew:[{operatorId:'a',name:'Ana',role:'member'},{operatorId:'b',name:'Bruno',role:'member'}]},
   {id:'queued',contractId:'port',status:'awaiting_decision'},
   {id:'recent',contractId:'closed',status:'completed',endedTurn:9,regionId:'arken'},
   {id:'old',contractId:'port',status:'completed',endedTurn:8},
  ],
  decisions:[
   {id:'d-urgent',missionId:'urgent',status:'pending',expiresTurn:12,title:'Responder'},
   {id:'d-late',missionId:'late',status:'pending',expiresTurn:13,title:'Responder'},
   {id:'d-queued',missionId:'queued',status:'pending',expiresTurn:11,title:'Responder'},
  ],
 }
 const view=commandOperations(operations,[{id:'a',name:'Ana'},{id:'b',name:'Bruno'}],[
  {kind:'decision',target:'d-queued'},
  {kind:'start',target:'road',command:{memberIds:['a','b'],leaderId:'a'}},
  {kind:'cancel',target:'cancelled'},
 ],10)
 expect(view.current.map(card=>card.id)).toEqual(['urgent','late','routine','queued','road'])
 expect(view.alerts.map(card=>card.id)).toEqual(['urgent','late'])
 expect(view.alerts[0]).toMatchObject({formation:'2 operadores · Líder: Ana',region:'Solmar',regionId:'solmar',timing:{turn:12}})
 expect(view.current[3].status).toBe('Decisão registrada')
 expect(view.current[4]).toMatchObject({status:'Mobilização agendada',formation:'2 operadores · Líder: Ana',regionId:'karsen'})
 expect(view.recent.map(card=>card.id)).toEqual(['recent'])
 expect(view.recent[0].regionId).toBe('arken')
})
