// Floor coordinates in metres. Outlines run clockwise on the visitor map (+Z down).
export type AreaId = "entry" | "west" | "city" | "people" | "arcade" | "sunset";
export type PlanPoint = {x:number;z:number};
export type XY = [number,number];
export type GalleryRoom = {
  id:AreaId; label:string; en:string; center:XY; height:number;
  outline:XY[]; color:string; floor:string; glass:number[]; light:XY;
};
export type Wall = {
  room:AreaId; a:XY; b:XY; length:number; yaw:number; nx:number; nz:number;
  height:number; kind:"solid"|"glass"|"screen"; key:string;
};
export type Opening = Wall & {to:AreaId};
export const wallThickness=.22;
export const walkRadius=.34;
export const benchHeight=.494;
export const planBounds={x0:-55,x1:60,z0:-43,z1:59};
const point=([x,z]:XY):PlanPoint=>({x,z});
export const galleryRooms:GalleryRoom[]=[
  {id:"entry",label:"序厅",en:"Prelude",height:8.8,center:[0,-4],light:[5,2],
    color:"#434a50",floor:"#686560",glass:[],
    outline:[[-14,-7],[-5,-15],[14,-12],[17,-2],[9,8],[-5,10],[-14,3]]},
  {id:"west",label:"山野",en:"Landscapes",height:7.6,center:[-32,-10],light:[-29,-12],
    color:"#dad6c8",floor:"#bdb4a1",glass:[4],
    outline:[[-14,-7],[-14,3],[-26,12],[-42,6],[-40,-5],[-51,-10],[-46,-27],[-31,-34],[-21,-27],[-23,-15],[-14,-15]]},
  {id:"city",label:"城中",en:"City Light",height:6.6,center:[-7,-24],light:[-6,-26],
    color:"#9a7861",floor:"#928476",glass:[7],
    outline:[[-5,-15],[-14,-7],[-14,-15],[-23,-15],[-21,-27],[-9,-36],[7,-33],[11,-22]]},
  {id:"people",label:"人物",en:"People",height:6.5,center:[34,-7],light:[30,-11],
    color:"#d3c3af",floor:"#ab9681",glass:[3,7,10],
    outline:[[17,-2],[14,-12],[20,-20],[16,-30],[30,-39],[46,-32],[42,-20],[56,-13],[53,3],[41,7],[42,18],[28,23],[22,13],[9,8]]},
  {id:"arcade",label:"回廊",en:"Promenade",height:5.2,center:[-1,14],light:[-15,16],
    color:"#dac4a0",floor:"#caba9c",glass:[8,9],
    outline:[[-5,10],[9,8],[22,13],[28,23],[18,21],[11,16],[-3,18],[-14,26],[-23,23],[-30,15],[-26,12],[-14,3]]},
  {id:"sunset",label:"夕阳",en:"Afterglow",height:8.2,center:[-2,28],light:[-14,35],
    color:"#b79a83",floor:"#ad9580",glass:[4,7,9,12],
    outline:[[-14,26],[-3,18],[11,16],[18,21],[28,23],[38,32],[36,47],[20,51],[14,42],[1,43],[-10,55],[-32,51],[-38,35],[-26,28],[-23,23]]},
];
export const roomFor=(id:AreaId)=>galleryRooms.find(room=>room.id===id)!;

