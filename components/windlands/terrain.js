import * as THREE from 'three';
const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
export function radius(x, z) {
  const a = Math.atan2(z / 46, x / 58);
  return Math.hypot(x / 58, z / 46) / (1 + .075 * Math.sin(a * 3 + .6) + .045 * Math.cos(a * 5 - .3));
}
// Hand-shaped ledges with angular outlines, rather than nested round hills.
const ledges=[
  {height:5.2,edge:1.7,points:[[-47,3],[-43,-12],[-28,-31],[-8,-30],[13,-21],[25,-5],[17,11],[-4,18],[-23,14],[-39,15]]},
  {height:8,edge:1.5,points:[[-36,-9],[-31,-25],[-17,-30],[-2,-23],[8,-11],[2,2],[-12,8],[-25,4],[-34,-1]]},
  {height:10.6,edge:1.3,points:[[-30,-22],[-20,-27],[-10,-22],[-7,-13],[-13,-6],[-25,-7],[-33,-14]]},
  {height:4.4,edge:1.6,points:[[11,23],[30,27],[43,16],[35,4],[19,7],[8,16]]},
];
function signedDistance(x,z,polygon){
  let inside=false,min=Infinity;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [ax,az]=polygon[j],[bx,bz]=polygon[i],dx=bx-ax,dz=bz-az;
    const t=THREE.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    const px=x-ax-t*dx,pz=z-az-t*dz;min=Math.min(min,px*px+pz*pz);
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
  }
  return Math.sqrt(min)*(inside?1:-1);
}
export function baseGround(x,z){
  const land=1-smooth(.71,1.08,radius(x,z));
  const rolling=.42*Math.sin(x*.11+.5)*Math.cos(z*.09)+.18*Math.sin(z*.23+x*.08);
  let h=-2.4+land*(6+rolling);
  const fracture=.32*Math.sin(x*.67+z*.19)+.23*Math.sin(z*.83-x*.21);
  for(const ledge of ledges){
    const d=signedDistance(x,z,ledge.points)+fracture;
    h+=land*ledge.height*smooth(-ledge.edge,ledge.edge,d);
  }
  // Short, slanted rocky ridges break the summit silhouette without raising it.
  h+=land*2.2*Math.max(0,1-Math.abs((x+22)*.23+(z+18)*.12))*Math.exp(-((x+22)**2+(z+18)**2)/130);
  h-=9*Math.exp(-((x-35)**2/135+(z-22)**2/105));
  h-=6*Math.exp(-((x-52)**2/170+(z-22)**2/85));
  return THREE.MathUtils.lerp(h,32,1-smooth(4.4,6.3,Math.hypot(x+20,z+14)));
}

