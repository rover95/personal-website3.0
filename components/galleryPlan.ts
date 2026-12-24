// Metres, projected onto the X/Z plane. Negative Z is north.
// Walls, navigation and the visitor map all use this same plan.
export type AreaId = "entry" | "west" | "alley" | "north" | "market" | "east" | "arcade" | "sunset";
export type GalleryTheme = "entry" | "landscape" | "alley" | "city" | "market" | "night" | "arcade" | "sunset";
export type Rect = {x0:number;x1:number;z0:number;z1:number};
export type GalleryRoom = Rect & {id:AreaId;label:string;en:string;height:number;theme:GalleryTheme};
export type GalleryPortal = {axis:"x"|"z";at:number;from:number;to:number;height:number;a:AreaId;b:AreaId};
export type GalleryWall = {axis:"x"|"z";at:number;from:number;to:number;height:number;theme:GalleryTheme;partition?:boolean};
export type GalleryObstacle = Rect & {kind:"bench"|"garden"};
export type PlanPoint = {x:number;z:number};

export const wallThickness=.18;
// The decagon shares its north face with the long gallery. All offsets here
// are measured from the apothem, so the prints stay flush with angled walls.
export const sunset = { z: 37.1, radius: 12.5, height: 7.4, sides: 10 };
export const facetWidth = 2 * sunset.radius * Math.tan(Math.PI / sunset.sides);
export const facets = Array.from({length:sunset.sides}, (_,i)=>{
  const yaw = i * 2 * Math.PI / sunset.sides;
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  const x = -nx * sunset.radius, z = sunset.z - nz * sunset.radius;
  return { x, z, yaw, nx, nz, corner: {x:x+nz*facetWidth/2, z:z-nx*facetWidth/2} };
});
export const arcadeBays = [-21,-16,-11,-6,6,11,16];
export const galleryRooms: GalleryRoom[] = [
  {id:"entry",label:"序厅",en:"Introduction",x0:-9.4,x1:9.4,z0:-8,z1:11,height:8,theme:"entry"},
  {id:"west",label:"山野",en:"Landscapes",x0:-32.4,x1:-9.4,z0:-8,z1:14.5,height:6.9,theme:"landscape"},
  {id:"alley",label:"街巷",en:"Old Streets",x0:-24.8,x1:-10,z0:-25.8,z1:-8,height:4.65,theme:"alley"},
  {id:"north",label:"城中",en:"In the City",x0:-10,x1:10,z0:-30,z1:-8,height:7.5,theme:"city"},
  {id:"market",label:"夜街",en:"After Dark",x0:10,x1:25.8,z0:-24.8,z1:-8,height:4.55,theme:"market"},
  {id:"east",label:"光影",en:"Light and Shadow",x0:9.4,x1:32.4,z0:-8,z1:16.5,height:6.8,theme:"night"},
  {id:"arcade",label:"回廊",en:"Arcade",x0:-23.5,x1:19,z0:18,z1:24.6,height:5.6,theme:"arcade"},
  {id:"sunset",label:"夕阳",en:"Afterglow",x0:-13.2,x1:13.2,z0:24.6,z1:49.6,height:sunset.height,theme:"sunset"},
];
const arcade = galleryRooms.find(r=>r.id==="arcade")!;
export const rectangularRooms:GalleryRoom[] = [
  ...galleryRooms.filter(r=>r.id!=="sunset"),
  {...arcade,x0:-3.3,x1:3.3,z0:11,z1:18},
  {...arcade,x0:-23.5,x1:-20.3,z0:14.5,z1:18},
  {...arcade,x0:16,x1:19,z0:16.5,z1:18},
];
export const galleryPortals: GalleryPortal[] = [
  {axis:"x",at:-9.4,from:-6.4,to:-1.25,height:4.9,a:"entry",b:"west"},
  {axis:"x",at:9.4,from:-6.4,to:-1.25,height:4.9,a:"entry",b:"east"},
  {axis:"z",at:-8,from:6.2,to:8.82,height:5.1,a:"entry",b:"north"},
  {axis:"z",at:-8,from:-18.2,to:-13.8,height:3.55,a:"west",b:"alley"},
  {axis:"x",at:-10,from:-18.7,to:-14.4,height:3.55,a:"alley",b:"north"},
  {axis:"x",at:10,from:-18.7,to:-14.4,height:3.55,a:"north",b:"market"},
  {axis:"z",at:-8,from:13.6,to:18.2,height:3.55,a:"east",b:"market"},
  {axis:"z",at:11,from:-3.3,to:3.3,height:5.6,a:"entry",b:"arcade"},
  {axis:"z",at:14.5,from:-23.5,to:-20.3,height:3.65,a:"west",b:"arcade"},
  {axis:"z",at:16.5,from:16,to:19,height:3.65,a:"east",b:"arcade"},
  ...[[-23.5,-20.3],[-3.3,3.3],[16,19]].map(([from,to]):GalleryPortal=>
    ({axis:"z",at:18,from,to,height:5.6,a:"arcade",b:"arcade"})),
  {axis:"z",at:24.6,from:-3.3,to:3.3,height:5.6,a:"arcade",b:"sunset"},
];
export const galleryObstacles: GalleryObstacle[] = [
  {x0:-6.1,x1:-2.25,z0:-2.15,z1:-1.4,kind:"bench"},
  {x0:6.8,x1:8.64,z0:6.6,z1:9.8,kind:"garden"},
  {x0:-24,x1:-19.8,z0:7.8,z1:8.56,kind:"bench"},
  {x0:-15.9,x1:-12.9,z0:-12.7,z1:-12,kind:"bench"},
  {x0:1.1,x1:5.3,z0:-20.9,z1:-20.12,kind:"bench"},
  {x0:-8.6,x1:-5.5,z0:-11.8,z1:-9.5,kind:"garden"},
  {x0:13.8,x1:16.8,z0:-18.35,z1:-17.66,kind:"bench"},
  {x0:21.35,x1:25.85,z0:9.1,z1:9.88,kind:"bench"},
];

