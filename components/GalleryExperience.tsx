"use client";

/* eslint-disable react-hooks/immutability -- The WebGL renderer owns mutable camera, mesh and texture instances. */

import { Canvas, ThreeEvent, useFrame, useLoader, useThree } from "@react-three/fiber";
import {
  Component, ReactNode, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type RefObject,
} from "react";
import * as THREE from "three";
import { GalleryArchitecture } from "@/components/GalleryArchitecture";
import { galleryWorks, photoSrc, type GalleryWork } from "@/components/galleryConfig";
import {
  findGalleryRoom, galleryObstacles, galleryPortals, galleryRooms, galleryWalls, museumRoute,
  planBounds, walkable, type AreaId, type PlanPoint,
} from "@/components/galleryPlan";
import "./gallery-experience.css";

const eye = 1.72;
const featured = galleryWorks.find((work) => work.id === 13)!;
const entry = { x: 0, z: 16.8, yaw: 0, pitch: .075 };
const destinations:Partial<Record<AreaId,Pose & {workId:number}>>={
  entry:{...entry,workId:featured.id},
  atrium:{x:0,z:2.1,yaw:.39,pitch:.085,workId:5},
  west:{x:-9.45,z:-1.7,yaw:1.62,pitch:.07,workId:3},
  east:{x:9.45,z:-1.7,yaw:-Math.PI/2,pitch:.065,workId:8},
  north:{x:1.75,z:-12.6,yaw:-.21,pitch:.09,workId:12},
};
const fieldOfView = (aspect:number) => Math.max(51, Math.min(76, THREE.MathUtils.radToDeg(2*Math.atan(.30/aspect))));
const viewportCamera = { position: [entry.x, eye, entry.z] as [number, number, number], fov: 51, near: 0.075, far: 65 };
const rendererConfig = { alpha: false, antialias: true, powerPreference: "default" as const, stencil: false };
const dprRange: [number, number] = [1, 2];
const keysByCode: Record<string, string> = {
  KeyW:"n", ArrowUp:"n", KeyS:"s", ArrowDown:"s", KeyA:"w", ArrowLeft:"w", KeyD:"e", ArrowRight:"e",
};
const clamp = THREE.MathUtils.clamp;
const tau = Math.PI * 2;
type Pose = PlanPoint & {yaw:number;pitch:number};
type Command = {token:number;work:GalleryWork|null;area?:AreaId};
type Inputs = { dirs: Set<string>; enabled: boolean; dragged: boolean };
type SharedInput = RefObject<Inputs>;

function orientation(yaw: number) {
  return {x: Math.sin(yaw), z: Math.cos(yaw)};
}
function dimensions(work: GalleryWork) {
  const [w,h] = work.maxSize;
  return [Math.min(w,h*work.aspect),Math.min(h,w/work.aspect)] as const;
}
function workPose(work:GalleryWork, aspect:number):Pose {
  const [w,h]=dimensions(work);
  const n=orientation(work.yaw);
  const halfFov=THREE.MathUtils.degToRad(fieldOfView(aspect)/2);
  const ideal=clamp(Math.max(h/(2*Math.tan(halfFov)),w/(2*Math.tan(halfFov)*Math.max(aspect,.39)))*1.34,3.6,12.4);
  const [artX,artY,artZ]=work.position;
  let best:Pose|null=null,cost=Infinity;
  for(const shift of [0,.45,-.45,.85,-.85,1.2,-1.2]){
    for(let dist=2.25;dist<=13.5;dist+=.22){
      const x=artX+n.x*dist+n.z*shift,z=artZ+n.z*dist-n.x*shift;
      if(!walkable(x,z)||findGalleryRoom(x,z)?.id!==work.room)continue;
      const score=Math.abs(dist-ideal)+Math.abs(shift)*1.4;
      if(score<cost){
        cost=score;
        best={x,z,yaw:Math.atan2(x-artX,z-artZ),pitch:Math.atan2(artY-eye,Math.hypot(x-artX,z-artZ))};
      }
    }
  }
  return best??destinations[work.room]??entry;
}

