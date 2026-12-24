"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  at, benchHeight, galleryObstacles, galleryPortals, galleryRooms, galleryWalls, roomFor, wallThickness,
  type Furniture, type GalleryRoom, type Wall,
} from "./galleryPlan";
import { horizon, plaster, stone, vertex } from "./SunsetWing";

type XYZ=[number,number,number];
const up:XYZ=[-Math.PI/2,0,0];

function Block({at,size,color,lit=false}:{at:XYZ;size:XYZ;color:string;lit?:boolean}){
  return <mesh position={at}>
    <boxGeometry args={size}/>
    {lit?<meshBasicMaterial color={color} toneMapped={false}/>:<meshStandardMaterial color={color} roughness={.78}/>}
  </mesh>;
}

// Extrude the actual concave outline in plan; the ceiling and floor never
// extend into another wing or bridge a notch in the building.
function Slab({room,top=false}:{room:GalleryRoom;top?:boolean}){
  const outline=useMemo(()=>new THREE.Shape(room.outline.map(([x,z])=>new THREE.Vector2(x,-z))),[room]);
  const uniforms=useMemo(()=>({
    tint:{value:new THREE.Color(top?room.color:room.floor)},
    isCeiling:{value:Number(top)},source:{value:new THREE.Vector2(...room.light)},
    evening:{value:Number(room.id==="sunset")},
  }),[room,top]);
  return <mesh position={[0,top?room.height:0,0]} rotation={up}>
    <shapeGeometry args={[outline]}/>
    <shaderMaterial vertexShader={vertex} fragmentShader={stone} uniforms={uniforms} side={top?THREE.BackSide:THREE.FrontSide} />
  </mesh>;
}

function Shadow({width,depth,opacity=.45}:{width:number;depth:number;opacity?:number}){
  return <mesh rotation={up} position={[0,.013,0]} raycast={()=>null}>
    <planeGeometry args={[width,depth]}/>
    <shaderMaterial transparent depthWrite={false} uniforms={{strength:{value:opacity}}}
      vertexShader={vertex} fragmentShader={`
        uniform float strength;
        varying vec2 vUv;
        void main(){
          vec2 p=max(abs(vUv-.5)-vec2(.32,.02),0.)*vec2(5.55,2.08);
          gl_FragColor=vec4(.08,.046,.021,(1.-smoothstep(0.,1.,length(p)))*strength);
        }`} />
  </mesh>;
}

const screens:Record<string,string>={
  ember:"#534343",dusk:"#884a37",reeds:"#63503f",ridge:"#889082",mist:"#a9aaa6",
  portraits:"#664940",studio:"#ebe6d9",lane:"#344048",distance:"#404b50",street:"#79675b",
};
function WallFace({wall:w}:{wall:Wall}){
  const [x,z]=at(w),h=w.height,l=w.length,display=w.kind==="screen";
  const color=screens[w.key]??roomFor(w.room).color;
  const uniforms=useMemo(()=>({
    tint:{value:new THREE.Color(color)},size:{value:new THREE.Vector2(w.length,w.height)},
    daylight:{value:.6+.32*w.nx+.18*w.nz},screenWall:{value:Number(display)},
  }),[color,w,display]);
  return <group position={[x,0,z]} rotation={[0,w.yaw,0]}>
    {w.kind==="glass"?<WindowBay length={l} height={h}/>:
      <mesh position={[0,h*.5,display?0:.044]}>
        <boxGeometry args={[l+.022,h,display?wallThickness:.132]}/>
        <shaderMaterial vertexShader={vertex} fragmentShader={plaster} uniforms={uniforms}/>
      </mesh>}
    {display&&<>
      <Shadow width={l*1.21} depth={2.14} opacity={.5}/>
      <Block at={[0,.084,0]} size={[l+.03,.024,.258]} color="#ca9766"/>
      <Block at={[0,h-.06,0]} size={[l+.02,.12,.243]} color="#433327"/>
      {[-1,1].map(side=><Block key={side} at={[side*l/2,h/2,0]} size={[.035,h,.233]} color="#97704a"/>)}
    </>}
  </group>;
}

