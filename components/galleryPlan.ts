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
  {id:"entry",label:"序厅",en:"Overture",code:"00",x0:-6.8,x1:6.8,z0:4,z1:20,height:6.6,theme:"entry"},
  {id:"atrium",label:"天光中庭",en:"Light Court",code:"00",x0:-7,x1:7,z0:-8,z1:4,height:8,theme:"atrium"},
  {id:"west",label:"林间",en:"Among Trees",code:"01",x0:-20,x1:-7,z0:-7,z1:6,height:5.7,theme:"forest"},
  {id:"east",label:"行旅",en:"Wanderings",code:"02",x0:7,x1:20,z0:-7,z1:6,height:6.1,theme:"travel"},
  {id:"north",label:"暮色",en:"Afterlight",code:"03",x0:-13,x1:13,z0:-23,z1:-11,height:6.2,theme:"dusk"},
  {id:"westLink",label:"西回廊",en:"West Passage",code:"",x0:-12.5,x1:-8.2,z0:-11,z1:-7,height:3.75,theme:"link"},
  {id:"eastLink",label:"东回廊",en:"East Passage",code:"",x0:8.2,x1:12.5,z0:-11,z1:-7,height:3.75,theme:"link"},
  {id:"axisLink",label:"光廊",en:"Light Passage",code:"",x0:-2.6,x1:2.6,z0:-11,z1:-8,height:4.5,theme:"link"},
];
export const galleryPortals: GalleryPortal[]=[
  {axis:"z",at:4,from:-6.28,to:-4.25,height:3.95,a:"entry",b:"atrium"},
  {axis:"z",at:4,from:4.25,to:6.28,height:3.95,a:"entry",b:"atrium"},
  {axis:"x",at:-7,from:-3.8,to:.4,height:4.2,a:"atrium",b:"west"},
  {axis:"x",at:7,from:-3.8,to:.4,height:4.2,a:"atrium",b:"east"},
  {axis:"z",at:-8,from:-2.46,to:2.46,height:4.3,a:"atrium",b:"axisLink"},
  {axis:"z",at:-11,from:-2.46,to:2.46,height:4.3,a:"axisLink",b:"north"},
  {axis:"z",at:-7,from:-12.3,to:-8.4,height:3.55,a:"west",b:"westLink"},
  {axis:"z",at:-11,from:-12.3,to:-8.4,height:3.55,a:"westLink",b:"north"},
  {axis:"z",at:-7,from:8.4,to:12.3,height:3.55,a:"east",b:"eastLink"},
  {axis:"z",at:-11,from:8.4,to:12.3,height:3.55,a:"eastLink",b:"north"},
];
export const galleryObstacles: GalleryObstacle[]=[
  {x0:-1.71,x1:1.71,z0:10,z1:10.76,kind:"bench"},
  {x0:3.55,x1:5.76,z0:-6.85,z1:-4.8,kind:"garden"},
  {x0:-14.7,x1:-11.4,z0:.82,z1:1.56,kind:"bench"},
  {x0:12.2,x1:15.6,z0:.35,z1:1.08,kind:"bench"},
  {x0:-2.2,x1:2.2,z0:-17.1,z1:-16.3,kind:"bench"},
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

export const planBounds={x0:-20.7,x1:20.7,z0:-23.7,z1:20.7};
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
