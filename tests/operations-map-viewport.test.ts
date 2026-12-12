import {expect,it} from 'vitest'
import {mapBoundsToPixels,mapCountries,politicalMap} from '../apps/web/utils/operationsMap.ts'
import {MapPointerGesture,clampMapCamera,focusMapCamera,globalMapCamera,mapImagePoint,minimumMapScale,resizeMapCamera,zoomMapCamera} from '../apps/web/utils/operationsMapViewport.ts'

it('enquadra a imagem inteira sem deformar em celular, paisagem e desktop',()=>{
 for(const size of [{width:360,height:330},{width:390,height:490},{width:800,height:220},{width:1080,height:640}]){
  const c=globalMapCamera(size)
  expect(c.x).toBeGreaterThanOrEqual(0);expect(c.y).toBeGreaterThanOrEqual(0)
  expect(c.x+politicalMap.width*c.scale).toBeLessThanOrEqual(size.width+.001)
  expect(c.y+politicalMap.height*c.scale).toBeLessThanOrEqual(size.height+.001)
 }
})

it('enquadra os cinco países no espaço útil e aproxima Arken mais que Karsen',()=>{
 for(const size of [{width:360,height:260},{width:390,height:530},{width:1080,height:640}]){
  for(const country of mapCountries){
   const box=mapBoundsToPixels(country.focusBounds),c=focusMapCamera(country.focusBounds,size)
   expect(c.x+box.x*c.scale).toBeGreaterThanOrEqual(-.001)
   expect(c.y+box.y*c.scale).toBeGreaterThanOrEqual(-.001)
   expect(c.x+(box.x+box.width)*c.scale).toBeLessThanOrEqual(size.width+.001)
   expect(c.y+(box.y+box.height)*c.scale).toBeLessThanOrEqual(size.height+.001)
  }
 }
 const size={width:390,height:530}
 expect(focusMapCamera(mapCountries[0].focusBounds,size).scale).toBeGreaterThan(focusMapCamera(mapCountries[3].focusBounds,size).scale)
})

it('limita zoom e deslocamento e preserva a âncora de zoom quando não há limite de borda',()=>{
 const size={width:390,height:500},initial=zoomMapCamera(globalMapCamera(size),size,3)
 const anchor={x:175,y:230},point=mapImagePoint(initial,anchor)
 const zoomed=zoomMapCamera(initial,size,1.4,anchor)
 expect(mapImagePoint(zoomed,anchor).x).toBeCloseTo(point.x)
 expect(mapImagePoint(zoomed,anchor).y).toBeCloseTo(point.y)
 expect(zoomMapCamera(initial,size,1000).scale).toBeCloseTo(minimumMapScale(size)*8)
 expect(zoomMapCamera(initial,size,.0001)).toEqual(globalMapCamera(size))
 const clamped=clampMapCamera({...initial,x:99999,y:-99999},size)
 expect(clamped.x).toBe(0)
 expect(clamped.y).toBeCloseTo(size.height-politicalMap.height*initial.scale)
})

it('redimensiona mantendo o zoom relativo e o centro quando a geometria permite',()=>{
 const before={width:390,height:500},after={width:780,height:1000}
 const initial=zoomMapCamera(globalMapCamera(before),before,3)
 const center=mapImagePoint(initial,{x:195,y:250})
 const resized=resizeMapCamera(initial,before,after)
 expect(resized.scale/minimumMapScale(after)).toBeCloseTo(3)
 expect(mapImagePoint(resized,{x:390,y:500})).toEqual(center)
})

it('diferencia toque, arrasto, pinça, cancelamento e ponteiro desconhecido',()=>{
 const gesture=new MapPointerGesture(),size={width:390,height:500}
 const initial=zoomMapCamera(globalMapCamera(size),size,3)
 gesture.start(1,{x:100,y:100})
 expect(gesture.move(1,{x:103,y:103},initial,size)).toBe(initial)
 expect(gesture.end(1)).toBe(true)
 gesture.start(1,{x:100,y:100})
 const panned=gesture.move(1,{x:130,y:100},initial,size)
 expect(panned.x).toBeCloseTo(initial.x+30)
 expect(gesture.end(1)).toBe(false)
 gesture.start(1,{x:100,y:200});gesture.start(2,{x:200,y:200})
 const pinched=gesture.move(2,{x:260,y:200},initial,size)
 expect(pinched.scale).toBeGreaterThan(initial.scale)
 expect(gesture.end(2)).toBe(false)
 expect(gesture.end(1)).toBe(false)
 expect(gesture.move(99,{x:0,y:0},initial,size)).toBe(initial)
 gesture.start(1,{x:100,y:100});gesture.cancel()
 expect(gesture.active).toBe(false);expect(gesture.end(1)).toBe(false)
})