function WindowBay({length:l,height:h}:{length:number;height:number}){
  const panes=Math.max(3,Math.floor(l/3.2));
  return <group>
    <mesh position={[0,h/2,.102]}>
      <planeGeometry args={[l+.03,h]}/>
      <shaderMaterial vertexShader={vertex} fragmentShader={horizon}/>
    </mesh>
    <Block at={[0,.18,.106]} size={[l,.36,.29]} color="#775d47"/>
    <Block at={[0,h-.35,.11]} size={[l,.7,.25]} color="#6b4b37"/>
    {Array.from({length:panes+1},(_,i)=><Block key={i} at={[l*(i/panes-.5),h/2,.12]} size={[.084,h,.21]} color="#452f22"/>)}
  </group>;
}

function Seat({width:w,depth:d}:{width:number;depth:number}){
  return <group>
    <Shadow width={w*1.47} depth={d*3.25} opacity={.65}/>
    <Block at={[0,.25,0]} size={[w*.7,.25,d*.67]} color="#31241b"/>
    {Array.from({length:6},(_,i)=>
      <Block key={i} at={[0,benchHeight-.066,(i-2.5)*d/6]} size={[w,.132,d/6-.011]} color={i%2?"#98623c":"#a16b45"}/>)}
    <Block at={[0,.13,0]} size={[w*.71,.034,d*.7]} color="#cb9058"/>
  </group>;
}

// Branches and leaves share two draw calls per planted island.
function Tree({width}:Furniture){
  const tree=useMemo(()=>{
    let seed=91;
    const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
    const leaf=new THREE.IcosahedronGeometry(1,0);
    const stem=new THREE.CylinderGeometry(.62,1,1,7);
    const wood=new THREE.MeshStandardMaterial({color:"#513821",roughness:1});
    const green=new THREE.MeshStandardMaterial({roughness:1});
    const trunk=new THREE.InstancedMesh(stem,wood,120);
    const crown=new THREE.InstancedMesh(leaf,green,1350);
    const obj=new THREE.Object3D(), up=new THREE.Vector3(0,1,0);
    let stems=0,leaves=0;
    const branch=(a:THREE.Vector3,b:THREE.Vector3,r:number)=>{
      obj.position.lerpVectors(a,b,.5);
      obj.scale.set(r,a.distanceTo(b),r);
      obj.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
      obj.updateMatrix();trunk.setMatrixAt(stems++,obj.matrix);
    };
    const colours=["#435334","#6e773e","#a7a159","#394628","#8d8a45"].map(c=>new THREE.Color(c));
    for(let k=0;k<4;k++){
      const t=k*2.4;
      const fork=new THREE.Vector3(.47*Math.cos(t),1.52+random()*.75,.47*Math.sin(t));
      branch(new THREE.Vector3(.09*k,0,0),fork,.086);
      for(let j=0;j<6;j++){
        const a=t+random()*2.4-1.2;
        const tip=new THREE.Vector3(Math.cos(a)*(.64+random()),fork.y+.45+random()*1.48,Math.sin(a)*(.55+random()));
        branch(fork,tip,.032);
        for(let n=0;n<3;n++){
          const end=tip.clone().add(new THREE.Vector3(random()-.5,random()*.58,random()-.5));
          branch(tip,end,.012);
          for(let f=0;f<18;f++){
            obj.position.copy(end).add(new THREE.Vector3(random()*.88-.44,random()*.44-.22,random()*.87-.435));
            obj.rotation.set(random()-.5,random()*6,random()-.5);
            obj.scale.set(.072+random()*.135,.024,.068);
            obj.updateMatrix();crown.setMatrixAt(leaves,obj.matrix);
            crown.setColorAt(leaves++,colours[Math.floor(random()*colours.length)]);
          }
        }
      }
    }
    trunk.count=stems;crown.count=leaves;
    return {trunk,crown,leaf,stem,wood,green};
  },[]);
  useEffect(()=>()=>Object.values(tree).forEach(item=>item.dispose()),[tree]);
  return <group>
    <Shadow width={width*1.45} depth={width*1.58}/>
    <mesh position={[0,.153,0]}><cylinderGeometry args={[width/2,width/2-.025,.305,64]}/><meshStandardMaterial color="#af9d82"/></mesh>
    <mesh position={[0,.31,0]} rotation={up}><circleGeometry args={[width/2-.1,64]}/><meshStandardMaterial color="#554533"/></mesh>
    <group position={[0,.31,0]} scale={width/3.4}><primitive object={tree.trunk}/><primitive object={tree.crown}/></group>
  </group>;
}

