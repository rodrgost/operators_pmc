import {expect,it} from 'vitest'
import {commandMobilization} from '../apps/web/utils/commandMobilization.ts'
const people={operators:[{id:'a',health:100,fatigue:0,missionAvailable:true},{id:'b',health:100,fatigue:0,missionAvailable:true}],squads:[{id:'s',memberIds:['a','b'],missionReady:true,missionLeaderId:'a'}]}
const kit=(id:string,extra={})=>({id,ready:true,condition:100,supplies:100,status:'available',...extra})
const logistics={minimumCondition:40,minimumSupplies:30,garage:{minimumCondition:35,fleet:[]},inventory:[]}
it('uses mission eligibility while distinguishing interruptible treatment and blocked formation',()=>{
 const p=structuredClone(people)
 Object.assign(p.operators[1],{health:85,reservation:{kind:'recovery'}})
 const [team]=commandMobilization(p,logistics)
 expect(team).toMatchObject({clear:0,caution:1,blocked:0})
 expect(team.reasons).toContain('1 com feridos aptos')
 p.squads[0].missionReady=false;p.operators[1].missionAvailable=false
 expect(commandMobilization(p,logistics)[0]).toMatchObject({clear:0,caution:0,blocked:1})
})
it('keeps service eligibility, stock deficits, deliveries and occupied resources distinct',()=>{
 const l={...logistics,inventory:[kit('full'),kit('service',{status:'maintenance',condition:80}),kit('low',{supplies:20,ready:false}),kit('mission',{status:'in_use',missionId:'m',ready:false}),kit('delivery',{status:'in_delivery',ready:false})]}
 const row=commandMobilization(people,l)[2]
 expect(row).toMatchObject({total:5,clear:1,caution:1,blocked:2,occupied:1})
 expect(row.reasons).toContain('1 abaixo do suprimento mínimo')
 expect(row.reasons).toContain('1 com serviço interrompível')
})
it('excludes resources committed to queued launches and counts active squads separately',()=>{
 const l={...logistics,inventory:[kit('k')],garage:{minimumCondition:35,fleet:[kit('v')]}}
 const rows=commandMobilization(people,l,[],[{kind:'start',command:{squadId:'s',memberIds:['a','b'],equipmentIds:['k'],vehicleId:'v'}}])
 expect(rows.map(r=>r.reserved)).toEqual([1,1,1])
 expect(rows.map(r=>r.clear)).toEqual([0,0,0])
 expect(commandMobilization(people,l,[{status:'returning',squadId:'s'}])[0]).toMatchObject({occupied:1,clear:0})
})
it('handles an empty company without invented resources',()=>{
 expect(commandMobilization({},null).map(r=>r.total)).toEqual([0,0,0])
})
