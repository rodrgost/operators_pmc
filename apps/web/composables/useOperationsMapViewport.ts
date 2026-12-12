import {computed,onBeforeUnmount,onMounted,ref,watch,type Ref} from 'vue'
import {mapCountries,mapCountryAt,politicalMap} from '../utils/operationsMap'
import {MapPointerGesture,clampMapCamera,focusMapCamera,globalMapCamera,mapImagePoint,minimumMapScale,resizeMapCamera,zoomMapCamera,type MapCamera,type MapSize} from '../utils/operationsMapViewport'

export function useOperationsMapViewport(element:Ref<HTMLElement|null>,options:{disabled:()=>boolean;selectedCountryId:()=>string|undefined;select:(id:string)=>void}) {
 const size=ref<MapSize>({width:1,height:1}),camera=ref<MapCamera>(globalMapCamera(size.value))
 const dragging=ref(false),animated=ref(false)
 const gesture=new MapPointerGesture()
 let observer:ResizeObserver|undefined,mode:'global'|'country'|'manual'=options.selectedCountryId()?'country':'global'
 const zoom=computed(()=>camera.value.scale/minimumMapScale(size.value))
 const transform=computed(()=>`translate(${camera.value.x}px,${camera.value.y}px) scale(${camera.value.scale})`)
 function globalView(){cancel();mode='global';animated.value=true;camera.value=globalMapCamera(size.value)}
 function focusCountry(id:string){
  const country=mapCountries.find(country=>country.id===id)
  if(!country)return globalView()
  cancel();mode='country';animated.value=true;camera.value=focusMapCamera(country.focusBounds,size.value)
 }
 function zoomBy(factor:number){if(options.disabled())return;cancel();mode='manual';animated.value=true;camera.value=zoomMapCamera(camera.value,size.value,factor)}
 function panBy(x:number,y:number){if(options.disabled())return;cancel();mode='manual';animated.value=false;camera.value=clampMapCamera({...camera.value,x:camera.value.x+x,y:camera.value.y+y},size.value)}
 function lostCapture(event:PointerEvent){if(gesture.has(event.pointerId))cancel()}
 function cancel(){gesture.cancel();dragging.value=false}
 function position(event:PointerEvent){const rect=element.value!.getBoundingClientRect();return {x:event.clientX-rect.left,y:event.clientY-rect.top}}
 function pointerDown(event:PointerEvent){
  if(options.disabled()||event.button!==0||event.target instanceof Element&&event.target.closest('button,select,a'))return
  event.preventDefault();animated.value=false
  // Freeze a running transition at its displayed transform before dragging.
  const canvas=element.value?.querySelector<HTMLElement>('.map-canvas')
  if(canvas){const matrix=new DOMMatrixReadOnly(getComputedStyle(canvas).transform);if(matrix.a>0)camera.value={x:matrix.e,y:matrix.f,scale:matrix.a}}
  element.value?.setPointerCapture(event.pointerId)
  gesture.start(event.pointerId,position(event));dragging.value=true
 }
 function pointerMove(event:PointerEvent){
  if(!gesture.active||options.disabled())return
  const next=gesture.move(event.pointerId,position(event),camera.value,size.value)
  if(next!==camera.value){mode='manual';camera.value=next}
 }
 function pointerUp(event:PointerEvent){
  if(!gesture.active)return
  pointerMove(event)
  const tap=gesture.end(event.pointerId)
  if(element.value?.hasPointerCapture(event.pointerId))element.value.releasePointerCapture(event.pointerId)
  dragging.value=gesture.active
  if(tap&&!options.disabled()){
   const image=mapImagePoint(camera.value,position(event))
   const country=mapCountryAt({x:image.x/politicalMap.width*100,y:image.y/politicalMap.height*100})
   if(country)options.select(country.id)
  }
 }
 function wheel(event:WheelEvent){
  if(!(event.ctrlKey||event.metaKey)||options.disabled())return
  event.preventDefault();animated.value=false;mode='manual'
  const rect=element.value!.getBoundingClientRect()
  camera.value=zoomMapCamera(camera.value,size.value,Math.exp(-event.deltaY*.005),{x:event.clientX-rect.left,y:event.clientY-rect.top})
 }
 function resize(width:number,height:number){
  if(width<=0||height<=0)return
  const before=size.value,after={width,height}
  cancel();animated.value=false;size.value=after
  if(mode==='country'&&options.selectedCountryId()){
   const country=mapCountries.find(country=>country.id===options.selectedCountryId())
   camera.value=country?focusMapCamera(country.focusBounds,after):globalMapCamera(after)
  }else camera.value=mode==='manual'?resizeMapCamera(camera.value,before,after):globalMapCamera(after)
 }
 onMounted(()=>{
  observer=new ResizeObserver(entries=>{const rect=entries[0]?.contentRect;if(rect)resize(rect.width,rect.height)})
  if(element.value)observer.observe(element.value)
 })
 watch(options.selectedCountryId,id=>id?focusCountry(id):globalView())
 watch(options.disabled,disabled=>{if(disabled)cancel()})
 onBeforeUnmount(()=>{observer?.disconnect();cancel()})
 return {camera,zoom,transform,dragging,animated,globalView,focusCountry,zoomBy,panBy,lostCapture,cancel,pointerDown,pointerMove,pointerUp,wheel}
}