// A doorway is defined once. The reversed edge on the other side inherits it.
const doors:[AreaId,number,AreaId,number][]=[
  ["entry",0,"city",4.4],["entry",2,"people",5.5],["entry",4,"arcade",6.4],
  ["entry",6,"west",4.8],["west",1,"arcade",4.5],["west",8,"city",4],
  ["people",12,"arcade",4.8],["sunset",0,"arcade",4.7],["sunset",3,"arcade",5],
];
function wall(room:AreaId,key:string,a:XY,b:XY,height:number,kind:Wall["kind"]="solid"):Wall{
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
  return {room,key,a,b,height,kind,length,yaw:Math.atan2(-dz,dx),nx:-dz/length,nz:dx/length};
}
export function at(w:Wall,t=.5,inset=0):XY {
  return [w.a[0]+(w.b[0]-w.a[0])*t+w.nx*inset,w.a[1]+(w.b[1]-w.a[1])*t+w.nz*inset];
}
export const galleryPortals:Opening[]=[];
export const galleryWalls:Wall[]=[];
const endpoints=(r:GalleryRoom,i:number):[XY,XY]=>[r.outline[i],r.outline[(i+1)%r.outline.length]];
for(const [id,i,to,width] of doors){
  const [a,b]=endpoints(roomFor(id),i);
  const edge=wall(id,id+i,a,b,4.4);
  const d=width/(2*edge.length);
  galleryPortals.push({...wall(id,edge.key,at(edge,.5-d),at(edge,.5+d),4.4),to});
}
for(const r of galleryRooms){
  r.outline.forEach((_,i)=>{
    const [a,b]=endpoints(r,i),key=r.id+i;
    const door=doors.find(([id,k,to])=>{
      const [start,end]=endpoints(roomFor(id),k);
      return (id===r.id&&i===k)||(to===r.id&&String(a)===String(end)&&String(b)===String(start));
    });
    const edge=wall(r.id,key,a,b,r.height,r.glass.includes(i)?"glass":"solid");
    if(!door){galleryWalls.push(edge);return}
    const d=door[3]/(2*edge.length);
    galleryWalls.push(wall(r.id,key+"a",a,at(edge,.5-d),r.height),wall(r.id,key+"b",at(edge,.5+d),b,r.height));
  });
}

// Staggered partitions make shorter sightlines within a single open room.
const screens:[AreaId,string,XY,XY,number][]=[
  ["west","ridge",[-36,-16],[-24,-12],5.1],
  ["west","mist",[-29,-2],[-35,3],4.1],
  ["people","portraits",[21,-6],[30,-9],4.55],
  ["people","studio",[34,2],[25,5],4.35],
  ["people","lane",[41,-6],[39,-16],4.2],
  ["people","street",[30,-16],[24,-22],3.9],
  ["people","distance",[27,-28],[36,-25],4.3],
  ["sunset","ember",[7,31],[-6.5,35],6.95],
  ["sunset","dusk",[17,28],[13,36],5.25],
  ["sunset","reeds",[-20,43],[-15,33],5.45],
];
for(const [room,key,a,b,h] of screens)galleryWalls.push(wall(room,key,a,b,h,"screen"));
export const wallFor=(key:string)=>galleryWalls.find(w=>w.key===key)!;
export type Furniture={x:number;z:number;yaw:number;width:number;depth:number;kind:"bench"|"tree"};
export const galleryObstacles:Furniture[]=[
  {x:6,z:1,yaw:-.32,width:4.1,depth:.8,kind:"bench"},
  {x:-31,z:-9,yaw:-.34,width:3.9,depth:.85,kind:"bench"},
  {x:-39,z:-21,yaw:0,width:3.4,depth:3.4,kind:"tree"},
  {x:-3,z:-24,yaw:-.16,width:3.65,depth:.88,kind:"bench"},
  {x:33,z:-13,yaw:.35,width:3.7,depth:.8,kind:"bench"},
  {x:36,z:9,yaw:0,width:3.4,depth:3.4,kind:"tree"},
  {x:-17,z:20,yaw:0,width:2.4,depth:2.4,kind:"tree"},
  {x:3.5,z:28.4,yaw:.29,width:4.3,depth:.88,kind:"bench"},
  {x:-8.95,z:32.3,yaw:0,width:3.5,depth:3.5,kind:"tree"},
  {x:25,z:38,yaw:.23,width:4.85,depth:.88,kind:"bench"},
  {x:-25,z:44,yaw:-.19,width:3.75,depth:.87,kind:"bench"},
];
export function findGalleryRoom(x:number,z:number){
  return galleryRooms.find(({outline})=>{
    let inside=false;
    for(let i=0,j=outline.length-1;i<outline.length;j=i++){
      const [ax,az]=outline[i],[bx,bz]=outline[j];
      if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
    }
    return inside;
  });
}
function touches(x:number,z:number,w:Wall,margin:number){
  const dx=x-w.a[0],dz=z-w.a[1];
  if(Math.abs(dx*w.nx+dz*w.nz)>margin)return false;
  const t=dx*w.nz-dz*w.nx;
  return t>=-margin&&t<=w.length+margin;
}
export function floorHeight(x:number,z:number) {
  for(const o of galleryObstacles){
    if(o.kind!=="bench")continue;
    const dx=x-o.x,dz=z-o.z,c=Math.cos(o.yaw),s=Math.sin(o.yaw);
    if(Math.abs(dx*c-dz*s)<o.width/2+walkRadius&&Math.abs(dx*s+dz*c)<o.depth/2+walkRadius)return benchHeight;
  }
  return 0;
}
export function walkable(x:number,z:number,lift=0){
  if(!findGalleryRoom(x,z))return false;
  if(galleryWalls.some(w=>touches(x,z,w,walkRadius+wallThickness/2)))return false;
  if(galleryObstacles.some(o=>o.kind==="tree"&&Math.hypot(x-o.x,z-o.z)<o.width/2+walkRadius))return false;
  return lift>=floorHeight(x,z);
}

