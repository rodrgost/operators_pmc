import {expect,it} from 'vitest'
import {existsSync,readFileSync} from 'node:fs'
import {parse,compileScript,compileStyle} from 'vue/compiler-sfc'
import {headlines,type HeadlineFacts} from '../packages/domain/headlines.ts'
import {countrySituation} from '../apps/web/utils/countrySituation.ts'
import {setupImmediate} from './online-helpers.ts'

const none:HeadlineFacts={conflicts:[],controlChanges:[],treatments:[],claims:[]}
const conflict=(id:string,startedTurn:number,endedTurn:number|null=null,causeId='world-armed_conflict-karsen-1')=>({id,regionId:'karsen',regionName:'Federação de Karsen',causeId,startedTurn,endedTurn})

it('mostra no máximo três manchetes, do conflito ao contrato perdido',()=>{
 const facts:HeadlineFacts={conflicts:[conflict('c',6)],controlChanges:[{id:'k',regionId:'norvik',regionName:'Norvik',turn:7}],
  treatments:[{operatorId:'o',name:'Bruno',turn:5}],claims:[{contractId:'x',summary:'Aegis assumiu Escolta.',turn:8}]}
 expect(headlines(facts,4,8).map(item=>item.title)).toEqual(['Conflito armado começou em Karsen','Controle político mudou em Norvik','Bruno terminou o tratamento'])
 expect(headlines({...facts,conflicts:[],controlChanges:[]},4,8).map(item=>item.title)).toEqual(['Bruno terminou o tratamento','Aegis assumiu Escolta'])
 expect(headlines(none,4,8)).toEqual([])
})
it('considera só o período do avanço e não anuncia um conflito já encerrado como novo',()=>{
 expect(headlines({...none,conflicts:[conflict('antes',4)]},4,8)).toEqual([])
 expect(headlines({...none,conflicts:[conflict('c',4,8)]},4,8)).toMatchObject([{kind:'conflict_ended',turn:8,regionId:'karsen'}])
 expect(headlines({...none,conflicts:[conflict('c',5,8)]},4,8).map(item=>item.kind)).toEqual(['conflict_ended'])
 expect(headlines({...none,conflicts:[conflict('b',5,null,'world-border_incident-solmar-5')]},4,8)[0]?.title).toBe('Confronto na fronteira começou em Karsen')
})
it('agrupa tratamentos e contratos sem contar a mesma pessoa ou oferta duas vezes',()=>{
 const treatments=[{operatorId:'a',name:'Ana',turn:5},{operatorId:'a',name:'Ana',turn:7},{operatorId:'b',name:'Bia',turn:6}]
 const claims=[{contractId:'x',summary:'A assumiu X.',turn:5},{contractId:'x',summary:'B assumiu X.',turn:8},{contractId:'y',summary:'A assumiu Y.',turn:6}]
 const rows=headlines({...none,treatments,claims},4,8)
 expect(rows.map(item=>item.title)).toEqual(['2 operadores terminaram o tratamento','Rivais assumiram 2 contratos'])
 expect(rows[0]?.operatorId).toBeUndefined()
 expect(headlines({...none,treatments:treatments.slice(0,2)},4,8)[0]).toMatchObject({title:'Ana terminou o tratamento',operatorId:'a',turn:7})
})
it('marca conflito ativo ou a estimativa pública de tensão, nunca o dossiê privado',()=>{
 const region=(min:number,activeConflicts=0)=>({regions:[{activeConflicts,indicators:{tension:{min:99,max:100}},publicIndicators:{indicators:{tension:{min,max:min+24}}}}]})
 expect(countrySituation(region(60))).toBe('tension')
 expect(countrySituation(region(59))).toBeUndefined()
 expect(countrySituation(region(80,1))).toBe('conflict')
 expect(countrySituation({})).toBeUndefined()
})
it('o último avanço traz as manchetes gravadas no período e o mapa recebe o conflito ativo',async()=>{
 const s=setupImmediate()
 try{
  const created=(await s.call('/games',{requestId:'c',name:'PMC',seed:'asterra'})).data,path='/games/'+created.id
  await s.call(path+'/logistics');await s.call(path+'/world')
  const people=(await s.call(path+'/personnel')).data
  const version=async()=>(await s.call(path)).data.stateVersion
  const hired=await s.call(path+'/recruitment/hire',{requestId:'h',expectedVersion:await version(),candidateId:people.candidates[0].id,weeks:4})
  expect(hired.status).toBeLessThan(300)
  expect((await s.call(path+'/advance',{requestId:'a',expectedVersion:await version(),turns:1,stopOnImportant:false})).status).toBeLessThan(300)
  const operator=s.db.prepare('SELECT id,json_extract(profile_json,\'$.name\') AS name FROM online_operators').get() as any
  s.db.prepare("INSERT OR IGNORE INTO online_world_events(game_id,id,region_id,type,category,created_turn,end_turn,status,origin_id,contract_id,summary,effects_json) VALUES(?,'world-armed_conflict-karsen-1','karsen','armed_conflict','conflict',1,5,'active',NULL,NULL,'Conflito.','{}')").run(created.id)
  s.db.prepare("INSERT INTO online_world_conflicts(game_id,id,region_id,intensity,status,started_turn,ended_turn,cause_id) VALUES(?,'c1','karsen',35,'active',1,NULL,'world-armed_conflict-karsen-1')").run(created.id)
  s.db.prepare("INSERT INTO online_personnel_history(game_id,id,turn,event_type,title,data_json) VALUES(?,'t1',1,'activity_completed','Atividade concluída',?)").run(created.id,JSON.stringify({operatorId:operator.id,kind:'recovery'}))
  s.db.prepare("INSERT INTO online_personnel_history(game_id,id,turn,event_type,title,data_json) VALUES(?,'t2',1,'activity_completed','Atividade concluída',?)").run(created.id,JSON.stringify({operatorId:operator.id,kind:'training'}))
  const rows=(await s.call(path+'/command-center')).data.latestAdvance.headlines
  expect(rows).toEqual(expect.arrayContaining([
   expect.objectContaining({kind:'conflict_started',title:'Conflito armado começou em Karsen',regionId:'karsen'}),
   expect.objectContaining({kind:'treatment_finished',title:operator.name+' terminou o tratamento',operatorId:operator.id}),
  ]))
  const countries=(await s.call(path+'/world/countries')).data
  expect(countrySituation(countries.find((country:any)=>country.id==='karsen'))).toBe('conflict')
 }finally{s.db.close()}
})
for(const name of ['CommandHeadlines','OperationsMap','CommandCountryContext'])it('compila '+name,()=>{
 const filename='apps/web/components/'+name+'.vue',{descriptor,errors}=parse(readFileSync(filename,'utf8'),{filename})
 expect(errors).toEqual([])
 expect(()=>compileScript(descriptor,{id:name,inlineTemplate:true,fs:{fileExists:existsSync,readFile:path=>readFileSync(path,'utf8')}})).not.toThrow()
 for(const style of descriptor.styles)expect(compileStyle({source:style.content,filename,id:name,scoped:true}).errors).toEqual([])
})
