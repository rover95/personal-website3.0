"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { galleryWorks } from "./galleryConfig";
import { galleryObstacles, galleryPortals, galleryRooms, galleryWalls, rectangularRooms, wallThickness } from "./galleryPlan";
import { SunsetWing } from "./SunsetWing";

type Point = [number, number, number];
type Theme = (typeof galleryRooms)[number]["theme"];
type Room = (typeof galleryRooms)[number];
type Surface = "floor" | "wall" | "lid" | "sky";
type SkinKit = Record<Theme, Record<Surface, THREE.ShaderMaterial>>;
const themes = ["entry", "city", "landscape", "night", "alley", "market", "arcade", "sunset"] as const;
const tones: Record<Theme, [string, string, string]> = {
  entry: ["#aea598", "#e4dacb", "#cebea7"],
  landscape: ["#ae956f", "#d4d9cc", "#cecbbf"],
  city: ["#97877a", "#dac3ac", "#cdb8a5"],
  night: ["#655c58", "#42474b", "#38383b"],
  alley: ["#a5957f", "#d3c5b3", "#c5b6a4"],
  market: ["#72645b", "#65564b", "#51443c"],
  arcade: ["#b49b81", "#e6ccb0", "#ae8c71"],
  sunset: ["#42373a", "#614440", "#322729"],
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
  uniform vec4 room;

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
    vec2 edge=abs(p.xz-room.xy);
    vec2 gap=max(room.zw-edge,0.);
    float daylight=oval((p.xz-room.xy)/(room.zw*vec2(.7,.85)));
    float grit=(hash(floor(p.xz*260.+p.y*529.))-.5)*.012;
    if(kind<.5){
      vec2 q=p.xz;
      float t0=(q.y+.38)/(tone==2. ? .22:1.85);
      float t1=(q.x+mod(floor(t0),2.)*.89)/(tone==2. ? 2.08:2.25);
      float masonry=max(joint(t0,.0013),joint(t1,.0013));
      float tile=hash(vec2(floor(t1),floor(t0)));
      float fossil=materialNoise(q*.91+materialNoise(q*.29)*2.1);
      float woodGrain=filteredSin(q.y*220.+materialNoise(q*vec2(1.3,10.))*5.+filteredSin(q.x*.9));
      float detail=(fossil-.5)*.024+(tile-.5)*.022+woodGrain*(tone==2.?.011:.0015);
      float ao=1.-.39*exp(-min(gap.x,gap.y)*3.6);
      c=(c+detail+grit)*(.52+.53*daylight)*ao*(1.-masonry*.21);
      if(tone==6.){
        float r=q.x+.48*(24.6-q.y);
        float windowX=r<0.?r+1.:r-1.;
        float slot=abs(mod(windowX+2.5,5.)-2.5);
        float sun=(1.-smoothstep(1.57,1.87,slot))*smoothstep(3.4,4.1,abs(r))*smoothstep(17.6,21.2,q.y);
        c+=vec3(1.,.46,.165)*sun*(.86+grit)*(1.-masonry*.2);
        c+=vec3(.15,.066,.025)*exp(-abs(q.y-24.)*.6);
        if(q.y>18. && abs(q.x)>3.3) c*=1.-.48*exp(-abs(q.y-18.)*2.);
      }
      // Sunlight through the skylight, projected across the stone paving.
      if(tone<3.){
        vec2 ray=(q-room.xy)+vec2(-3.+.86*(q.y-room.y),1.6);
        float light=(1.-smoothstep(2.9,3.2,abs(ray.x)))*(1.-smoothstep(4.6,5.0,abs(ray.y)));
        float fins=1.-.69*(1.-smoothstep(.023,.065,abs(fract(ray.y/1.22)-.5)));
        c+=vec3(.58,.47,.33)*light*fins;
        vec3 rayDir=reflect(normalize(p-cameraPosition),vec3(0,1,0));
        vec2 ceiling=p.xz+rayDir.xz*6.6/max(.01,rayDir.y)-room.xy;
        c+=vec3(.18,.17,.16)*oval(ceiling/vec2(3.1,4.9));
      }
    }else if(kind<1.5){
      float run=mix(p.x,p.z,step(.5,abs(n.x)));
      vec2 q=vec2(run,p.y);
      float dust=(materialNoise(q*.87)-.5)*.025+(materialNoise(q*7.3)-.5)*.011+grit;
      float ao=1.-exp(-max(0.,p.y)*2.7)*.39;
      float side=abs(n.x)>.5 ? (n.x>0.?.60:.48):.69;
      float glow=oval(vec2((p.y-3.3)/2.8,(run-1.)/15.));
      c=(c+dust)*ao*(side+.23*glow);
      if(tone==0.){
        if(n.z>.5 && p.z<0.){
          // Midnight plaster and the broad wash over the exhibition title.
          float wash=oval(vec2((p.x+6.12)/2.85,(p.y-4.95)/4.4));
          c=(vec3(.021,.049,.065)+.38*dust)*ao+vec3(.064,.068,.060)*wash;
          c+=vec3(.055,.041,.025)*exp(-p.y*3.);
        }
        c*=1.-.35*exp(-abs(8.-p.y)*1.7);
      }
    }else if(kind<2.5){
      c=(c+grit)*(.41+.33*daylight);
    }else{
      float shade=1.-.21*pow(abs(st.x-.5)*2.,4.)-.13*pow(abs(st.y-.5)*2.,5.);
      c=vec3(3.8,4.0,4.25)*shade;
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createKit() {
  return Object.fromEntries(themes.map((theme, tone) => {
    const {x0,x1,z0,z1}=galleryRooms.find(r=>r.theme===theme)!;
    const room=new THREE.Vector4((x0+x1)/2,(z0+z1)/2,(x1-x0)/2,(z1-z0)/2);
    return [theme,
    Object.fromEntries((["floor", "wall", "lid", "sky"] as const).map((surface, kind) => [surface, new THREE.ShaderMaterial({
      vertexShader: stoneVertex, fragmentShader: stoneFragment,
      uniforms: { room: {value:room}, base: { value: new THREE.Color(tones[theme][Math.min(kind, 2)]) }, kind: { value: kind }, tone: { value: tone } },
    })])),
    ];
  })) as SkinKit;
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
  const plus = rectangularRooms.find(r => axis==="x"
    ? r.x0===at && t>=r.z0 && t<=r.z1 : r.z0===at && t>=r.x0 && t<=r.x1);
  const minus = rectangularRooms.find(r => axis==="x"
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
    rail:rough("#857767",.64,.14), dark:rough("#312e29"), sandstone:rough("#b8a486"),
    skylight:rough("#efeadf"), oak:rough("#956541",.72), soil:rough("#41392a"),
    contact:new THREE.MeshBasicMaterial({color:"#201914",alphaMap:contactTexture(),transparent:true,opacity:.38,depthWrite:false,toneMapped:false}),
    lamp:new THREE.MeshBasicMaterial({color:"#fff2dc",toneMapped:false}), stem:rough("#676044"),
    leafWhite:rough("#ffffff"),
    trim:rough("#b3a693"), black:rough("#201e1c"),
  };
}

function Roof({ room, kit, finishes }: { room: Room; kit: SkinKit; finishes: Finishes }) {
  const {x0,x1,z0,z1,height:h,theme}=room;
  const x=(x0+x1)/2, z=(z0+z1)/2, w=x1-x0, d=z1-z0;
  const m=kit[theme];
  if (theme==="arcade") return horizontal(x0,x1,z0,z1,h,m.lid);
  if (theme==="night" || theme==="market" || theme==="alley") {
    return <group>
      {horizontal(x0,x1,z0,z1,h,m.lid)}
      {[-.34,.34].map(side =>
        <Box key={side} p={[x+w*side,h-.06,z]} size={[.045,.035,d*.74]} material={finishes.lamp} />)}
    </group>;
  }
  const sw=w*(theme==="entry"?.53:theme==="city"?.63:.47);
  const sd=d*(theme==="entry"?.68:.58);
  const hx=sw/2, hz=sd/2, lift=.7;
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
    {Array.from({length:9},(_,i)=>
      <Box key={i} p={[x,h+lift*.46,z+(i-4)*sd/10]} size={[sw,lift*.24,.065]} material={finishes.skylight} />)}
    {[-1,1].map(side=><Box key={side} p={[x+side*(hx+.22),h-.02,z]} size={[.048,.04,d]} material={finishes.lamp}/>)}
  </group>;
}

function Bench({ b, mat }: { b:(typeof galleryObstacles)[number]; mat:Finishes }) {
  const x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2,w=b.x1-b.x0,d=b.z1-b.z0;
  return <group name="Gallery bench">
    {Array.from({length:5},(_,i)=>
      <Box key={i} p={[x,.46,z+(i-2)*d/5]} size={[w,.11,d/5-.012]} material={mat.oak} />)}
    <Box p={[x,.361,z]} size={[w*.93,.038,d*.88]} material={mat.dark} />
    {[-1,1].map(s => <group key={s} position={[x+w*.37*s,0,z]}>
      <Box p={[0,.175,0]} size={[.12,.35,d*.70]} material={mat.dark} />
      {horizontal(-.48,.48,-d,d,.006,mat.contact,up)}
    </group>)}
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
    <group name="远处有人 · Someone in the Distance">
      <hemisphereLight args={["#fff4e8","#776356",1.45]} />
      <directionalLight position={[-5,10,4]} intensity={1.96} color="#fff0df" />
      {rectangularRooms.map(room => <group key={room.id+room.x0+":"+room.z0} name={room.en}>
        {horizontal(room.x0,room.x1,room.z0,room.z1,0,kit[room.theme].floor,up)}
        <Roof room={room} kit={kit} finishes={mat} />
      </group>)}
      <SunsetWing />
      <group name="Foyer lighting">
        <Box p={[-1.6,.12,-7.87]} size={[15.5,.027,.05]} material={mat.lamp}/>
        <Box p={[-6.23,7.8,-6.03]} size={[4.35,.045,.065]} material={mat.black}/>
        {[-7.7,-6.23,-4.76].map(x=><mesh key={x} position={[x,7.65,-6.03]} rotation={[.6,0,0]} material={mat.black}>
          <cylinderGeometry args={[.084,.092,.3,16]}/>
        </mesh>)}
      </group>
      {/* A solid wall must intercept rays before they reach a print in the next room. */}
      <group onClick={event=>event.stopPropagation()} onPointerMove={event=>event.stopPropagation()}>
        {galleryWalls.map(({axis,at,from,to,height,theme},i) => {
          const t=(from+to)/2, w=to-from;
          return <group key={i}>
            <Box p={along(axis,at,height/2,t)} size={span(axis,wallThickness,height,w)} material={wallFaces(kit,axis,at,t,theme)} />
            <Box p={along(axis,at,.04,t)} size={span(axis,wallThickness+.025,.078,w-.002)} material={mat.trim} />
          </group>;
        })}
        {galleryPortals.map(({axis,at,from,to,height,a,b},i) => {
          if(a===b)return null;
          const one=galleryRooms.find(s=>s.id===a)!, two=galleryRooms.find(s=>s.id===b)!;
          const roof=Math.max(one.height,two.height);
          const w=to-from,t=(from+to)/2;
          return <group key={i} name={`Threshold: ${a} → ${b}`}>
            {roof>height && <Box p={along(axis,at,(height+roof)/2,t)} size={span(axis,wallThickness,roof-height,w)}
              material={wallFaces(kit,axis,at,t,one.theme)} />}
            <Box p={along(axis,at,height+.022,t)} size={span(axis,wallThickness+.078,.05,w+.085)} material={mat.rail} />
            {[from-.020,to+.020].map(edge => <Box key={edge} p={along(axis,at,(height+.001)/2,edge)}
              size={span(axis,wallThickness+.077,height-.001,.042)} material={mat.rail} />)}
            <Box p={along(axis,at,-.002,t)} size={span(axis,wallThickness+.1,.012,w)} material={mat.rail} />
          </group>;
        })}
      </group>
      {galleryObstacles.map((b,i)=><group key={i}>
        {horizontal(b.x0-.3,b.x1+.3,b.z0-.25,b.z1+.25,.004,mat.contact,up)}
        {b.kind==="garden"?<Garden b={b} mat={mat} />:<Bench b={b} mat={mat} />}
      </group>)}
      {galleryWorks.filter(work=>work.room!=="sunset").map(work=>{
        const room=galleryRooms.find(r=>r.id===work.room)!;
        const [x,,z]=work.position;
        const count=work.maxSize[0]>5.5?3:work.maxSize[0]>3.6?2:1;
        const offset=room.height<5?1.38:1.96;
        const width=Math.min(work.maxSize[0],work.aspect*work.maxSize[1]);
        return <group key={work.id} position={[x,room.height-.22,z]} rotation={[0,work.yaw,0]}>
          <Box p={[0,0,offset]} size={[width+.62,.045,.063]} material={mat.black}/>
          {[-1,1].map(side=><Box key={side} p={[side*width*.43,.11,offset]} size={[.018,.22,.018]} material={mat.black}/>)}
          {Array.from({length:count},(_,i)=>
            <group key={i} position={[width*((i+.5)/count-.5),-.1,offset]} rotation={[.56,0,0]}>
              <mesh material={mat.black}><cylinderGeometry args={[.084,.092,.29,16]}/></mesh>
              <mesh position={[0,-.148,0]} rotation={[Math.PI/2,0,0]} material={mat.lamp}><circleGeometry args={[.076,16]}/></mesh>
            </group>)}
        </group>;
      })}
    </group>
  );
}
export default GalleryArchitecture;
