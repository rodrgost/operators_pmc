import {describe,expect,it} from 'vitest'
import {missionKitEffects} from '../apps/web/utils/missionKitEffects.ts'
import {catalog,equipmentStageEffects} from '../packages/engine/logistics.ts'
import {missionKitContribution} from '../apps/web/utils/missionReportPresentation.ts'

const kit=(id:string,category:string,quality=1,supplies=100)=>({
 id,category,catalogId:category+'-'+quality,condition:100,supplies,
})

describe('prévia dos kits da missão',()=>{
 it('estima bônus por etapa, especialização e repetição',()=>{
  const inventory=[kit('radio-a','communication'),kit('radio-b','communication'),kit('tech','technical')]
  const preview=missionKitEffects(inventory,['radio-a','radio-b'],'escort',new Set(['leader']))
  expect(preview.effects['radio-a'].lines).toEqual([
   'Encontrar o grupo · +3 de capacidade',
   'Conferir o grupo · +2,68 de capacidade',
  ])
  expect(preview.effects['radio-b']).toMatchObject({reduced:true})
  expect(preview.effects['radio-b'].lines[0]).toContain('+1,5 de capacidade')
  expect(preview.effects.tech).toEqual({lines:[],reduced:false})
 })

 it('aplica o limite do veículo e prevê kits sem suprimentos na execução',()=>{
  const inventory=[kit('aid','medical',1,10),kit('combat','combat'),kit('radio-a','communication'),kit('radio-b','communication')]
  const ids=inventory.map(item=>item.id)
  const preview=missionKitEffects(inventory,ids,'escort',new Set(),'car-1')
  expect(preview).toMatchObject({load:7,limit:10})
  expect(preview.effects.aid.lines).toEqual([])
  expect(missionKitEffects(inventory,ids,'escort',new Set())).toMatchObject({load:7,limit:4})
 })

 it('drone e precisão ajudam reconhecimento e seus níveis aumentam efeito, preço e peso',()=>{
  for(const category of ['drone','sniper']){
   const models=[1,2,3].map(level=>catalog.find(item=>item.id===category+'-'+level)!)
   const effects=models.map(model=>equipmentStageEffects([{id:'k',catalog_id:model.id,condition:100,supplies:100}],1,'reconnaissance',new Set()).capacity)
   expect(effects[0]).toBeGreaterThan(0)
   expect(effects[2]).toBeGreaterThan(effects[1]);expect(effects[1]).toBeGreaterThan(effects[0])
   expect(models[2].priceCents).toBeGreaterThan(models[1].priceCents);expect(models[1].weight).toBeGreaterThan(models[0].weight)
   const damaged=equipmentStageEffects([{id:'k',catalog_id:models[1].id,condition:50,supplies:50}],1,'reconnaissance',new Set()).capacity
   expect(damaged).toBeLessThan(effects[1])
  }
 })

 it('relatório distingue contribuição real de kit sem efeito e preserva registros antigos',()=>{
  expect(missionKitContribution({effect:{points:4.25,injuryReduction:0,fatigueReduction:0}})).toBe('+4,25 de capacidade')
  expect(missionKitContribution({effect:{points:0,injuryReduction:0,fatigueReduction:0}})).toBe('Sem efeito nesta etapa')
  expect(missionKitContribution({})).toBeUndefined()
 })
})