// A guide may look over a bench, but never through a display wall.
export function sightline(a:PlanPoint,b:PlanPoint){
  return !galleryWalls.some(w=>{
    const da=(a.x-w.a[0])*w.nx+(a.z-w.a[1])*w.nz;
    const db=(b.x-w.a[0])*w.nx+(b.z-w.a[1])*w.nz;
    if(da*db>=0)return false;
    const t=da/(da-db);
    return touches(a.x+t*(b.x-a.x),a.z+t*(b.z-a.z),w,.13);
  });
}
const distance=(a:PlanPoint,b:PlanPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
export function clearSegment(a:PlanPoint,b:PlanPoint){
  const n=Math.max(1,Math.ceil(distance(a,b)/.19));
  for(let i=0;i<=n;i++)if(!walkable(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n))return false;
  return true;
}
const anchors:PlanPoint[]=[
  ...galleryRooms.map(r=>point(r.center)),
  ...galleryPortals.flatMap(p=>[-1,0,1].map(d=>point(at(p,.5,d)))),
  ...galleryWalls.filter(w=>w.kind==="screen").flatMap(w=>[-.85/w.length,1+.85/w.length].flatMap(t=>
    [-.85,.85].map(offset=>point(at(w,t,offset))))),
  ...galleryObstacles.flatMap(o=>[-1,1].flatMap(a=>[-1,1].map(b=>({
    x:o.x+a*(o.width*.5+.91),z:o.z+b*(o.depth*.5+1.15)
  })))),
  ...([[-36,-4],[-32,-25],[-19,-6],[23,-14],[45,-8],[26,10],[36,0],[28,-33],
    [-24,17],[-12,15],[13,13],[19,17],[-26,35],[-5,39],[22,31],[11,39],[32,42]] as XY[]).map(point),
].filter(p=>walkable(p.x,p.z));
// Compute only nearby links and cache them as the user travels.
const links=new Map<number,number>();
export function museumRoute(from:PlanPoint,to:PlanPoint):PlanPoint[] {
  if(clearSegment(from,to))return [to];
  const nodes=[...anchors,from,to],start=anchors.length,finish=start+1;
  const cost=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),done=nodes.map(()=>false);
  cost[start]=0;
  while(true){
    let k=-1;
    for(let i=0;i<nodes.length;i++)if(!done[i]&&Number.isFinite(cost[i])&&(k<0||cost[i]+distance(nodes[i],to)<cost[k]+distance(nodes[k],to)))k=i;
    if(k<0)return [];
    if(k===finish)break;
    done[k]=true;
    for(let j=0;j<nodes.length;j++){
      if(done[j]||j===k)continue;
      const a=nodes[k],b=nodes[j],d=distance(a,b);
      if(d>23||cost[k]+d>=cost[j])continue;
      const key=Math.min(k,j)*nodes.length+Math.max(k,j);
      let weight=links.get(key);
      if(weight===undefined){
        weight=clearSegment(a,b)?d:Infinity;
        if(k<start&&j<start)links.set(key,weight);
      }
      if(cost[k]+weight<cost[j]){cost[j]=cost[k]+weight;prev[j]=k;}
    }
  }
  const path:PlanPoint[]=[];
  for(let i=finish;i!==start;i=prev[i])path.unshift(nodes[i]);
  return path;
}