const turn=(from:number,to:number)=>THREE.MathUtils.euclideanModulo(to-from+Math.PI,tau)-Math.PI;

function CameraRig({input,command,drawPlan}:{input:SharedInput;command:Command;drawPlan:(x:number,z:number,yaw:number)=>void}) {
  const {camera,gl,invalidate,size}=useThree();
  const pose=useRef<Pose>({...entry});
  const waypoints=useRef<PlanPoint[]>([]);
  const destination=useRef<Pose|null>(null);
  const lastReport=useRef(-1);
  const motion=useRef(false);
  useLayoutEffect(()=>{
    if(camera instanceof THREE.PerspectiveCamera){
      camera.fov=fieldOfView(size.width/Math.max(1,size.height));
      camera.updateProjectionMatrix();
      invalidate();
    }
  },[camera,invalidate,size.width,size.height]);

  useEffect(() => {
    const observe=window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync=()=>{motion.current=observe.matches};
    sync();observe.addEventListener("change",sync);
    return ()=>observe.removeEventListener("change",sync);
  }, []);

  useEffect(()=>{
    const next=command.work?workPose(command.work,size.width/Math.max(1,size.height)):(command.area?destinations[command.area]??entry:entry);
    if(motion.current){Object.assign(pose.current,next);waypoints.current=[];destination.current=null;}
    else {waypoints.current=museumRoute(pose.current,next);destination.current=waypoints.current.length?next:null;}
    invalidate();
  // Resizing must not move a manually positioned camera.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[command,invalidate]);

  useEffect(()=>{
    const canvas=gl.domElement;
    let sliding:{ id:number;x:number;y:number;lastX:number;lastY:number }|null=null;
    const interrupt=()=>{waypoints.current=[];destination.current=null;};
    const typing=(target:EventTarget|null)=>target instanceof HTMLElement &&
      (target.isContentEditable||Boolean(target.closest("input,textarea,select,[role=dialog],dialog[open]")));
    const clearKeys=()=>{input.current.dirs.clear();invalidate()};
    const down=(e:KeyboardEvent)=>{
      const key=keysByCode[e.code];if(!key||!input.current.enabled||typing(e.target)||e.metaKey||e.ctrlKey||e.altKey)return;
      e.preventDefault();input.current.dirs.add(key);interrupt();invalidate();
    };
    const up=(e:KeyboardEvent)=>{const key=keysByCode[e.code];if(key){input.current.dirs.delete(key);invalidate()}};
    const start=(e:PointerEvent)=>{
      if(!input.current.enabled||e.button!==0||!e.isPrimary)return;
      input.current.dragged=false;sliding={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY};
    };
    const move=(e:PointerEvent)=>{
      if(!sliding||sliding.id!==e.pointerId||!input.current.enabled)return;
      if(!input.current.dragged&&Math.hypot(e.clientX-sliding.x,e.clientY-sliding.y)<5)return;
      input.current.dragged=true;interrupt();
      pose.current.yaw-=(e.clientX-sliding.lastX)*.0034;
      pose.current.pitch=clamp(pose.current.pitch+(e.clientY-sliding.lastY)*.0031,-.62,.62);
      sliding.lastX=e.clientX;sliding.lastY=e.clientY;
      canvas.style.cursor="grabbing";invalidate();
    };
    const end=()=>{sliding=null;canvas.style.cursor=""};
    window.addEventListener("keydown",down);window.addEventListener("keyup",up);
    window.addEventListener("blur",clearKeys);
    window.addEventListener("pointermove",move);window.addEventListener("pointerup",end);window.addEventListener("pointercancel",end);
    canvas.addEventListener("pointerdown",start);
    return ()=>{
      window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);
      window.removeEventListener("blur",clearKeys);
      window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",end);window.removeEventListener("pointercancel",end);
      canvas.removeEventListener("pointerdown",start);
    };
  },[gl,input,invalidate]);

  useFrame(({clock},delta)=>{
    const dt=Math.min(.034,delta), p=pose.current;
    const held=input.current.dirs;
    let moveX=0,moveZ=0;
    if(input.current.enabled&&held.size){
      waypoints.current=[];destination.current=null;
      const right=Number(held.has("e"))-Number(held.has("w"));
      const forward=Number(held.has("n"))-Number(held.has("s"));
      const mag=Math.max(1,Math.hypot(right,forward));
      moveX=(Math.cos(p.yaw)*right-Math.sin(p.yaw)*forward)*dt*4.95/mag;
      moveZ=(-Math.sin(p.yaw)*right-Math.cos(p.yaw)*forward)*dt*4.95/mag;
      if(walkable(p.x+moveX,p.z))p.x+=moveX;
      if(walkable(p.x,p.z+moveZ))p.z+=moveZ;
    } else if(destination.current&&input.current.enabled) {
      const target=destination.current;
      const next=waypoints.current[0];
      let aim=target.yaw,pitch=target.pitch;
      if(next){
        const dx=next.x-p.x,dz=next.z-p.z,d=Math.hypot(dx,dz);
        const last=waypoints.current.length===1;
        if(d>.18){
          const heading=Math.atan2(-dx,-dz);
          const blend=last?THREE.MathUtils.smoothstep(d,1.2,4.2):1;
          aim=target.yaw+turn(target.yaw,heading)*blend;
          pitch=target.pitch*(1-blend)+.014*blend;
        }
        const step=Math.min(d,dt*(last?Math.max(1.05,Math.min(11.5,d*2.75)):11.5));
        if(d<.034){p.x=next.x;p.z=next.z;waypoints.current.shift()}
        else {p.x+=dx*step/d;p.z+=dz*step/d}
      }
      const arc=turn(p.yaw,aim);
      p.yaw+=arc*(1-Math.exp(-dt*5.9));
      p.pitch=THREE.MathUtils.damp(p.pitch,pitch,5.9,dt);
      if(!waypoints.current.length&&Math.abs(turn(p.yaw,target.yaw))<.002&&Math.abs(target.pitch-p.pitch)<.002)destination.current=null;
    }
    camera.rotation.set(p.pitch,p.yaw,0,"YXZ");
    camera.position.set(p.x,eye,p.z);
    if(clock.elapsedTime-lastReport.current>.06||!destination.current){
      drawPlan(p.x,p.z,p.yaw);lastReport.current=clock.elapsedTime;
    }
    if((held.size||destination.current)&&input.current.enabled)invalidate();
  });
  return null;
}

function ArtImage({id,width,height,y}:{id:number;width:number;height:number;y:number}) {
  const {gl,invalidate}=useThree();
  const source=useLoader(THREE.TextureLoader,photoSrc(id));
  useLayoutEffect(()=>{
    source.colorSpace=THREE.SRGBColorSpace;
    source.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());
    source.minFilter=THREE.LinearMipmapLinearFilter;
    source.magFilter=THREE.LinearFilter;
    source.needsUpdate=true;
    invalidate();
  },[source,gl,invalidate]);
  return <mesh position={[0,y,.109]}>
    <planeGeometry args={[width,height]} />
    <meshBasicMaterial map={source} toneMapped={false} />
  </mesh>;
}