// Freestanding walls split the long sightlines without closing the two loops.
const displayWalls: GalleryWall[] = [
  {axis:"z",at:1,from:-25.7,to:-17.6,height:4.7,theme:"landscape"},
  {axis:"x",at:18.6,from:-1.4,to:6.2,height:4.05,theme:"night"},
];

export const galleryWalls:GalleryWall[]=(()=>{
  const edges=rectangularRooms.flatMap(r=>([
    {axis:"x" as const,at:r.x0,from:r.z0,to:r.z1,room:r},
    {axis:"x" as const,at:r.x1,from:r.z0,to:r.z1,room:r},
    {axis:"z" as const,at:r.z0,from:r.x0,to:r.x1,room:r},
    {axis:"z" as const,at:r.z1,from:r.x0,to:r.x1,room:r},
  ]));
  const walls:GalleryWall[]=[...displayWalls];
  for(const [axis,at] of Array.from(new Map(edges.map(e=>[e.axis+":"+e.at,[e.axis,e.at] as const])).values())){
    const group=edges.filter(e=>e.axis===axis&&e.at===at);
    const openings=galleryPortals.filter(p=>p.axis===axis&&p.at===at);
    const stops=Array.from(new Set([...group,...openings].flatMap(e=>[e.from,e.to]))).sort((a,b)=>a-b);
    for(let i=0;i<stops.length-1;i++){
      const from=stops[i],to=stops[i+1],mid=(from+to)/2;
      const roomEdges=group.filter(e=>mid>=e.from&&mid<=e.to).sort((a,b)=>b.room.height-a.room.height);
      if(!roomEdges.length||openings.some(p=>mid>=p.from&&mid<=p.to))continue;
      const room=roomEdges[0].room;
      walls.push({axis,at,from,to,height:room.height,theme:room.theme,partition:roomEdges.length>1});
    }
  }
  return walls;
})();

