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

const eye = 1.62;
const featured = galleryWorks.find((work) => work.id === 13)!;
const entry = { x: 0, z: 7.9, yaw: 0, pitch: .016 };
const destinations:Partial<Record<AreaId,Pose>>={
  entry,atrium:{x:0,z:1,yaw:0,pitch:.09},
  west:{x:-7.35,z:2.65,yaw:1.47,pitch:.045},
  east:{x:7.65,z:-.65,yaw:-1.35,pitch:.04},
  north:{x:0,z:-13.32,yaw:0,pitch:.13},
};
const viewportCamera = { position: [entry.x, eye, entry.z] as [number, number, number], fov: 49, near: 0.075, far: 65 };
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
  const halfFov=THREE.MathUtils.degToRad(24.5);
  const ideal=clamp(Math.max(h/(2*Math.tan(halfFov)),w/(2*Math.tan(halfFov)*Math.max(aspect,.39)))*1.49,2.8,7.75);
  const [artX,artY,artZ]=work.position;
  let best:Pose|null=null,cost=Infinity;
  for(const shift of [0,.45,-.45,.85,-.85,1.2,-1.2]){
    for(let dist=2.25;dist<=8.3;dist+=.22){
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
      moveX=(Math.cos(p.yaw)*right-Math.sin(p.yaw)*forward)*dt*3.9/mag;
      moveZ=(-Math.sin(p.yaw)*right-Math.cos(p.yaw)*forward)*dt*3.9/mag;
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
        const step=Math.min(d,dt*(last?Math.max(1.05,Math.min(8.1,d*2.75)):8.1));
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
const shadowFrag=`
varying vec2 vUv;
void main(){
  vec2 edge=max(abs(vUv-.5)-vec2(.37,.36),vec2(0.));
  float a=(1.-smoothstep(.005,.14,length(edge)))*.26;
  gl_FragColor=vec4(.19,.15,.11,a);
  #include <colorspace_fragment>
}
`;
function Artwork({work,order,input,onOpen}:{work:GalleryWork;order:number;input:SharedInput;onOpen:(work:GalleryWork)=>void}){
  const {gl}=useThree();
  const [w,h]=dimensions(work);
  const margin=.103;
  const width=w+margin*2, height=h+margin*2.22;
  const rail=.041;
  const click=(e:ThreeEvent<MouseEvent>)=>{
    if(input.current.dragged||!input.current.enabled)return;
    e.stopPropagation();gl.domElement.style.cursor="";onOpen(work);
  };
  const num = String(order+1).padStart(2,"0");
  return <group position={work.position} rotation={[0,work.yaw,0]}>
    <mesh position={[.025,-.055,-.105]} renderOrder={1}>
      <planeGeometry args={[width+.48,height+.48]} />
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
    <Placard position={[width*.5-.15,-height*.5-.22,-.102]} label={num} />
  </group>;
}

function Placard({position,label}:{position:[number,number,number];label:string}) {
  const texture=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=192;canvas.height=88;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#e9e2d5";ctx.fillRect(0,0,192,88);
    ctx.fillStyle="#3a342d";ctx.font="35px Georgia";ctx.fillText(label,18,51);
    ctx.fillStyle="#736151";ctx.fillRect(72,24,98,3);ctx.fillRect(72,39,83,2);ctx.fillRect(72,54,93,2);
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    return texture;
  },[label]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={position}>
    <planeGeometry args={[.31,.142]} />
    <meshBasicMaterial map={texture} toneMapped={false} />
  </mesh>;
}

const wallSigns = [
  {room:"west" as const, at:[-4.492,3.63,-.35] as const, yaw:Math.PI/2},
  {room:"east" as const, at:[4.492,3.91,-1.275] as const, yaw:-Math.PI/2},
  {room:"north" as const, at:[0,3.48,-5.892] as const, yaw:0},
];
function WayfindingMark({room,at,yaw}: (typeof wallSigns)[number]) {
  const print=useMemo(()=>{
    const roomData=galleryRooms.find(r=>r.id===room)!;
    const board=document.createElement("canvas");board.width=640;board.height=138;
    const ctx=board.getContext("2d")!;
    ctx.fillStyle="#89725a";ctx.fillRect(7,27,110,2);
    ctx.fillStyle="#514338";ctx.font="48px Georgia";ctx.fillText(roomData.code,12,94);
    ctx.font='500 44px "Noto Sans CJK SC","PingFang SC",sans-serif';
    ctx.fillText(roomData.label,146,57);
    ctx.fillStyle="#73604d";ctx.font="24px Georgia";ctx.fillText(roomData.en.toUpperCase(),148,102);
    const t=new THREE.CanvasTexture(board);
    t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
    return t;
  },[room]);
  useEffect(()=>()=>print.dispose(),[print]);
  return <mesh position={[...at]} rotation={[0,yaw,0]}>
    <planeGeometry args={[1.64,.35]}/>
    <meshBasicMaterial map={print} toneMapped={false} alphaTest={.3}/>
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
      <header><span>{work.section} / {String(index+1).padStart(2,"0")}</span>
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
    <g ref={dot} transform={`translate(${entry.x} ${entry.z})`}><path d="M0-.82 .55 .65 0 .38-.55 .65Z" fill="#ffbf91" stroke="#32251b" strokeWidth=".10"/></g>
  </svg>;
}

export default function GalleryExperience() {
  const stage=useRef<HTMLDivElement>(null);
  const mapDot=useRef<SVGGElement>(null);
  const input=useRef<Inputs>({dirs:new Set(),enabled:true,dragged:false});
  const opener=useRef<HTMLElement|null>(null);
  const [command,setCommand]=useState<Command>({token:0,work:null});
  const [active,setActive]=useState<number|null>(null);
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
    input.current.dirs.clear();setCommand(c=>({token:c.token+1,work}));setActive(work?.id??null);
  },[]);
  const visit=(area:AreaId)=>{
    input.current.dirs.clear();setCommand(c=>({token:c.token+1,work:null,area}));
    setActive(null);setPlanOpen(false);stage.current?.focus({preventScroll:true});
  };
  const walk=(delta:number)=>{
    const i=galleryWorks.findIndex(x=>x.id===active);
    direct(galleryWorks[i<0?(delta>0?0:galleryWorks.length-1):(i+delta+galleryWorks.length)%galleryWorks.length]);
  };
  const markLoss=useCallback(()=>{input.current.dirs.clear();setLost(true)},[]);
  const retry=()=>{
    if(!supportsWebGL()){setRetryFailed(true);return}
    setRetryFailed(false);setLost(false);setAttempt(n=>n+1);setActive(null);setCommand(c=>({token:c.token+1,work:null}));
  };
  const toggleDir=(key:string,on:boolean)=>{
    if(on&&input.current.enabled)input.current.dirs.add(key);
    else input.current.dirs.delete(key);
    invalidateRef.current?.();
  };

  return <div className="gallery-experience" ref={stage} tabIndex={-1}>
    {!lost?<CanvasBoundary key={attempt} onError={markLoss} fallback={null}>
      <Canvas className="gallery-world" dpr={dprRange} gl={rendererConfig} camera={viewportCamera}
        frameloop="demand" onCreated={({invalidate,gl})=>{
          invalidateRef.current=invalidate;
          gl.outputColorSpace=THREE.SRGBColorSpace;
        }} fallback={<div className="gallery-no-gl"><p>当前浏览器无法开启 3D。</p><button onClick={markLoss}>改为浏览作品</button></div>}>
        <color attach="background" args={["#777166"]} />
        <GalleryArchitecture />
        {wallSigns.map(sign=><WayfindingMark key={sign.room} {...sign} />)}
        <QualityBudget />
        <ContextMonitor onLoss={markLoss} />
        <CameraRig input={input} command={command} drawPlan={drawPlan} />
        {galleryWorks.map((work,i)=><Artwork key={work.id} work={work} order={i} onOpen={openWork} input={input}/>)}
      </Canvas>
    </CanvasBoundary>:<div className="gallery-no-gl gallery-print-mode">
      <button className="gallery-featured-print" onClick={()=>openWork(featured)} type="button" aria-label="放大暮光下的山峰">
        {/* eslint-disable-next-line @next/next/no-img-element -- Local pre-optimized high-resolution image. */}
        <img src={photoSrc(featured.id,"modal")} alt={featured.alt} />
      </button>
      <div className="gallery-print-caption"><span aria-live="polite">{retryFailed?"此浏览器无法开启 3D":`静态观展 · ${galleryWorks.length} 件作品`}</span><button type="button" onClick={retry}>重试 3D</button></div>
    </div>}
    {!lost&&<div className="gallery-wayfinding">
      <button type="button" className="gallery-map-trigger" aria-expanded={planOpen} aria-controls="gallery-plan-panel"
        onClick={()=>{setPlanOpen(x=>!x);setIndexOpen(false)}}>
        <span className="gallery-map-room-name" aria-live="polite">{galleryRooms.find(r=>r.id===roomId)?.label}</span><span>平面图</span>
      </button>
      {planOpen&&<section id="gallery-plan-panel" className="gallery-plan" aria-label="平面导览">
        <PlanDiagram dot={mapDot} active={roomId} />
        <div className="gallery-plan-stops">{galleryRooms.filter(r=>r.id in destinations).map(r=>
          <button key={r.id} type="button" aria-current={r.id===roomId?"location":undefined}
            onClick={()=>visit(r.id)}>{r.id==="entry"||r.id==="atrium"?"":r.code+" "} {r.label}</button>)}</div>
      </section>}
    </div>}
    {indexOpen&&<section className="gallery-index" aria-label="作品目录">
      <header><span>作品目录 / {galleryWorks.length}</span><button onClick={()=>setIndexOpen(false)} aria-label="关闭作品目录">×</button></header>
      <div className="gallery-index-list">
        {galleryWorks.map((work,i)=><div className="gallery-index-row" key={work.id}>
          <button type="button" className="gallery-index-work" onClick={()=>openWork(work)}>
            {/* eslint-disable-next-line @next/next/no-img-element -- Local static WEBP assets, loaded only when the index is opened. */}
            <img src={photoSrc(work.id)} width="45" height="38" loading="lazy" alt="" />
            <span><strong>{work.alt}</strong><small>{String(i+1).padStart(2,"0")} / {work.section}</small></span>
          </button>
          {!lost&&<button type="button" className="gallery-go" onClick={()=>{direct(work);setIndexOpen(false);stage.current?.focus({preventScroll:true})}} aria-label={`前往第 ${i+1} 件作品`}>前往</button>}
        </div>)}
      </div>
    </section>}
    <div className="gallery-controls" role="group" aria-label="展览导览">
      <button type="button" aria-pressed={indexOpen} onClick={()=>{setIndexOpen(x=>!x);setPlanOpen(false)}}>作品目录</button>
      {!lost&&<>
        <button type="button" aria-label="前往上一件作品" onClick={()=>walk(-1)}>〈</button>
        <button type="button" aria-label="前往下一件作品" onClick={()=>walk(1)}>〉</button>
        <button type="button" onClick={()=>direct(null)}>回入口</button>
      </>}
    </div>
    {!lost&&<>
      <p className="gallery-hint"><span>WASD 移动 · 拖动环顾 · 点照片看大图</span><span>拖动环顾 · 点照片放大</span></p>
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
