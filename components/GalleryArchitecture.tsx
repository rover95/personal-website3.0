"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { galleryObstacles, galleryPortals, galleryRooms, galleryWalls, wallThickness } from "./galleryPlan";

type Point = [number, number, number];
type Theme = (typeof galleryRooms)[number]["theme"];
type Room = (typeof galleryRooms)[number];
type Surface = "floor" | "wall" | "lid" | "sky";
type SkinKit = Record<Theme, Record<Surface, THREE.ShaderMaterial>>;
const themes = ["entry", "atrium", "forest", "travel", "dusk", "link"] as const;
const tones: Record<Theme, [string, string, string]> = {
  entry: ["#8f8271", "#b1a18c", "#928475"],
  atrium: ["#c1b49e", "#e0d5c4", "#c7bba9"],
  forest: ["#997e63", "#c8b9a2", "#b4a088"],
  travel: ["#b0a08a", "#dfd4c1", "#cdc0ab"],
  dusk: ["#625b5f", "#a3989b", "#73686f"],
  link: ["#918471", "#b9aa95", "#a09380"],
};
const stoneVertex = /* glsl */ `
  varying vec3 p;
  varying vec3 n;
  varying vec2 st;
  void main(){
    vec4 w=modelMatrix*vec4(position,1.);
    p=w.xyz; n=normalize(mat3(modelMatrix)*normal); st=uv;
    gl_Position=projectionMatrix*viewMatrix*w;
  }
`;
const stoneFragment = /* glsl */ `
  varying vec3 p;
  varying vec3 n;
  varying vec2 st;
  uniform vec3 base;
  uniform float kind;
  uniform float tone;

  float hash(vec2 a){
    vec3 v=fract(a.xyx*.1031);
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float materialNoise(vec2 a){
    vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float joint(float t,float width){
    float a=max(fwidth(t),.001);
    float line=abs(fract(t+.5)-.5);
    return (1.-smoothstep(max(0.,width-a),width+a,line))*(1.-smoothstep(.11,.36,a));
  }
  float filteredSin(float f){ return sin(f)*(1.-smoothstep(.35,2.3,fwidth(f))); }
  float oval(vec2 q){ return exp(-dot(q,q)); }
  void main(){
    vec3 c=base;
    float fromEdge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
    float daylight=oval((st-vec2(.48,.56))/vec2(.35,.47));
    if(kind<.5){
      vec2 q=p.xz;
      float t0=(q.y+.38)/(tone==2. ? .22:1.5);
      float t1=(q.x+mod(floor(t0),2.)*.89)/(tone==2. ? 2.08:1.78);
      float masonry=max(joint(t0,.003),joint(t1,.003));
      float tile=hash(vec2(floor(t1),floor(t0)));
      float fossil=materialNoise(q*.91+materialNoise(q*.29)*2.1);
      float woodGrain=filteredSin(q.y*220.+materialNoise(q*vec2(1.3,10.))*5.+filteredSin(q.x*.9));
      float detail=(fossil-.5)*.025+(tile-.5)*.038+woodGrain*(tone==2.?.011:.002);
      c=(c+detail)*(mix(.65,1.,smoothstep(.0,.10,fromEdge))+.30*daylight)*(1.-masonry*.32);
    }else if(kind<1.5){
      float run=mix(p.x,p.z,step(.5,abs(n.x)));
      vec2 q=vec2(run,p.y);
      float dust=materialNoise(q*.71)*.028 + materialNoise(q*4.15)*.013
        + filteredSin(run*59.+materialNoise(q*2.6)*4.)*.0017;
      float low=1.-exp(-max(0.,p.y)*1.75)*.26;
      float falloff= tone==4. ? .26 : .10;
      float side=.96+sign(n.x-n.z)*.04;
      float bounce=.07+falloff*exp(-pow(abs(p.y-2.55)*(tone==4.?.77:.44),2.));
      float stria=tone==0.?joint((p.y+.02)/.49,.0025)*.13:0.;
      c=(c+dust)*(low*side+bounce)*(1.-stria);
    }else if(kind<2.5){
      c=(c+(materialNoise(p.xz*1.17)-.5)*.024)*(.67+.20*daylight);
    }else{
      float shade=1.-.31*pow(abs(st.x-.5)*2.,4.)-.22*pow(abs(st.y-.5)*2.,5.);
      c=(vec3(1.55,1.48,1.33)+(materialNoise(p.xz*3.)-.45)*.047)*shade;
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createKit() {
  return Object.fromEntries(themes.map((theme, tone) => [theme,
    Object.fromEntries((["floor", "wall", "lid", "sky"] as const).map((surface, kind) => [surface, new THREE.ShaderMaterial({
      vertexShader: stoneVertex, fragmentShader: stoneFragment,
      uniforms: { base: { value: new THREE.Color(tones[theme][Math.min(kind, 2)]) }, kind: { value: kind }, tone: { value: tone } },
    })])),
  ])) as SkinKit;
}

function Plane({ p, size, r, material }: { p: Point; size: [number, number]; r?: Point; material: THREE.Material }) {
  if (size[0] < .001 || size[1] < .001) return null;
  return <mesh position={p} rotation={r} material={material}><planeGeometry args={size} /></mesh>;
}
const down: Point = [Math.PI / 2, 0, 0];
const up: Point = [-Math.PI / 2, 0, 0];
function horizontal(x0:number, x1:number, z0:number, z1:number, y:number, mat:THREE.Material, rotation=down) {
  return <Plane p={[(x0+x1)/2,y,(z0+z1)/2]} size={[x1-x0,z1-z0]} r={rotation} material={mat} />;
}
function Box({ p, size, material }: { p: Point; size: Point; material: THREE.Material | THREE.Material[] }) {
  return <mesh position={p} material={material}><boxGeometry args={size} /></mesh>;
}
function along(axis:"x"|"z", at:number, y:number, t:number):Point { return axis==="x"?[at,y,t]:[t,y,at]; }
// Resolve the visible finish from the room on each side; the side facing
// the lower-volume room should not inherit its taller neighbour's palette.
function wallFaces(kit:SkinKit, axis:"x"|"z", at:number, t:number, theme:Theme) {
  const plus = galleryRooms.find(r => axis==="x"
    ? r.x0===at && t>=r.z0 && t<=r.z1 : r.z0===at && t>=r.x0 && t<=r.x1);
  const minus = galleryRooms.find(r => axis==="x"
    ? r.x1===at && t>=r.z0 && t<=r.z1 : r.z1===at && t>=r.x0 && t<=r.x1);
  const edge=kit[theme].wall, front=kit[plus?.theme??theme].wall, back=kit[minus?.theme??theme].wall;
  if(front===edge && back===edge)return edge;
  return axis==="x"?[front,back,edge,edge,edge,edge]:[edge,edge,edge,edge,front,back];
}
function span(axis:"x"|"z",thick:number,y:number,width:number):Point { return axis==="x"?[thick,y,width]:[width,y,thick]; }

type Finishes = ReturnType<typeof createFinishes>;
function contactTexture() {
  const u=48, pixels=new Uint8Array(u*u*4);
  for(let y=0;y<u;y++)for(let x=0;x<u;x++){
    const d=((x+.5)/u*2-1)**2+((y+.5)/u*2-1)**2;
    const v=Math.round(255*Math.max(0,Math.exp(-d*3.6)-.028));
    const i=(y*u+x)*4; pixels.set([v,v,v,255],i);
  }
  const texture=new THREE.DataTexture(pixels,u,u);
  texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}
function createFinishes() {
  const rough = (color:string, roughness=.9, metalness=0) => new THREE.MeshStandardMaterial({color,roughness,metalness});
  return {
    rail:rough("#635448",.62,.34), dark:rough("#35302b"), sandstone:rough("#b8a486"),
    skylight:rough("#c1b29a"), oak:rough("#6f4d32",.76), soil:rough("#41392a"),
    contact:new THREE.MeshBasicMaterial({color:"#201914",alphaMap:contactTexture(),transparent:true,opacity:.38,depthWrite:false,toneMapped:false}),
    lamp:new THREE.MeshBasicMaterial({color:"#fff2dc",toneMapped:false}), stem:rough("#676044"),
    leafWhite:rough("#ffffff"),
  };
}

function Roof({ room, kit, finishes }: { room: Room; kit: SkinKit; finishes: Finishes }) {
  const {x0,x1,z0,z1,height:h,theme}=room;
  const x=(x0+x1)/2, z=(z0+z1)/2, w=x1-x0, d=z1-z0;
  const m=kit[theme];
  if (theme==="entry" || theme==="link" || theme==="dusk" || w<4 || d<4) {
    const slot = Math.max(0, Math.min(3.8,d-.92));
    return <group>
      {horizontal(x0,x1,z0,z1,h,m.lid)}
      {slot > .3 && <Box p={[x,h-.027,z]} size={[.051,.018,slot]} material={finishes.lamp} />}
      {theme==="dusk" && [-.34,.34].map(side =>
        <Box key={side} p={[x+w*side,h-.084,z]} size={[.069,.042,d*.77]} material={finishes.rail} />)}
    </group>;
  }
  // At the atrium this reads as a long lantern; the smaller galleries
  // repeat the detail at a quieter scale and use a different opening ratio.
  const sw=w*(theme==="atrium"?.39:theme==="forest"?.30:.47);
  const sd=d*(theme==="atrium"?.73:theme==="forest"?.62:.57);
  const hx=sw/2, hz=sd/2, lift=theme==="atrium"?.85:.56;
  return <group>
    {horizontal(x0,x-hx,z0,z1,h,m.lid)}
    {horizontal(x+hx,x1,z0,z1,h,m.lid)}
    {horizontal(x-hx,x+hx,z0,z-hz,h,m.lid)}
    {horizontal(x-hx,x+hx,z+hz,z1,h,m.lid)}
    {horizontal(x-hx,x+hx,z-hz,z+hz,h+lift,m.sky)}
    {[-1,1].map(s => <group key={s}>
      <Box p={[x+s*(hx+.035),h+lift/2,z]} size={[.07,lift+.04,sd+.13]} material={finishes.skylight} />
      <Box p={[x,h+lift/2,z+s*(hz+.034)]} size={[sw+.135,lift+.04,.068]} material={finishes.skylight} />
      <Box p={[x+s*(hx+.074),h-.021,z]} size={[.14,.042,sd+.26]} material={finishes.rail} />
      <Box p={[x,h-.021,z+s*(hz+.072)]} size={[sw+.29,.042,.14]} material={finishes.rail} />
    </group>)}
    {(theme==="atrium"?[-.30,0,.30]:[-.23,.23]).map(s =>
      <Box key={s} p={[x,h+lift-.049,z+s*sd]} size={[sw,.028,.037]} material={finishes.rail} />)}
  </group>;
}

function Bench({ b, mat }: { b:(typeof galleryObstacles)[number]; mat:Finishes }) {
  const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2,w=b.x1-b.x0,d=b.z1-b.z0;
  const horizontal=w>=d;
  return <group name="Gallery bench">
    <Box p={[x,.44,z]} size={[w,.12,d]} material={mat.oak} />
    <Box p={[x,.361,z]} size={[w*.93,.038,d*.88]} material={mat.dark} />
    {[-1,1].map(s => <Box key={s} p={[x+(horizontal?w*.37*s:0),.175,z+(horizontal?0:d*.37*s)]}
      size={[horizontal?.12:w*.70,.35,horizontal?d*.70:.12]} material={mat.dark} />)}
  </group>;
}

function Garden({ b, mat }: { b:(typeof galleryObstacles)[number]; mat:Finishes }) {
  const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2,w=b.x1-b.x0,d=b.z1-b.z0;
  // Static planted masses are instanced, not eighty separate material draws.
  const planting=useMemo(()=>{
    const count=35;
    const stem=new THREE.CylinderGeometry(.008,.012,1,5);
    const leaf=new THREE.IcosahedronGeometry(1,1);
    const stems=new THREE.InstancedMesh(stem,mat.stem,count);
    const leaves=new THREE.InstancedMesh(leaf,mat.leafWhite,count*2);
    const colors=["#536446","#7b8255","#414c36"].map(c=>new THREE.Color(c));
    const dummy=new THREE.Object3D();
    for(let i=0;i<count;i++){
      const px=((((i*7.7147+.97)%1)-.5)*w*.84);
      const pz=((((i*3.6371+.47)%1)-.5)*d*.78);
      const h=.11+((i*1.764)%1)*.33;
      const r=.042+((i*2.613)%1)*.092;
      dummy.position.set(px,h*.48,pz); dummy.scale.set(1,h*.96,1); dummy.rotation.set(0,0,0); dummy.updateMatrix();
      stems.setMatrixAt(i,dummy.matrix);
      for(let k=0;k<2;k++){
        const s=k*2-1, phase=i*1.65;
        dummy.position.set(px+Math.cos(phase)*s*r*.42,h*.76,pz+Math.sin(phase)*s*r*.42);
        dummy.scale.set(r,h*.47,r*.28); dummy.rotation.set(.18,phase,s*.77); dummy.updateMatrix();
        leaves.setMatrixAt(i*2+k,dummy.matrix); leaves.setColorAt(i*2+k,colors[(i+k)%3]);
      }
    }
    stems.instanceMatrix.needsUpdate=true; leaves.instanceMatrix.needsUpdate=true;
    if(leaves.instanceColor)leaves.instanceColor.needsUpdate=true;
    return {stems,leaves,stem,leaf};
  },[d,mat,w]);
  useEffect(()=>()=>{planting.stems.dispose();planting.leaves.dispose();planting.stem.dispose();planting.leaf.dispose()},[planting]);
  return <group name="Atrium planting">
    <Box p={[x,.185,z]} size={[w,.37,d]} material={mat.sandstone} />
    <Box p={[x,.375,z]} size={[Math.max(.01,w-.17),.021,Math.max(.01,d-.17)]} material={mat.soil} />
    <group position={[x,.39,z]}><primitive object={planting.stems}/><primitive object={planting.leaves}/></group>
  </group>;
}

export function GalleryArchitecture() {
  const kit=useMemo(() => createKit(),[]);
  const mat=useMemo(() => createFinishes(),[]);
  useEffect(()=>()=>{ Object.values(kit).forEach(row=>Object.values(row).forEach(m=>m.dispose())); },[kit]);
  useEffect(()=>()=>{ mat.contact.alphaMap?.dispose(); Object.values(mat).forEach(m=>m.dispose()); },[mat]);
  return (
    <group name="石序 · Photography Pavilion">
      <hemisphereLight args={["#fff4e8","#776356",1.45]} />
      <directionalLight position={[-5,10,4]} intensity={1.4} color="#fff0df" />
      {galleryRooms.map(room => <group key={room.id} name={room.en}>
        {horizontal(room.x0,room.x1,room.z0,room.z1,0,kit[room.theme].floor,up)}
        <Roof room={room} kit={kit} finishes={mat} />
      </group>)}
      {galleryWalls.map(({axis,at,from,to,height,theme},i) => {
        const t=(from+to)/2, w=to-from;
        return <group key={i}>
          <Box p={along(axis,at,height/2,t)} size={span(axis,wallThickness,height,w)} material={wallFaces(kit,axis,at,t,theme)} />
          <Box p={along(axis,at,.064,t)} size={span(axis,wallThickness+.043,.124,w-.002)} material={mat.dark} />
        </group>;
      })}
      {galleryPortals.map(({axis,at,from,to,height,a,b},i) => {
        const one=galleryRooms.find(s=>s.id===a), two=galleryRooms.find(s=>s.id===b);
        const roof=Math.max(one?.height??height,two?.height??height);
        const w=to-from,t=(from+to)/2;
        return <group key={i} name={`Threshold: ${a} → ${b}`}>
          {roof>height && <Box p={along(axis,at,(height+roof)/2,t)} size={span(axis,wallThickness,roof-height,w)}
            material={wallFaces(kit,axis,at,t,one?.theme??"link")} />}
          <Box p={along(axis,at,height+.022,t)} size={span(axis,wallThickness+.078,.05,w+.085)} material={mat.rail} />
          {[from-.020,to+.020].map(edge => <Box key={edge} p={along(axis,at,(height+.001)/2,edge)}
            size={span(axis,wallThickness+.077,height-.001,.042)} material={mat.rail} />)}
          <Box p={along(axis,at,-.002,t)} size={span(axis,wallThickness+.1,.012,w)} material={mat.rail} />
        </group>;
      })}
      {galleryObstacles.map((b,i)=><group key={i}>
        {horizontal(b.x0-.3,b.x1+.3,b.z0-.25,b.z1+.25,.004,mat.contact,up)}
        {b.kind==="garden"?<Garden b={b} mat={mat} />:<Bench b={b} mat={mat} />}
      </group>)}
    </group>
  );
}
export default GalleryArchitecture;
