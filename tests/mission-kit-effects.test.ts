import {describe,expect,it} from 'vitest'
import {missionKitEffects} from '../apps/web/utils/missionKitEffects.ts'

const kit=(id:string,category:string,quality=1,supplies=100)=>({
 id,category,catalogId:category+'-'+quality,condition:100,supplies,
})

describe('prévia dos kits da missão',()=>{
 it('estima bônus por etapa, especialização e repetição',()=>{
  const inventory=[kit('radio-a','communication'),kit('radio-b','communication'),kit('tech','technical')]
  const preview=missionKitEffects(inventory,['radio-a','radio-b'],'escort',new Set(['leader']))
  expect(preview.effects['radio-a'].lines).toEqual([
   'Encontrar o grupo · +3,6 de capacidade',
   'Conferir o grupo · +3,21 de capacidade',
  ])
  expect(preview.effects['radio-b']).toMatchObject({reduced:true})
  expect(preview.effects['radio-b'].lines[0]).toContain('+1,8 de capacidade')
  expect(preview.effects.tech).toEqual({lines:[],reduced:false})
 })

 it('mantém a carga extra mesmo se os suprimentos acabarem durante a missão',()=>{
  const inventory=[kit('truck','logistics',1,10),kit('aid','medical',1,10),kit('combat','combat',1)]
  const preview=missionKitEffects(inventory,['truck','aid','combat'],'escort',new Set())
  expect(preview).toMatchObject({load:7,limit:10})
  expect(preview.effects.truck.lines).toEqual(['+4 no limite de carga'])
  expect(preview.effects.aid.lines).toEqual([])
  expect(missionKitEffects(inventory,['aid','combat'],'escort',new Set())).toMatchObject({load:5,limit:6})
 })
})
