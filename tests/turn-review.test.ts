import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import ts from 'typescript'
import {turnDuration,turnReview} from '../apps/web/utils/turnReview.ts'
import {nextAdvance} from '../apps/web/utils/turnSelection.ts'
import {rules} from '../packages/rules/index.ts'
import * as campaignTime from '../packages/rules/campaign-time.ts'
import {campaignAgendaWeek,nextCampaignMonth,formatCampaignEvent,formatCampaignInterval,formatCampaignReport,formatCampaignTurn} from '../apps/web/utils/campaignTime.ts'
function fixture(overrides:any={},storage=new Map<string,string>()){
 const props:any={game:{id:'g',date:'2030-01-31T18:00:00Z',currentTurn:0,stateVersion:1},command:{pendingOrders:[],agenda:[],advanceForecasts:[]},turns:1,busy:false,locked:false,pending:false,result:null,...overrides}
 const events:any[]=[],watchers:any[]=[],mounts:(()=>void)[]=[]
 const localStorage={getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)}
 const ctx:any={...campaignTime,formatCampaignTurn,rules,turnReview,nextAdvance,defineProps:()=>props,defineModel:()=>({value:false}),defineEmits:()=> (...args:any[])=>events.push(args),ref:(value:any)=>({value}),computed:(fn:any)=>({get value(){return fn()}}),watch:(...args:any[])=>watchers.push(args),nextTick:async()=>{},localStorage,ResizeObserver:class {},onMounted:(fn:()=>void)=>mounts.push(fn),onBeforeUnmount:()=>{}}
 const source=readFileSync('apps/web/components/TurnDock.vue','utf8').split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm,'')
 runInNewContext(ts.transpileModule(source+';globalThis.h={requestAdvance,confirmAdvance,reviewOpen,reviewFromAgenda,agenda,agendaOpen,agendaDays,deadlines,agendaNeedsAttention,openItem,eventTiming,dateAt,turnLabel,advanceReason,setShowFinancialEvents,suggestion};',{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.None}}).outputText,ctx)
 mounts.forEach(mount=>mount())
 return {h:ctx.h,props,events,watchers}
}
it('tempo: duração de cada período e ordens que entram na revisão',()=>{
 expect(turnDuration(1)).toBe('1 dia');expect(turnDuration(2)).toBe('2 dias');expect(turnDuration(7)).toBe('1 semana');expect(turnDuration(28)).toBe('28 dias')
 expect(turnReview(0,1,{pendingOrders:[{id:'a'}]}).orders).toEqual([{id:'a'}])
})
it('relógio usa HH:MM e converte prévias gravadas sem alterar durações',()=>{
 expect(campaignTime.campaignHour(new Date('2030-01-01T06:04:00Z'))).toBe('06:04')
 expect(campaignTime.campaignHour(new Date('2030-01-01T00:00:00Z'))).toBe('00:00')
 expect(campaignTime.normalizeSavedClock('Entrega ter, 1 jan · 6h (6h) · prazo de 1 dia e 12h.')).toBe('Entrega ter, 1 jan · 06:00 (6h) · prazo de 1 dia e 12h.')
 expect(campaignTime.normalizeSavedClock('Entrega ter, 1 jan 2030 · 18h04.')).toBe('Entrega ter, 1 jan 2030 · 18:04.')
})
it('filtra compromissos financeiros e restaura a preferência ao abrir outra campanha',()=>{
 const salary={id:'salary-a',dueTurn:2,tab:'finance',title:'Salários'}
 const mission={id:'mission-a',dueTurn:5,tab:'operations',title:'Retorno'}
 const command={agenda:[salary,mission]}
 const storage=new Map<string,string>()
 const first=fixture({command,turns:2},storage)
 expect(first.h.agenda.value).toEqual([mission])
 expect(first.h.suggestion.value.item).toEqual(salary)
 expect(first.h.turnLabel(2)).toBe('Até sáb, 2 fev')
 expect(first.h.advanceReason.value).toBe('')
 first.h.setShowFinancialEvents(true)
 expect(first.h.agenda.value).toEqual([salary,mission])
 const reopened=fixture({command,game:{...first.props.game,id:'g2'}},storage)
 expect(reopened.h.agenda.value).toEqual([salary,mission])
 reopened.h.setShowFinancialEvents(false)
 expect(fixture({command},storage).h.agendaDays.value.flatMap((day:any)=>day.items)).toEqual([mission])
})
it('agenda cruza o mês e reúne etapa, prazo de ação e compromisso financeiro',()=>{
 const salary={id:'salary-a',dueTurn:5,tab:'finance',title:'Salários'}
 const deadline={id:'mobilization-a',dueTurn:3,tab:'contracts',title:'Mobilizar contrato',requiresAction:true}
 const mission={id:'mission-a',dueTurn:2,tab:'operations',title:'Retorno'}
 const f=fixture({command:{agenda:[salary,deadline,mission]},turns:2})
 f.h.setShowFinancialEvents(true)
 expect(f.h.agendaDays.value).toEqual([
  {title:'sáb, 2 fev',items:[mission]},
  {title:'ter, 5 fev',items:[salary]},
 ])
 expect(f.h.deadlines.value).toEqual([deadline])
 expect(f.h.eventTiming(mission,true)).toBe('Previsto para sáb, 2 fev')
 expect(f.h.eventTiming(deadline,true)).toBe('Até dom, 3 fev')
 expect(f.h.advanceReason.value).toBe('Você terá 1 dia para agir · Mobilizar contrato')
 expect(f.h.dateAt(1)).toBe('sex, 1 fev')
})
it('agenda fecha e encaminha a pendência específica, sem avançar o tempo',()=>{
 const item={id:'decision-mission-a-1',targetId:'decision-mission-a-1',tab:'operations',title:'Decidir · Escolta',requiresAction:true,dueTurn:4}
 const f=fixture({command:{agenda:[item]}})
 f.h.agendaOpen.value=true
 f.h.openItem(item)
 expect(f.h.agendaOpen.value).toBe(false)
 expect(f.events).toEqual([['open-item',item]])
})
it('agenda sinaliza ordens, prazos que exigem ação ou um planejamento a revisar',()=>{
 const item={id:'mission-x',dueTurn:2,tab:'operations'}
 expect(fixture({command:{agenda:[item]}}).h.agendaNeedsAttention.value).toBe(false)
 expect(fixture({command:{agenda:[{...item,requiresAction:true}]}}).h.agendaNeedsAttention.value).toBe(true)
 expect(fixture({command:{pendingOrders:[{id:'order-x'}]}}).h.agendaNeedsAttention.value).toBe(true)
 expect(fixture({command:{planningError:'Revise as ordens'}}).h.agendaNeedsAttention.value).toBe(true)
})
it('revisar pela agenda exige confirmação mesmo para um período simples',()=>{
 const f=fixture()
 f.h.agendaOpen.value=true
 f.h.reviewFromAgenda()
 expect(f.h.agendaOpen.value).toBe(false)
 expect(f.h.reviewOpen.value).toBe(true)
 expect(f.events).toEqual([])
 f.h.confirmAdvance()
 expect(f.events).toEqual([['advance']])
})
it('mostra a data no seletor mesmo quando a sugestão coincide com uma semana',()=>{
 const f=fixture({command:{agenda:[{dueTurn:7,title:'Entrega'}]},turns:7})
 expect(f.h.turnLabel(7)).toBe('Até qui, 7 fev')
 expect(f.h.advanceReason.value).toBe('Próximo compromisso · Entrega')
 expect([0,7,27,28].map(nextCampaignMonth)).toEqual([28,28,28,56])
 expect(f.h.turnLabel(28)).toBe('1 mês · 28 dias')
})
it('a visão semanal reúne os compromissos visíveis de domingo a sábado e permite consultar a semana seguinte',()=>{
 const game={id:'g',currentTurn:8,date:'2030-01-05T12:00:00Z'}
 const salary={id:'salary-a',dueTurn:10,tab:'finance',title:'Salários'}
 const mission={id:'mission-a',dueTurn:9,tab:'operations',title:'Retorno'}
 const deadline={id:'mobilization-a',dueTurn:11,tab:'contracts',title:'Mobilização',requiresAction:true}
 const f=fixture({game,command:{agenda:[deadline,salary,mission]}})
 const current=campaignAgendaWeek(game,f.h.agenda.value,0)
 expect(current).toHaveLength(7)
 expect(current[0].date.toISOString()).toBe('2029-12-30T00:00:00.000Z')
 expect(current[6]).toMatchObject({isToday:true,items:[]})
 const next=()=>campaignAgendaWeek(game,f.h.agenda.value,1)
 expect(next()[0]).toMatchObject({date:new Date('2030-01-06T00:00:00.000Z'),isToday:false,items:[mission]})
 f.h.setShowFinancialEvents(true)
 expect(next()[1].items).toEqual([salary])
 expect(next()[2].items).toEqual([deadline])
 expect(f.events).toEqual([])
})
it('mantém a data de um prazo consistente no histórico e mostra a virada de ano',()=>{
 const game={date:'2030-12-31T18:00:00Z',currentTurn:12}
 const date=formatCampaignTurn(game,13)
 expect(date).toBe('qua, 1 jan 2031')
 expect(formatCampaignEvent(game,{type:'critical_decision',description:'Evacuação · escolha uma ação até T13.'})).toBe('Evacuação · escolha uma ação até '+date+'.')
 expect(formatCampaignReport('O andamento desta fase exigiu um turno adicional. Consulte as condições atuais da formação.')).toBe('O andamento desta fase exigiu mais tempo.')
 const migrated={date:'2030-01-09T06:00:00Z',currentTurn:10,dailyFromTurn:9}
 expect(formatCampaignInterval(migrated,8,10)).toBe('1 dia e 6h')
 expect(formatCampaignInterval(migrated,9,10)).toBe('1 dia')
})
it('tempo: sem término previsto, Passar turno abre a revisão com um turno e só confirma uma vez',()=>{
 for(const props of [{},{turns:4},{command:{pendingOrders:[{id:'o'}]}}]){
  const f=fixture(props)
  f.h.requestAdvance()
  f.h.requestAdvance()
  expect(f.events).toEqual([['update:turns',1]])
  expect(f.h.reviewOpen.value).toBe(true)
  f.h.confirmAdvance()
  f.h.confirmAdvance()
  expect(f.events).toEqual([['update:turns',1],['advance']])
 }
})
it('tempo: Passar turno seleciona o término mais próximo ao abrir a revisão',()=>{
 const command={agenda:[{dueTurn:19,title:'Entrega'},{dueTurn:14,title:'Retorno da missão'}]}
 const game={id:'g',date:'2030-01-09T12:00:00Z',currentTurn:0,stateVersion:1}
 const f=fixture({game,command,turns:1})
 f.h.requestAdvance()
 expect(f.events).toEqual([['update:turns',14]])
 expect(f.h.turnLabel(14)).toBe('Até qua, 23 jan')
 expect(f.h.reviewOpen.value).toBe(true)
})
it('tempo: revisão inclui os prazos e a previsão mesmo no avanço de um turno',()=>{
 const deadline=turnReview(3,1,{agenda:[{id:'d',dueTurn:4,requiresAction:true},{id:'later',dueTurn:5}]})
 expect(deadline.milestones.map((i:any)=>i.id)).toEqual(['d'])
 expect(turnReview(3,1,{advanceForecasts:[{turns:1,cashAfterObligationsCents:-1}]}).forecast.cashAfterObligationsCents).toBe(-1)
})
it('a revisão mostra a atividade antes do primeiro período, mesmo com conclusão fora do intervalo',()=>{
 const activity={id:'training',dueTurn:4,firstPeriodPending:true}
 const command={agenda:[activity]}
 const f=fixture({command});f.h.requestAdvance()
 expect(f.h.reviewOpen.value).toBe(true);expect(f.events).toEqual([['update:turns',4]])
 expect(turnReview(0,1,command).startingActivities).toEqual([activity])
 f.h.confirmAdvance();expect(f.events).toEqual([['update:turns',4],['advance']])
})
it('tempo: recuperação consulta o mesmo avanço sem uma nova confirmação',()=>{
 const pending=fixture({pending:true,turns:28});pending.h.requestAdvance();expect(pending.events).toEqual([['advance']]);expect(pending.h.reviewOpen.value).toBe(false)
 const failed=fixture({result:{status:'failed'}});failed.h.requestAdvance();expect(failed.events).toEqual([['resume']])
})
it('tempo: bloqueios impedem confirmação e atualização da campanha fecha a revisão',()=>{
 for(const props of [{busy:true},{locked:true},{command:{planningError:'Plano inválido'}}]){const f=fixture(props);f.h.requestAdvance();expect(f.events).toHaveLength(0);expect(f.h.reviewOpen.value).toBe(false)}
 const f=fixture({turns:4});f.h.requestAdvance();f.props.game.stateVersion=2;f.watchers[1][1]();f.h.confirmAdvance();expect(f.events).toEqual([['update:turns',1]])
})
