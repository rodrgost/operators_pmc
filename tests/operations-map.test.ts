import {existsSync} from 'node:fs'
import {expect,it} from 'vitest'
import {mapCountries,mapCountryAt,mapBoundsToPixels,mapPointToPixels,politicalMap} from '../apps/web/utils/operationsMap.ts'

it('usa o mapa horizontal e mantém as cinco áreas dentro da imagem, sem sobreposição',()=>{
 expect(existsSync('apps/web/public'+politicalMap.src)).toBe(true)
 expect(politicalMap).toMatchObject({width:1536,height:1152})
 expect(mapCountries.map(country=>country.id).sort()).toEqual(['arken','karsen','norvik','solmar','valdoria'])
 const areas=mapCountries.flatMap(country=>country.hitAreas.map(area=>({id:country.id,...area})))
 for(const area of areas){
  expect(area.x).toBeGreaterThanOrEqual(0);expect(area.y).toBeGreaterThanOrEqual(0)
  expect(area.width).toBeGreaterThan(0);expect(area.height).toBeGreaterThan(0)
  expect(area.x+area.width).toBeLessThanOrEqual(100);expect(area.y+area.height).toBeLessThanOrEqual(100)
 }
 for(let i=0;i<areas.length;i++)for(let j=i+1;j<areas.length;j++){
  const a=areas[i],b=areas[j]
  if(a.id===b.id)continue
  const overlap=a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y
  expect(overlap,`${a.id}/${b.id}`).toBe(false)
 }
 for(const country of mapCountries)expect(mapCountryAt(country.markerAnchor)?.id).toBe(country.id)
})

it('não seleciona oceano fora das áreas e distingue Karsen de Norvik na divisa',()=>{
 expect(mapCountryAt({x:55,y:48})).toBeUndefined()
 expect(mapCountryAt({x:68.99,y:70})?.id).toBe('karsen')
 expect(mapCountryAt({x:69.5,y:70})).toBeUndefined()
 expect(mapCountryAt({x:70,y:70})?.id).toBe('norvik')
 expect(mapCountryAt({x:100,y:100})).toBeUndefined()
 expect(mapCountryAt({x:-1,y:12})).toBeUndefined()
})

it('converte percentuais usando a imagem inteira, com enquadramento separado da área de toque',()=>{
 expect(mapPointToPixels({x:50,y:50})).toEqual({x:768,y:576})
 expect(mapBoundsToPixels({x:0,y:0,width:100,height:100})).toEqual({x:0,y:0,width:1536,height:1152})
 expect(mapCountryAt({x:8,y:31})?.id).toBe('arken')
 expect(mapCountryAt({x:41,y:32})?.id).toBe('solmar')
 expect(mapCountryAt({x:74,y:26})?.id).toBe('valdoria')
 const karsen=mapCountries.find(country=>country.id==='karsen')!
 expect(karsen.focusBounds.height).toBeGreaterThan(karsen.hitAreas[0].height)
})