// An actual graded roadbed: the mesh, terrain and navigation share these samples.
const controls=[
  [5,27],[-4,25],[-13,20],[-10,14],[3,12],[13,7],[9,2],[-3,2],[-13,5],
  [-22,0],[-14,-5],[-4,-8],[-5,-14],[-13,-18],[-25,-21],[-31,-15],
  [-28,-7],[-24,-6],[-20,-8.8],
].map(([x,z])=>new THREE.Vector3(x,0,z));
const curve=new THREE.CatmullRomCurve3(controls,false,'centripetal');
export const mountainRoad=curve.getSpacedPoints(300);
const distances=[0];
for(let i=1;i<mountainRoad.length;i++)distances.push(distances[i-1]+mountainRoad[i].distanceTo(mountainRoad[i-1]));
export const roadLength=distances.at(-1);
const startHeight=baseGround(mountainRoad[0].x,mountainRoad[0].z);
for(let i=0;i<mountainRoad.length;i++){const u=distances[i]/roadLength;mountainRoad[i].y=THREE.MathUtils.lerp(startHeight,32,u)+.45*Math.sin(u*Math.PI*2)-.25*Math.sin(u*Math.PI*4);}
// The last flat approach enters the south-facing gap in the summit stone circle.
mountainRoad.push(new THREE.Vector3(-20,32,-14));
export const roadHalfWidth=1.15;
const grid=new Map(),cell=6,reach=5;
const segments=[];
for(let i=0;i<mountainRoad.length-1;i++){
  const a=mountainRoad[i],b=mountainRoad[i+1],dx=b.x-a.x,dz=b.z-a.z;
  const segment={a,b,dx,dz,lengthSquared:dx*dx+dz*dz,index:i};segments.push(segment);
  for(let x=Math.floor((Math.min(a.x,b.x)-reach)/cell);x<=Math.floor((Math.max(a.x,b.x)+reach)/cell);x++){
    for(let z=Math.floor((Math.min(a.z,b.z)-reach)/cell);z<=Math.floor((Math.max(a.z,b.z)+reach)/cell);z++){
      const key=`${x},${z}`;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(segment);
    }
  }
}
function nearestOnSegments(x,z,candidates){
  let bestSquared=Infinity,bestSegment=null,bestT=0,bestX=0,bestZ=0;
  for(const s of candidates){
    const t=THREE.MathUtils.clamp(((x-s.a.x)*s.dx+(z-s.a.z)*s.dz)/(s.lengthSquared||1),0,1);
    const px=s.a.x+s.dx*t,pz=s.a.z+s.dz*t,dx=x-px,dz=z-pz,d=dx*dx+dz*dz;
    if(d<bestSquared){bestSquared=d;bestSegment=s;bestT=t;bestX=px;bestZ=pz;}
  }
  return bestSegment?{distance:Math.sqrt(bestSquared),height:THREE.MathUtils.lerp(bestSegment.a.y,bestSegment.b.y,bestT),index:bestSegment.index,t:bestT,x:bestX,z:bestZ}:{distance:Infinity,height:0,index:0,t:0,x:0,z:0};
}
export function nearestRoad(x,z,global=false){return nearestOnSegments(x,z,global?segments:grid.get(`${Math.floor(x/cell)},${Math.floor(z/cell)}`)||[]);}
export function roadDistance(x,z){return nearestRoad(x,z).distance;}
export function ground(x,z){
  const base=baseGround(x,z),road=nearestRoad(x,z);
  if(road.distance>=3.4)return base;
  const blend=1-smooth(1.45,3.4,road.distance);
  return THREE.MathUtils.lerp(base,road.height,blend);
}
export function terrainSlope(x,z){return Math.hypot(ground(x+.25,z)-ground(x-.25,z),ground(x,z+.25)-ground(x,z-.25))/.5;}
export function walkingHeight(x,z){
  const h=ground(x,z),d=Math.hypot(x+20,z+14);
  return h+(d<.88?1.26:d<1.55?1.14:d<2.78?.96:d<3.4?.71:d<3.8?.42:0);
}
export function canWalk(fromX,fromZ,x,z,airborne=false,feetHeight=0){
  const target=walkingHeight(x,z);if(target<.32)return false;
  const floor=walkingHeight(fromX,fromZ),distance=Math.hypot(x-fromX,z-fromZ);
  if(distance<1e-6)return true;
  if(airborne)return target<=feetHeight+.16;
  if(Math.hypot(x+20,z+14)<4.05&&Math.abs(target-floor)<.46)return true;
  const grade=(target-floor)/distance;
  return grade<=.72&&grade>=-.95;
}
export function routeTo(start,end){
  const a=nearestRoad(start.x,start.z,true),b=nearestRoad(end.x,end.z,true);
  if(a.distance<.5&&b.distance<.5&&Math.abs(a.index-b.index)<4)return [end.clone()];
  if(ground(end.x,end.z)<6&&ground(start.x,start.z)<6)return [end.clone()];
  const route=[new THREE.Vector3(a.x,a.height,a.z)];
  const step=a.index<b.index?1:-1;
  for(let i=a.index;i!==b.index;i+=step)route.push(mountainRoad[i].clone());
  route.push(new THREE.Vector3(b.x,b.height,b.z),end.clone());
  return route;
}