export const planBounds={x0:-33.5,x1:33.5,z0:-31,z1:50.6};
export const walkRadius=.31;
const roundRoom=galleryRooms.find(r=>r.id==="sunset")!;
function insideSunset(x:number,z:number,clearance:number){
  return facets.every(({nx,nz},i)=>
    x*nx+(z-sunset.z)*nz >= -sunset.radius + (i===0 ? 0 : clearance) - 1e-6);
}
export function findGalleryRoom(x:number,z:number){
  if(z>roundRoom.z0)return insideSunset(x,z,0)?roundRoom:undefined;
  return rectangularRooms.find(r=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1);
}
const overlaps=(x:number,z:number,r:Rect,radius:number)=>
  x>r.x0-radius&&x<r.x1+radius&&z>r.z0-radius&&z<r.z1+radius;
export function walkable(x:number,z:number){
  const room=findGalleryRoom(x,z);
  if(!room)return false;
  if(room.id==="sunset"&&!insideSunset(x,z,walkRadius+wallThickness/2))return false;
  if(galleryObstacles.some(o=>overlaps(x,z,o,walkRadius)))return false;
  return !galleryWalls.some(w=>{
    const t=wallThickness/2+walkRadius;
    return w.axis==="x"?Math.abs(x-w.at)<t&&z>w.from-walkRadius&&z<w.to+walkRadius:
      Math.abs(z-w.at)<t&&x>w.from-walkRadius&&x<w.to+walkRadius;
  });
}

export function clearSegment(a:PlanPoint,b:PlanPoint){
  const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.2));
  for(let i=0;i<=n;i++)if(!walkable(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
  return true;
}

const distance=(a:PlanPoint,b:PlanPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
// Visibility graph, with real portals and furniture-clearance corners (not
// teleport links). Room centers help join wide and narrow parts of the plan.
const anchors:PlanPoint[]=[
  ...[-21.9,0,17.5].map(x=>({x,z:21.3})),
  ...galleryRooms.map(r=>({x:(r.x0+r.x1)/2,z:(r.z0+r.z1)/2})),
  ...galleryPortals.flatMap(p=>{
    const mid=(p.from+p.to)/2;
    return p.axis==="x"?[{x:p.at-.58,z:mid},{x:p.at+.58,z:mid}]:[{x:mid,z:p.at-.58},{x:mid,z:p.at+.58}];
  }),
  ...displayWalls.flatMap(w=>[w.from-.6,w.to+.6].flatMap(end=>
    [w.at-.6,w.at+.6].map(side=>w.axis==="x"?{x:side,z:end}:{x:end,z:side}))),
  ...galleryObstacles.flatMap(o=>[o.x0-.54,o.x1+.54].flatMap(x=>[o.z0-.54,o.z1+.54].map(z=>({x,z})))),
].filter(p=>walkable(p.x,p.z));
const links=anchors.map((a,i)=>anchors.map((b,j)=>i!==j&&clearSegment(a,b)?distance(a,b):Infinity));
export function museumRoute(from:PlanPoint,to:PlanPoint):PlanPoint[] {
  if(clearSegment(from,to))return [to];
  const nodes=[...anchors,from,to],start=anchors.length,finish=start+1;
  const cost=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),done=nodes.map(()=>false);
  cost[start]=0;
  while(true){
    let k=-1;
    for(let i=0;i<nodes.length;i++)if(!done[i]&&Number.isFinite(cost[i])&&(k<0||cost[i]<cost[k]))k=i;
    if(k<0)return [];
    if(k===finish)break;
    done[k]=true;
    for(let j=0;j<nodes.length;j++){
      if(done[j]||j===k)continue;
      const a=nodes[k],b=nodes[j];
      const d=k<start&&j<start?links[k][j]:clearSegment(a,b)?distance(a,b):Infinity;
      if(cost[k]+d<cost[j]){cost[j]=cost[k]+d;prev[j]=k;}
    }
  }
  const result:PlanPoint[]=[];
  for(let i=finish;i!==start;i=prev[i])result.unshift(nodes[i]);
  return result;
}
