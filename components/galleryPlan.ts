// Metres, projected onto the X/Z plane. Negative Z is north.
// Walls, navigation and the visitor map all use this same plan.
export type AreaId = "entry" | "atrium" | "west" | "east" | "north" | "westLink" | "eastLink" | "axisLink";
export type GalleryTheme = "entry" | "atrium" | "forest" | "travel" | "dusk" | "link";
export type Rect = {x0:number;x1:number;z0:number;z1:number};
export type GalleryRoom = Rect & {id:AreaId;label:string;en:string;code:string;height:number;theme:GalleryTheme};
export type GalleryPortal = {axis:"x"|"z";at:number;from:number;to:number;height:number;a:AreaId;b:AreaId};
export type GalleryWall = {axis:"x"|"z";at:number;from:number;to:number;height:number;theme:GalleryTheme;partition?:boolean};
export type GalleryObstacle = Rect & {kind:"bench"|"garden"};
export type PlanPoint = {x:number;z:number};

export const wallThickness=.18;
export const galleryRooms: GalleryRoom[] = [
  {id:"entry",label:"序厅",en:"Vestibule",code:"00",x0:-3,x1:3,z0:5,z1:11,height:3.05,theme:"entry"},
  {id:"atrium",label:"天光中庭",en:"Light Court",code:"00",x0:-4.6,x1:4.6,z0:-6,z1:5,height:6.3,theme:"atrium"},
  {id:"west",label:"林间",en:"Among Trees",code:"01",x0:-14,x1:-4.6,z0:-5,z1:6,height:4.3,theme:"forest"},
  {id:"east",label:"行旅",en:"Wanderings",code:"02",x0:4.6,x1:15,z0:-5,z1:6,height:4.75,theme:"travel"},
  {id:"north",label:"暮色",en:"Afterlight",code:"03",x0:-8.4,x1:8.4,z0:-17,z1:-8.5,height:4.15,theme:"dusk"},
  {id:"westLink",label:"西回廊",en:"West Passage",code:"",x0:-8.2,x1:-5.1,z0:-8.5,z1:-5,height:2.95,theme:"link"},
  {id:"eastLink",label:"东回廊",en:"East Passage",code:"",x0:5.1,x1:8.2,z0:-8.5,z1:-5,height:2.95,theme:"link"},
  {id:"axisLink",label:"光廊",en:"Light Passage",code:"",x0:-2.25,x1:2.25,z0:-8.5,z1:-6,height:3.22,theme:"link"},
];
export const galleryPortals: GalleryPortal[]=[
  {axis:"z",at:5,from:-2.3,to:2.3,height:2.72,a:"entry",b:"atrium"},
  {axis:"x",at:-4.6,from:-1.8,to:1.1,height:3.32,a:"atrium",b:"west"},
  {axis:"x",at:4.6,from:-2.9,to:.35,height:3.6,a:"atrium",b:"east"},
  {axis:"z",at:-6,from:-2.18,to:2.18,height:3.15,a:"atrium",b:"axisLink"},
  {axis:"z",at:-8.5,from:-2.18,to:2.18,height:3.14,a:"axisLink",b:"north"},
  {axis:"z",at:-5,from:-7.96,to:-5.33,height:2.65,a:"west",b:"westLink"},
  {axis:"z",at:-8.5,from:-7.86,to:-5.35,height:2.65,a:"westLink",b:"north"},
  {axis:"z",at:-5,from:5.35,to:7.95,height:2.65,a:"east",b:"eastLink"},
  {axis:"z",at:-8.5,from:5.6,to:8.0,height:2.65,a:"eastLink",b:"north"},
];
export const galleryObstacles: GalleryObstacle[]=[
  {x0:2.27,x1:3.8,z0:-4.85,z1:-1.6,kind:"garden"},
  {x0:-11.2,x1:-9.1,z0:-1.35,z1:-.72,kind:"bench"},
  {x0:9.4,x1:11.8,z0:.25,z1:.93,kind:"bench"},
  {x0:-2.1,x1:2.1,z0:-11.78,z1:-11.15,kind:"bench"},
];

export const galleryWalls:GalleryWall[]=(()=>{
  const edges=galleryRooms.flatMap(r=>([
    {axis:"x" as const,at:r.x0,from:r.z0,to:r.z1,room:r},
    {axis:"x" as const,at:r.x1,from:r.z0,to:r.z1,room:r},
    {axis:"z" as const,at:r.z0,from:r.x0,to:r.x1,room:r},
    {axis:"z" as const,at:r.z1,from:r.x0,to:r.x1,room:r},
  ]));
  const walls:GalleryWall[]=[];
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

export const planBounds={x0:-14.5,x1:15.5,z0:-17.5,z1:11.5};
export const walkRadius=.31;
export function findGalleryRoom(x:number,z:number){
  return galleryRooms.find(r=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1);
}
const overlaps=(x:number,z:number,r:Rect,radius:number)=>
  x>r.x0-radius&&x<r.x1+radius&&z>r.z0-radius&&z<r.z1+radius;
export function walkable(x:number,z:number){
  if(!findGalleryRoom(x,z))return false;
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
  ...galleryRooms.map(r=>({x:(r.x0+r.x1)/2,z:(r.z0+r.z1)/2})),
  ...galleryPortals.flatMap(p=>{
    const mid=(p.from+p.to)/2;
    return p.axis==="x"?[{x:p.at-.58,z:mid},{x:p.at+.58,z:mid}]:[{x:mid,z:p.at-.58},{x:mid,z:p.at+.58}];
  }),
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
