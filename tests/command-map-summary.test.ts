import {expect,it} from 'vitest'
import {commandOperations,type CommandOperation} from '../apps/web/utils/commandOperations.ts'
import {commandMapSummary} from '../apps/web/utils/commandMapSummary.ts'

const countries=[{id:'karsen',regions:[{id:'karsen-old'}]},{id:'norvik'},{id:'arken'}]
const operation=(id:string,regionId:string,tone:CommandOperation['tone']='active'):CommandOperation=>({
 id,contractId:'contract-'+id,regionId,tone,title:id,type:'escort',status:'Em andamento',
})

it('separa oportunidades, preparação, missões e resultados com IDs de país/região',()=>{
 const contracts=[
  {id:'offer',status:'available',regionId:'karsen-old',expiresTurn:12},
  {id:'accepted',status:'accepted',regionId:'norvik'},
  {id:'running',status:'active',regionId:'karsen'},
  {id:'expired',status:'available',regionId:'arken',expiresTurn:10},
  {id:'rival',status:'rival_active',regionId:'arken'},
 ]
 const active=operation('mission','karsen');active.contractId='running'
 const decision=operation('decision','norvik','decision')
 decision.decision={id:'d',missionId:'decision',status:'pending',expiresTurn:11,title:'Decidir'}
 const preparation=operation('accepted','norvik','preparation');preparation.contractId='accepted'
 const result=commandMapSummary(countries,contracts,{current:[active,decision,preparation],recent:[operation('done','arken','recent')]},10)
 expect(result.global.counts).toEqual({available:1,operations:2,preparations:1,recent:1,decisions:1,total:4})
 expect(result.byCountry.karsen.counts).toMatchObject({available:1,operations:1,total:2})
 expect(result.byCountry.norvik.counts).toMatchObject({preparations:1,operations:1,decisions:1,total:2})
 expect(result.byCountry.arken.counts).toMatchObject({available:0,recent:1,total:0})
 expect(result.byCountry.karsen.availableContracts.map(item=>item.id)).toEqual(['offer'])
 expect(result.unmapped.counts.total).toBe(0)
})

it('não duplica contrato ativo, preparação agendada ou registros repetidos',()=>{
 const active=operation('m','karsen');active.contractId='active'
 const prep=operation('planned','norvik','preparation');prep.contractId='planned'
 const stalePrep=operation('active','karsen','preparation');stalePrep.contractId='active'
 const offer={id:'offer',regionId:'arken',status:'available'}
 const result=commandMapSummary(countries,[offer,offer,{id:'active',regionId:'karsen',status:'available'},{id:'planned',regionId:'norvik',status:'available'}],
  {current:[active,active,prep,prep,stalePrep],recent:[]},10)
 expect(result.global.counts).toMatchObject({available:1,operations:1,preparations:1,total:3})
})

it('preserva itens sem país no total global sem atribuir ao país selecionado',()=>{
 const result=commandMapSummary(countries,[{id:'missing',status:'available',regionId:'unknown'}],
  {current:[operation('m','unknown')],recent:[]},10)
 expect(result.global.counts.total).toBe(2)
 expect(result.unmapped.counts.total).toBe(2)
 expect(Object.values(result.byCountry).every(scope=>scope.counts.total===0)).toBe(true)
 expect(commandMapSummary(countries,[],{current:[],recent:[]},10).global.counts.total).toBe(0)
})

it('integra ordens, retornos, decisões e janela de resultados existentes sem mutar os dados',()=>{
 const data={contracts:[
  {id:'a',title:'A',type:'escort',status:'accepted',regionId:'karsen'},
  {id:'b',title:'B',type:'escort',status:'accepted',regionId:'norvik'},
  {id:'c',title:'C',type:'escort',status:'active',regionId:'arken'},
 ],missions:[
  {id:'return',contractId:'c',status:'returning',regionId:'arken'},
  {id:'recent',contractId:'c',status:'completed',regionId:'arken',endedTurn:9},
  {id:'old',contractId:'c',status:'completed',regionId:'arken',endedTurn:8},
 ],decisions:[]}
 const before=JSON.stringify(data)
 const cards=commandOperations(data,[],[{kind:'start',target:'a'},{kind:'cancel',target:'b'}],10)
 const result=commandMapSummary(countries,data.contracts,cards,10)
 expect(result.global.counts).toMatchObject({available:0,operations:1,preparations:1,recent:1,total:2})
 expect(result.byCountry.karsen.preparations[0].status).toBe('Mobilização agendada')
 expect(result.byCountry.norvik.counts.total).toBe(0)
 expect(JSON.stringify(data)).toBe(before)
})
