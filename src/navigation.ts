import {perimeter, rooms} from './rooms'

// Wall and door-leaf collision runs (both directions). Heights in the model
// are independent of the footprint, so cutaway walls remain solid when walking.
const segments = [
  [141,858,141,1056],[289,329,289,767],[289,484,344,484],[398,484,549,484],
  [481,421,481,484],[361,759,754,759],[360,840,360,928],[360,994,360,1056],
  [379,846,379,922],[379,846,468,846],[522,846,558,846],[462,846,462,1056],
  [558,833,558,1056],[558,759,558,771],[369,848,369,923],[16,994,141,994],
  [299,759,299,697],[395,484,416,439],[470,846,470,898],[558,770,618,770],
  [360,995,360,1051],[295,411,356,411],[509,996,551,996],
  ...perimeter.map(([x,y],i)=>[x,y,...perimeter[(i+1)%perimeter.length]])
]
const furniture = [
  // Media console, three- and two-seat sofas and coffee table
  [23,301,57,449],[210,292,277,456],[125,468,251,534],[111,341,175,405],
  [60,631,180,760],
  [148,889,205,1046],[196,999,351,1046],[385,851,446,911],[400,998,451,1048],
  [296,496,339,606],[441,586,565,750],[576,713,614,751],
  [631,767,737,811],[565,891,639,1046],[642,970,794,1044],
  [296,420,333,476],[427,429,481,464],[516,874,554,924],[501,940,554,974]
]
// Clearance around the planters and freestanding lanterns.
const pots=[
  [63,209,32],[211,277,20],[250,687,21],[644,686,29],[421,724,18],
  [751,901,25],[63,262,22],[697,827,23],[267,525,22]
]
export function walkable(x:number, y:number) {
  if(pots.some(([u,v,r])=>(x-u)**2+(y-v)**2<r*r))return false
  if(furniture.some(([l,t,r,b])=>x>l-7 && x<r+7 && y>t-7 && y<b+7))return false
  for(const [u,v,X,Y] of segments){
    const dx=X-u,dy=Y-v
    const t=Math.max(0, Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy)))
    if((x-u-t*dx)**2+(y-v-t*dy)**2<13**2)return false
  }
  return true
}
const paths=rooms.map(r=>new Path2D(r.path))
const ctx=document.createElement('canvas').getContext('2d')!
export function roomAt(x:number,y:number) {
  return rooms[paths.findIndex(p=>ctx.isPointInPath(p,x,y))]
}
