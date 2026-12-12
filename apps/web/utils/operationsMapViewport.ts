import {politicalMap,mapBoundsToPixels,type MapBounds,type MapPoint} from './operationsMap.ts'

export type MapSize={width:number;height:number}
export type MapCamera={x:number;y:number;scale:number}
const world=politicalMap
export const maxMapZoom=8
export function minimumMapScale(size:MapSize) {
 return Math.max(.0001,Math.min(size.width/world.width,size.height/world.height))
}
export function clampMapCamera(camera:MapCamera,size:MapSize):MapCamera {
 const min=minimumMapScale(size)
 const scale=Math.max(min,Math.min(camera.scale,min*maxMapZoom))
 const axis=(position:number,viewport:number,extent:number)=>extent<=viewport
  ?(viewport-extent)/2:Math.max(viewport-extent,Math.min(0,position))
 return {scale,x:axis(camera.x,size.width,world.width*scale),y:axis(camera.y,size.height,world.height*scale)}
}
export function globalMapCamera(size:MapSize):MapCamera {
 return clampMapCamera({x:0,y:0,scale:minimumMapScale(size)},size)
}
export function focusMapCamera(bounds:MapBounds,size:MapSize,padding=20):MapCamera {
 const box=mapBoundsToPixels(bounds)
 const scale=Math.min(Math.max(1,size.width-2*padding)/box.width,Math.max(1,size.height-2*padding)/box.height)
 const clampedScale=Math.max(minimumMapScale(size),Math.min(scale,minimumMapScale(size)*maxMapZoom))
 return clampMapCamera({scale:clampedScale,x:size.width/2-(box.x+box.width/2)*clampedScale,
  y:size.height/2-(box.y+box.height/2)*clampedScale},size)
}
export function mapImagePoint(camera:MapCamera,point:MapPoint):MapPoint {
 return {x:(point.x-camera.x)/camera.scale,y:(point.y-camera.y)/camera.scale}
}
export function zoomMapCamera(camera:MapCamera,size:MapSize,factor:number,anchor:MapPoint={x:size.width/2,y:size.height/2}):MapCamera {
 const image=mapImagePoint(camera,anchor)
 const scale=Math.max(minimumMapScale(size),Math.min(camera.scale*factor,minimumMapScale(size)*maxMapZoom))
 return clampMapCamera({scale,x:anchor.x-image.x*scale,y:anchor.y-image.y*scale},size)
}
export function resizeMapCamera(camera:MapCamera,before:MapSize,after:MapSize):MapCamera {
 const center=mapImagePoint(camera,{x:before.width/2,y:before.height/2})
 const scale=camera.scale/minimumMapScale(before)*minimumMapScale(after)
 return clampMapCamera({scale,x:after.width/2-center.x*scale,y:after.height/2-center.y*scale},after)
}

/** Pointer tracking is independent from DOM/capture, so touch and mouse share the same rules. */
export class MapPointerGesture {
 private points=new Map<number,MapPoint>()
 private origin:MapPoint|null=null
 private moved=false
 get active(){return this.points.size>0}
 has(id:number){return this.points.has(id)}
 start(id:number,point:MapPoint) {
  if(!this.active){this.origin=point;this.moved=false}
  this.points.set(id,point)
  if(this.points.size>1)this.moved=true
 }
 move(id:number,point:MapPoint,camera:MapCamera,size:MapSize):MapCamera {
  const previous=this.points.get(id)
  if(!previous)return camera
  if(this.origin&&Math.hypot(point.x-this.origin.x,point.y-this.origin.y)>6)this.moved=true
  const before=[...this.points.values()]
  this.points.set(id,point)
  const after=[...this.points.values()]
  if(after.length===1)return this.moved?clampMapCamera({...camera,x:camera.x+point.x-previous.x,y:camera.y+point.y-previous.y},size):camera
  const center=(p:MapPoint[])=>({x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2})
  const distance=(p:MapPoint[])=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)
  const oldCenter=center(before),newCenter=center(after)
  const zoomed=zoomMapCamera(camera,size,distance(after)/Math.max(1,distance(before)),oldCenter)
  return clampMapCamera({...zoomed,x:zoomed.x+newCenter.x-oldCenter.x,y:zoomed.y+newCenter.y-oldCenter.y},size)
 }
 end(id:number):boolean {
  if(!this.points.has(id))return false
  const tap=this.points.size===1&&!this.moved
  this.points.delete(id)
  if(!this.active)this.origin=null
  return tap
 }
 cancel(){this.points.clear();this.origin=null;this.moved=true}
}
