/** All geometry uses percentages of the complete image, never viewport pixels. */
export type MapPoint = {x:number;y:number}
export type MapBounds = MapPoint & {width:number;height:number}
export type MapCountry = {
 id:string;label:string;hitAreas:MapBounds[];focusBounds:MapBounds;markerAnchor:MapPoint
}

export const politicalMap = {
 src:'/images/asterra-political-map-v3.webp',
 width:1536,
 height:1152,
}

// Relative touch areas for the 1536×1152 horizontal map; the eastern countries
// are separated by X rather than the vertical boundary used by the prior asset.
export const mapCountries:MapCountry[] = [
 {id:'arken',label:'Arken',hitAreas:[{x:0,y:20,width:14,height:18}],
  focusBounds:{x:0,y:19,width:15,height:24},markerAnchor:{x:8.5,y:35.5}},
 {id:'solmar',label:'Solmar',hitAreas:[{x:33,y:20,width:18,height:25}],
  focusBounds:{x:32,y:19,width:20,height:27},markerAnchor:{x:41,y:36}},
 {id:'valdoria',label:'Valdoria',hitAreas:[{x:63,y:17,width:22,height:21}],
  focusBounds:{x:62,y:16,width:24,height:24},markerAnchor:{x:74,y:30}},
 {id:'karsen',label:'Karsen',hitAreas:[{x:14,y:55,width:55,height:34}],
  focusBounds:{x:13,y:54,width:57,height:36},markerAnchor:{x:38,y:79}},
 {id:'norvik',label:'Norvik',hitAreas:[{x:70,y:58,width:27,height:33}],
  focusBounds:{x:69,y:57,width:29,height:35},markerAnchor:{x:82,y:75.5}},
]

export function mapPointToPixels(point:MapPoint):MapPoint {
 return {x:point.x*politicalMap.width/100,y:point.y*politicalMap.height/100}
}
export function mapBoundsToPixels(bounds:MapBounds):MapBounds {
 return {...mapPointToPixels(bounds),width:bounds.width*politicalMap.width/100,height:bounds.height*politicalMap.height/100}
}
/** Half-open edges make shared boundaries deterministic. Empty space selects nothing. */
export function mapCountryAt(point:MapPoint):MapCountry|undefined {
 return mapCountries.find(country=>country.hitAreas.some(area=>
  point.x>=area.x&&point.x<area.x+area.width&&point.y>=area.y&&point.y<area.y+area.height))
}