function Lintel({opening:w}:{opening:typeof galleryPortals[number]}){
  const [x,z]=at(w);
  const h=Math.max(roomFor(w.room).height,roomFor(w.to).height),l=w.length;
  return <group position={[x,0,z]} rotation={[0,w.yaw,0]}>
    <Block at={[0,(h+w.height)/2,0]} size={[l+.045,h-w.height,.217]} color="#82654f"/>
    <Block at={[0,w.height,0]} size={[l+.1,.09,.33]} color="#463322"/>
    <Block at={[0,w.height-.048,0]} size={[l-.11,.021,.16]} color="#ffdda5" lit/>
    {[-1,1].map(side=><Block key={side} at={[side*l/2,w.height/2,0]} size={[.085,w.height,.32]} color="#78573d"/>)}
  </group>;
}

// A ribbon of suspended brass fins turns through the wide end of the gallery.
function Canopy(){
  const objects=useMemo(()=>{
    const count=57;
    const shape=new THREE.BoxGeometry();
    const brass=new THREE.MeshStandardMaterial({color:"#bb7641",roughness:.51,metalness:.24});
    const wire=new THREE.MeshBasicMaterial({color:"#493527"});
    const fins=new THREE.InstancedMesh(shape,brass,count);
    const cords=new THREE.InstancedMesh(shape,wire,count);
    const item=new THREE.Object3D();
    for(let i=0;i<count;i++){
      const t=i/(count-1),a=t*4.7-.55;
      const x=-15.2+Math.cos(a)*5.85,z=16.3+Math.sin(a)*3.8;
      const y=3.44+.46*Math.sin(a*2.45+.9),length=.5+.71*Math.sin(t*Math.PI);
      item.position.set(x,y,z);
      item.rotation.set(.12*Math.sin(a),-a*.87,.3*Math.cos(a*2.8));
      item.scale.set(.075,length,.34);item.updateMatrix();fins.setMatrixAt(i,item.matrix);
      item.position.set(x,(5.2+y)/2,z);item.rotation.set(0,0,0);
      item.scale.set(.009,5.2-y,.009);item.updateMatrix();cords.setMatrixAt(i,item.matrix);
    }
    return {shape,brass,wire,fins,cords};
  },[]);
  useEffect(()=>()=>Object.values(objects).forEach(item=>item.dispose()),[objects]);
  return <group><primitive object={objects.fins}/><primitive object={objects.cords}/></group>;
}

function Promenade(){
  const spans: [number,number,number,number][]=[
    [-6.2,14,-.24,10.7],[4.1,13,.15,10.5],[7.2,13,.17,10.8],
    [12.6,13.3,.39,10.6],[17,15,.42,11.1],[19.7,16.3,.45,10.2],
  ];
  return <group>
    <Canopy/>
    {spans.map(([x,z,a,l])=><group key={x} position={[x,5.01,z]} rotation={[0,a,0]}>
      <Block at={[0,0,0]} size={[.21,.36,l]} color="#70513c"/>
      <Block at={[.09,-.175,0]} size={[.024,.03,l*.66]} color="#ffdfa9" lit/>
    </group>)}
  </group>;
}

export function GalleryArchitecture(){
  return <group name="远处有人" onClick={e=>e.stopPropagation()} onPointerMove={e=>e.stopPropagation()}>
    <hemisphereLight args={["#fff8ee","#9b735b",1.54]}/>
    <directionalLight position={[-6,9,4]} intensity={2.1} color="#ffe5c8"/>
    {galleryRooms.map(room=><group key={room.id} name={room.en}>
      <Slab room={room}/><Slab room={room} top/>
    </group>)}
    {galleryWalls.map(w=><WallFace key={w.key} wall={w}/>)}
    {galleryPortals.map(w=><Lintel key={w.key} opening={w}/>)}
    <Promenade/>
    {galleryObstacles.map((o,i)=><group key={i} position={[o.x,0,o.z]} rotation={[0,o.yaw,0]}>
      {o.kind==="tree"?<Tree {...o}/>:<Seat {...o}/>}
    </group>)}
  </group>;
}