const shadowVert=`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const washFragment=`
varying vec2 vUv;
uniform float lights;
void main(){
  float x=(vUv.x-.5)*lights*.94;
  float y=vUv.y;
  float beam=(fract(x+.5*lights)-.5)/(.72-.38*y);
  float spill=exp(-beam*beam*1.65-6.2*(y-.7)*(y-.7));
  float edge=smoothstep(0.,.25,min(vUv.x,1.-vUv.x))*smoothstep(.0,.15,min(y,1.-y));
  gl_FragColor=vec4(1.,.87,.67,edge*(.06+spill*.20));
}
`;
const shadowFrag=`
varying vec2 vUv;
void main(){
  vec2 edge=max(abs(vUv-.5)-vec2(.37,.36),vec2(0.));
  float a=(1.-smoothstep(.005,.13,length(edge)))*.48;
  gl_FragColor=vec4(.19,.15,.11,a);
  #include <colorspace_fragment>
}
`;
function Artwork({work,order,input,onOpen}:{work:GalleryWork;order:number;input:SharedInput;onOpen:(work:GalleryWork)=>void}){
  const {gl}=useThree();
  const [w,h]=dimensions(work);
  const margin=work.id===13?.055:.135;
  const width=w+margin*2, height=h+margin*2.22;
  const rail=.035;
  const click=(e:ThreeEvent<MouseEvent>)=>{
    if(input.current.dragged||!input.current.enabled)return;
    e.stopPropagation();gl.domElement.style.cursor="";onOpen(work);
  };
  const num = String(order+1).padStart(2,"0");
  return <group position={work.position} rotation={[0,work.yaw,0]}>
    <mesh position={[0,.18,-.052]} renderOrder={-1}>
      <planeGeometry args={[width+2.45,height+2.7]}/>
      <shaderMaterial vertexShader={shadowVert} fragmentShader={washFragment} transparent depthWrite={false}
        uniforms={{lights:{value:w>5.5?3:w>3.6?2:1}}} blending={THREE.AdditiveBlending}/>
    </mesh>
    <mesh position={[.034,-.07,-.042]} renderOrder={1}>
      <planeGeometry args={[width+.48,height+.58]} />
      <shaderMaterial vertexShader={shadowVert} fragmentShader={shadowFrag} depthWrite={false} transparent />
    </mesh>
    <group onClick={click} onPointerOver={(e)=>{
      e.stopPropagation();if(!input.current.dragged)gl.domElement.style.cursor="pointer";
    }} onPointerOut={()=>{if(!input.current.dragged)gl.domElement.style.cursor=""}}>
      <mesh position={[0,0,.024]}>
        <boxGeometry args={[width+rail*2,height+rail*2,.12]} />
        <meshStandardMaterial color="#342d26" roughness={.7} metalness={.12} />
      </mesh>
      <mesh position={[0,0,.092]}>
        <planeGeometry args={[width,height]} />
        <meshBasicMaterial color="#eee8db" toneMapped={false} />
      </mesh>
      <mesh position={[0,.01,.102]}>
        <planeGeometry args={[w+.025,h+.025]} />
        <meshBasicMaterial color="#302b25" toneMapped={false} />
      </mesh>
      <Suspense fallback={null}><ArtImage id={work.id} width={w} height={h} y={.01} /></Suspense>
    </group>
    <Placard position={[width*.5-.29,-height*.5-.21,-.038]} label={num} title={work.title} />
  </group>;
}

function Placard({position,label,title}:{position:[number,number,number];label:string;title:string}) {
  const texture=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=480;canvas.height=164;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#f6f0e6";ctx.fillRect(0,0,480,164);
    ctx.fillStyle="#292722";ctx.font="70px Georgia";ctx.fillText(label,23,99);
    ctx.font='500 42px "PingFang SC",sans-serif';ctx.fillText(title,146,74);
    ctx.fillStyle="#776f62";ctx.font="22px Georgia";ctx.fillText("ROVER    /    PHOTOGRAPHY",148,119);
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=4;
    return texture;
  },[label,title]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={position}>
    <planeGeometry args={[.58,.198]} />
    <meshBasicMaterial map={texture} toneMapped={false} />
  </mesh>;
}

const wallSigns = [
  {at:[0,5.78,4.11],yaw:0,label:"光   的   去   向",caption:"W H E R E    L I G H T    F A L L S",width:3.6},
  {at:[-5.27,4.52,4.11],yaw:0,label:"01   林间",caption:"AMONG TREES",width:1.48},
  {at:[5.27,4.52,4.11],yaw:0,label:"02   行旅",caption:"WANDERINGS",width:1.48},
  {at:[-6.89,4.88,-1.7],yaw:Math.PI/2,label:"01   林间",caption:"AMONG TREES",width:2.5},
  {at:[6.89,4.88,-1.7],yaw:-Math.PI/2,label:"02   行旅",caption:"WANDERINGS",width:2.5},
  {at:[0,5.04,-7.89],yaw:0,label:"03   暮色",caption:"AFTERLIGHT",width:2.7},
  {at:[0,2.86,-22.89],yaw:0,label:"03   暮色",caption:"AFTERLIGHT",width:2.4,light:true},
] satisfies {at:[number,number,number];yaw:number;label:string;caption:string;width:number;light?:boolean}[];

function WayfindingMark({at,yaw,label,caption,width,light}: (typeof wallSigns)[number]) {
  const print=useMemo(()=>{
    const board=document.createElement("canvas");board.width=1024;board.height=256;
    const ctx=board.getContext("2d")!;
    ctx.fillStyle=light?"#ffecd7":"#362e25";ctx.textAlign="center";
    ctx.font='500 114px Georgia, "Songti SC", serif';
    ctx.fillText(label,512,135);
    ctx.font="43px Georgia";ctx.fillText(caption,512,220);
    const t=new THREE.CanvasTexture(board);
    t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
    return t;
  },[label,caption,light]);
  useEffect(()=>()=>print.dispose(),[print]);
  return <mesh position={at} rotation={[0,yaw,0]}>
    <planeGeometry args={[width,width/4]}/>
    <meshBasicMaterial map={print} toneMapped={false} transparent depthWrite={false}/>
  </mesh>;
}

function supportsWebGL() {
  if (typeof document === "undefined") return false;
  try {
    const probe = document.createElement("canvas").getContext("webgl2");
    if (!probe) return false;
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch { return false; }
}

function QualityBudget() {
  const {setDpr,size}=useThree();
  useEffect(()=>{
    const pixels = Math.max(1,size.width*size.height);
    setDpr(Math.min(clamp(window.devicePixelRatio||1,1,2),Math.max(1,Math.sqrt(5_400_000/pixels))));
  },[setDpr,size.height,size.width]);
  return null;
}

function ContextMonitor({onLoss}:{onLoss:()=>void}) {
  const {gl}=useThree();
  useEffect(()=>{
    const lost=(e:Event)=>{e.preventDefault();onLoss()};
    gl.domElement.addEventListener("webglcontextlost",lost);
    return ()=>gl.domElement.removeEventListener("webglcontextlost",lost);
  },[gl,onLoss]);
  return null;
}

class CanvasBoundary extends Component<{children:ReactNode;fallback:ReactNode;onError:()=>void},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onError()}
  render(){return this.state.failed?this.props.fallback:this.props.children}
}

const paths = {
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16m6-14v16",
  list: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  prev: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  reset: "M3 10a9 9 0 1 1 2 8 M3 4v6h6",
  walk: "M3 12h17m-6-6 6 6-6 6",
  close: "M5 5l14 14M5 19 19 5",
};
function Icon({name}:{name:keyof typeof paths}) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

const entries=[["n","↑","向前"],["w","←","向左"],["s","↓","向后"],["e","→","向右"]] as const;

function Viewer({work,onClose,onNavigate}:{work:GalleryWork;onClose:()=>void;onNavigate:(delta:number)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const index=galleryWorks.findIndex((w)=>w.id===work.id);
  useEffect(()=>{
    const el=dialog.current;
    el?.showModal();
    return ()=>{if(el?.open)el.close()};
  },[]);
  return <dialog ref={dialog} className="gallery-viewer" aria-label={`观看摄影作品 ${String(index+1).padStart(2,"0")}`}
    onCancel={(e)=>{e.preventDefault();onClose()}}
    onClick={(e)=>{if(e.target===e.currentTarget)onClose()}}
    onKeyDown={(e)=>{
      if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();onNavigate(e.key==="ArrowLeft"?-1:1)}
    }}>
    <div className="gallery-viewer-inner">
      <header><span>{work.section}　/　{work.title}</span>
        <button type="button" onClick={onClose} aria-label="关闭作品预览" autoFocus>关闭 <span aria-hidden="true">×</span></button>
      </header>
      <figure>
        {/* eslint-disable-next-line @next/next/no-img-element -- Local, pre-optimized original-aspect display masters. */}
        <img key={work.id} src={photoSrc(work.id,"modal")} alt={work.alt} draggable={false} />
      </figure>
      <footer>
        <button type="button" onClick={()=>onNavigate(-1)}>上一件</button>
        <span aria-live="polite">{String(index+1).padStart(2,"0")} / {galleryWorks.length}</span>
        <button type="button" onClick={()=>onNavigate(1)}>下一件</button>
      </footer>
    </div>
  </dialog>;
}

function PlanDiagram({dot,active}:{dot:RefObject<SVGGElement|null>;active:AreaId}) {
  const {x0,x1,z0,z1}=planBounds;
  return <svg aria-label="中庭、三间展厅和回廊的平面图" role="img" className="gallery-map-svg"
    viewBox={`${x0} ${z0} ${x1-x0} ${z1-z0}`}>
    {galleryRooms.map(r=><g key={r.id}>
      <rect x={r.x0} y={r.z0} width={r.x1-r.x0} height={r.z1-r.z0}
        className={active===r.id?"gallery-map-room current":"gallery-map-room"}/>
      {r.code&&<text x={(r.x0+r.x1)/2} y={(r.z0+r.z1)/2+.58} textAnchor="middle">{r.id==="entry"?"入口":r.id==="atrium"?"中庭":r.code}</text>}
    </g>)}
    {galleryWalls.map((w,i)=><line key={i} x1={w.axis==="x"?w.at:w.from} y1={w.axis==="x"?w.from:w.at}
      x2={w.axis==="x"?w.at:w.to} y2={w.axis==="x"?w.to:w.at} stroke="#f4ecdb" strokeOpacity=".75" strokeWidth=".13"/>)}
    {galleryPortals.map((w,i)=><line key={i} x1={w.axis==="x"?w.at:w.from} y1={w.axis==="x"?w.from:w.at}
      x2={w.axis==="x"?w.at:w.to} y2={w.axis==="x"?w.to:w.at} stroke="#c1aa81" strokeOpacity=".85" strokeWidth=".11" strokeDasharray=".22 .21"/>)}
    {galleryObstacles.map((b,i)=><rect key={i} x={b.x0} y={b.z0} width={b.x1-b.x0} height={b.z1-b.z0} fill={b.kind==="garden"?"#89927b":"#a18c76"} opacity=".7"/>)}
    {galleryWorks.map(work=><rect key={work.id} width="2.35" height=".46" x="-1.175" y="-.23"
      transform={`translate(${work.position[0]} ${work.position[2]}) rotate(${-work.yaw*180/Math.PI}) translate(0 .35)`}
      fill="#dfb674" rx=".14" />)}
    <g ref={dot} transform={`translate(${entry.x} ${entry.z})`}><path d="M0-.82 .55 .65 0 .38-.55 .65Z" fill="#ffbf91" stroke="#32251b" strokeWidth=".10"/></g>
  </svg>;
}

export default function GalleryExperience() {
  const stage=useRef<HTMLDivElement>(null);
  const mapDot=useRef<SVGGElement>(null);
  const input=useRef<Inputs>({dirs:new Set(),enabled:true,dragged:false});
  const opener=useRef<HTMLElement|null>(null);
  const [command,setCommand]=useState<Command>({token:0,work:null});
  const [active,setActive]=useState(featured.id);
  const [selected,setSelected]=useState<GalleryWork|null>(null);
  const [indexOpen,setIndexOpen]=useState(false);
  const [planOpen,setPlanOpen]=useState(false);
  const [roomId,setRoomId]=useState<AreaId>("entry");
  const posRef=useRef({x:entry.x,z:entry.z,yaw:entry.yaw,room:"entry" as AreaId});
  const [lost,setLost]=useState(()=>!supportsWebGL());
  const [attempt,setAttempt]=useState(0);
  const [retryFailed,setRetryFailed]=useState(false);
  const invalidateRef=useRef<(()=>void)|null>(null);
  const drawPlan=useCallback((x:number,z:number,yaw:number)=>{
    const area=findGalleryRoom(x,z)?.id??posRef.current.room;
    if(area!==posRef.current.room)setRoomId(area);
    posRef.current={x,z,yaw,room:area};
    mapDot.current?.setAttribute("transform",`translate(${x} ${z}) rotate(${-yaw*180/Math.PI})`);
  },[]);
  useLayoutEffect(()=>{
    if(!planOpen)return;
    const {x,z,yaw}=posRef.current;
    mapDot.current?.setAttribute("transform",`translate(${x} ${z}) rotate(${-yaw*180/Math.PI})`);
  },[planOpen]);
  const openWork=useCallback((work:GalleryWork)=>{
    input.current.enabled=false;input.current.dirs.clear();
    opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setSelected(work);
  },[]);
  const closeWork=useCallback(()=>{
    setSelected(null);input.current.enabled=true;invalidateRef.current?.();
    requestAnimationFrame(()=>{
      const focus=opener.current;
      if(focus&&focus!==document.body&&document.contains(focus)){focus.focus({preventScroll:true});return}
      stage.current?.focus({preventScroll:true});
    });
  },[]);
  const direct=useCallback((work:GalleryWork|null)=>{
    setPlanOpen(false);setIndexOpen(false);
    input.current.dirs.clear();setCommand(c=>({token:c.token+1,work}));setActive(work?.id??featured.id);
  },[]);
  const visit=(area:AreaId)=>{
    input.current.dirs.clear();setCommand(c=>({token:c.token+1,work:null,area}));
    setActive(destinations[area]?.workId??featured.id);setPlanOpen(false);stage.current?.focus({preventScroll:true});
  };
  const current=galleryWorks.findIndex(w=>w.id===active);
  const walk=(delta:number)=>{
    const next=galleryWorks[(current+delta+galleryWorks.length)%galleryWorks.length];
    if(lost){setIndexOpen(false);setActive(next.id);return}
    direct(next);
  };
  const markLoss=useCallback(()=>{input.current.dirs.clear();setLost(true)},[]);
  const retry=()=>{
    if(!supportsWebGL()){setRetryFailed(true);return}
    setRetryFailed(false);setLost(false);setAttempt(n=>n+1);direct(null);
  };
  const toggleDir=(key:string,on:boolean)=>{
    if(on&&input.current.enabled)input.current.dirs.add(key);
    else input.current.dirs.delete(key);
    invalidateRef.current?.();
  };

  const print=galleryWorks[current];
  useEffect(()=>{
    const dismiss=(event:KeyboardEvent)=>{
      if(event.key==="Escape"&&!selected){setPlanOpen(false);setIndexOpen(false)}
    };
    window.addEventListener("keydown",dismiss);
    return ()=>window.removeEventListener("keydown",dismiss);
  },[selected]);

  return <div className="gallery-experience" ref={stage} tabIndex={-1}>
    {!lost?<CanvasBoundary key={attempt} onError={markLoss} fallback={null}>
      <Canvas className="gallery-world" dpr={dprRange} gl={rendererConfig} camera={viewportCamera}
        frameloop="demand" onCreated={({invalidate,gl})=>{
          invalidateRef.current=invalidate;
          gl.outputColorSpace=THREE.SRGBColorSpace;
        }} fallback={<div className="gallery-no-gl"><p>当前浏览器无法开启 3D。</p><button onClick={markLoss}>改为浏览作品</button></div>}>
        <color attach="background" args={["#777166"]} />
        <GalleryArchitecture />
        {wallSigns.map(sign=><WayfindingMark key={sign.at.join(",")} {...sign} />)}
        <QualityBudget />
        <ContextMonitor onLoss={markLoss} />
        <CameraRig input={input} command={command} drawPlan={drawPlan} />
        {galleryWorks.map((work,i)=><Artwork key={work.id} work={work} order={i} onOpen={openWork} input={input}/>)}
      </Canvas>
    </CanvasBoundary>:<div className="gallery-no-gl gallery-print-mode">
      <button className="gallery-featured-print" onClick={()=>openWork(print)} type="button" aria-label={`放大${print.title}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Local pre-optimized high-resolution image. */}
        <img src={photoSrc(print.id,"modal")} alt={print.alt} />
      </button>
      <div className="gallery-print-caption"><span aria-live="polite">{retryFailed?"此浏览器无法开启 3D":`静态观展 · ${galleryWorks.length} 件作品`}</span><button type="button" onClick={retry}>重试 3D</button></div>
    </div>}
    {!lost&&<div className="gallery-wayfinding">
      <button type="button" className="gallery-map-trigger" aria-expanded={planOpen} aria-controls="gallery-plan-panel"
        onClick={()=>{setPlanOpen(x=>!x);setIndexOpen(false)}}>
        <Icon name="map"/><span className="gallery-map-room-name" aria-live="polite">{galleryRooms.find(r=>r.id===roomId)?.label}</span><span>展厅地图</span>
      </button>
      {planOpen&&<section id="gallery-plan-panel" className="gallery-plan" aria-label="平面导览">
        <header><span>展厅地图</span><small>FLOOR PLAN</small></header>
        <PlanDiagram dot={mapDot} active={roomId} />
        <div className="gallery-plan-stops">{galleryRooms.filter(r=>r.id in destinations).map(r=>
          <button key={r.id} type="button" aria-current={r.id===roomId?"location":undefined}
            onClick={()=>visit(r.id)}>{r.id==="entry"||r.id==="atrium"?"":r.code+" "} {r.label}</button>)}</div>
      </section>}
    </div>}
    {indexOpen&&<section className="gallery-index" aria-label="作品目录">
      <header><span>光的去向 <small>作品目录　/　{galleryWorks.length}</small></span>
        <button onClick={()=>setIndexOpen(false)} aria-label="关闭作品目录"><Icon name="close"/></button></header>
      <div className="gallery-index-list">
        {galleryWorks.map((work,i)=><div className="gallery-index-row" key={work.id}>
          <button type="button" className="gallery-index-work" onClick={()=>openWork(work)}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Local static WEBP assets, loaded only when the index is opened. */}
            <img src={photoSrc(work.id)} width="180" height="126" loading="lazy" alt="" />
            <span><strong>{work.title}</strong><small>{String(i+1).padStart(2,"0")} / {work.section}</small></span>
          </button>
          {!lost&&<button type="button" className="gallery-go" onClick={()=>{direct(work);stage.current?.focus({preventScroll:true})}} aria-label={`前往第 ${i+1} 件作品`} title="前往作品所在展墙"><Icon name="walk"/></button>}
        </div>)}
      </div>
    </section>}
    <div className="gallery-controls" role="group" aria-label="展览导览">
      <button type="button" aria-label="作品目录" aria-expanded={indexOpen} onClick={()=>{setIndexOpen(x=>!x);setPlanOpen(false)}}>
        <Icon name="list"/><span>作品目录</span>
      </button>
      <div className="gallery-step">
        <button type="button" aria-label="前往上一件作品" onClick={()=>walk(-1)}><Icon name="prev"/></button>
        <button className="gallery-count" aria-label={`放大作品 ${print.title}`} onClick={()=>openWork(print)}>
          <strong>{String(current+1).padStart(2,"0")}</strong><i/> {galleryWorks.length}
        </button>
        <button type="button" aria-label="前往下一件作品" onClick={()=>walk(1)}><Icon name="next"/></button>
      </div>
      {!lost&&<button type="button" aria-label="回到序厅" title="回到序厅" onClick={()=>direct(null)}>
        <Icon name="reset"/><span>序厅</span>
      </button>}
    </div>
    {!lost&&<>
      <p className="gallery-hint">WASD 移动　·　拖动环顾　·　点击作品放大</p>
      <div className="gallery-touch" role="group" aria-label="触屏移动">
        {entries.map(([key,icon,label])=><button key={key} type="button" aria-label={label} data-direction={key}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);toggleDir(key,true)}}
          onPointerUp={()=>toggleDir(key,false)} onLostPointerCapture={()=>toggleDir(key,false)} onPointerCancel={()=>toggleDir(key,false)}>{icon}</button>)}
      </div>
    </>}
    {selected&&<Viewer work={selected} onClose={closeWork} onNavigate={delta=>{
      const i=galleryWorks.findIndex(x=>x.id===selected.id);
      setSelected(galleryWorks[(i+delta+galleryWorks.length)%galleryWorks.length]);
    }}/>}
  </div>;
}
