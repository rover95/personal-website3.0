"use client";

/* eslint-disable react-hooks/immutability -- The WebGL renderer owns mutable camera, mesh and texture instances. */

import { Canvas, ThreeEvent, useFrame, useLoader, useThree } from "@react-three/fiber";
import {
  Component, ReactNode, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type RefObject,
} from "react";
import * as THREE from "three";
import { GalleryBook } from "./GalleryBook";
import { GalleryArchitecture } from "@/components/GalleryArchitecture";
import { PrintReflection } from "./SunsetWing";
import { airborne, jump, moveVisitor, type Movement } from "./galleryMotion";
import { galleryWorks, photoSrc, type GalleryWork } from "@/components/galleryConfig";
import {
  findGalleryRoom, floorHeight, galleryObstacles, galleryPortals, galleryRooms, galleryWalls, museumRoute,
  at, planBounds, roomFor, sightline, wallFor, walkable, type AreaId, type PlanPoint,
} from "@/components/galleryPlan";
import "./gallery-experience.css";

const eye = 1.72;
const featured = galleryWorks[0];
const openingPrint = galleryWorks.find(work=>work.file==="H05")!;
const entry = {x:2,z:1,yaw:0,pitch:.09};
const destinations:Record<AreaId,number> = {
  entry:1,west:5,city:12,people:13,arcade:28,sunset:28,
};
const fieldOfView = (aspect:number) => Math.max(48, Math.min(84, THREE.MathUtils.radToDeg(2*Math.atan(.33/aspect))));

function roomView(area:AreaId,aspect:number):Pose{
  if(area==="arcade")return {x:-2.4,z:13.6,yaw:1.78,pitch:.078};
  if(aspect>1.15){
    // Arrival views include neighbouring architecture. Individual print
    // navigation below remains straight on, with a full-frame portrait fit.
    const framing={
      sunset:["ember",.725,12.06,.6,.083],
      entry:["entry1",.31,15.65,.43,.084],
      west:["west6",.76,11.7,.546,.102],
      city:["city6",.18,10.9,.55,.064],
      people:["portraits",.73,7.68,.505,.052],
    } as const;
    const [key,offset,dist,target,pitch]=framing[area];
    const wall=wallFor(key),[x,z]=at(wall,offset,dist);
    const [tx,tz]=at(wall,target,.18);
    if(walkable(x,z)&&findGalleryRoom(x,z)?.id===area&&sightline({x,z},{x:tx,z:tz})){
      return {x,z,yaw:Math.atan2(x-tx,z-tz),pitch};
    }
  }
  return workPose(galleryWorks[destinations[area]-1],aspect);
}

const viewportCamera = { position: [entry.x, eye, entry.z] as [number, number, number], fov: 48, near: 0.075, far: 145 };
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
  // Keep the scale difference between a small street print and a large landscape.
  const fit = Math.max(h, w / Math.max(aspect,.35)) / (2 * Math.tan(halfFov));
  const nearest = THREE.MathUtils.lerp(3.95, 6.1, THREE.MathUtils.smoothstep(aspect,.5,1.25));
  const margin = aspect < .85
    ? THREE.MathUtils.lerp(1.78, 1.28, THREE.MathUtils.smoothstep(Math.max(w,h),2.8,5.1))
    : work.room==="sunset"?1.84:1.67;
  const ideal = clamp(fit * margin, nearest, 17.6);
  const [artX,artY,artZ]=work.position;
  let best:Pose|null=null,cost=Infinity;
  for(const shift of [0,.45,-.45,.85,-.85,1.2,-1.2]){
    for(let dist=2.25;dist<=18.3;dist+=.22){
      const x=artX+n.x*dist+n.z*shift,z=artZ+n.z*dist-n.x*shift;
      if(!walkable(x,z)||findGalleryRoom(x,z)?.id!==work.room)continue;
      const score=Math.abs(dist-ideal)+Math.abs(shift)*1.4;
      if(score<cost&&sightline({x,z},{x:artX,z:artZ})){
        cost=score;
        best={x,z,yaw:Math.atan2(x-artX,z-artZ),pitch:Math.atan2(artY-eye,Math.hypot(x-artX,z-artZ))};
      }
    }
  }
  return best??entry;
}

const turn=(from:number,to:number)=>THREE.MathUtils.euclideanModulo(to-from+Math.PI,tau)-Math.PI;

function CameraRig({input,command,drawPlan}:{input:SharedInput;command:Command;drawPlan:(x:number,z:number,yaw:number,manual:boolean)=>void}) {
  const {camera,gl,invalidate,size}=useThree();
  const pose=useRef<Pose>({...entry});
  const waypoints=useRef<PlanPoint[]>([]);
  const destination=useRef<Pose|null>(null);
  const lastReport=useRef(-1);
  const motion=useRef(false);
  const manual=useRef(false);
  const movement=useRef<Movement>({lift:0,velocity:0,running:false});
  const moving=useRef(false);
  const lastCommand=useRef<Command|null>(null);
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

  useLayoutEffect(()=>{
    const aspect=size.width/Math.max(1,size.height);
    const next=command.work===openingPrint||command.work===featured
      ? roomView(command.work.room,aspect)
      : command.work ? workPose(command.work,aspect) : roomView(command.area??"entry",aspect);
    const resized=lastCommand.current===command;
    if(resized&&manual.current)return;
    manual.current=false;
    movement.current.lift=movement.current.velocity=0;
    lastCommand.current=command;
    // For distant wings use a direct cut. Short guided walks still follow the portals.
    const far=Math.hypot(pose.current.x-next.x,pose.current.z-next.z)>30;
    if(motion.current||resized||command.token===0||far){Object.assign(pose.current,next);waypoints.current=[];destination.current=null;}
    else {
      const route=museumRoute(pose.current,next);
      const length=route.reduce((sum,p,i)=>{
        const previous=i===0?pose.current:route[i-1];
        return sum+Math.hypot(p.x-previous.x,p.z-previous.z);
      },0);
      if(!route.length||length>34){
        Object.assign(pose.current,next);waypoints.current=[];destination.current=null;
      }else{waypoints.current=route;destination.current=next}
    }
    invalidate();
  },[command,invalidate,size.width,size.height]);

  useEffect(()=>{
    const canvas=gl.domElement;
    let sliding:{ id:number;x:number;y:number;lastX:number;lastY:number }|null=null;
    const interrupt=()=>{manual.current=true;waypoints.current=[];destination.current=null;};
    const typing=(target:EventTarget|null)=>target instanceof HTMLElement &&
      (target.isContentEditable||Boolean(target.closest("input,textarea,select,[role=dialog],dialog[open]")));
    const stage=canvas.closest<HTMLElement>(".gallery-experience");
    const clearKeys=()=>{
      input.current.dirs.clear();
      movement.current={lift:floorHeight(pose.current.x,pose.current.z),velocity:0,running:false};
      sliding=null;
      canvas.style.cursor="";
      invalidate();
    };
    const down=(e:KeyboardEvent)=>{
      if(!input.current.enabled||typing(e.target)||e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
      movement.current.running=e.shiftKey;
      if(e.code==="Space"){
        // Leave Space available to activate focused controls with the keyboard.
        if(e.target instanceof Element&&e.target.closest("button,a,[role=button]"))return;
        e.preventDefault();
        if(e.repeat||!jump(pose.current,movement.current))return;
        interrupt();
        invalidate();
        return;
      }
      const key=keysByCode[e.code];
      if(!key)return;
      if(document.activeElement!==stage)stage?.focus({preventScroll:true});
      e.preventDefault();input.current.dirs.add(key);interrupt();invalidate();
    };
    const up=(e:KeyboardEvent)=>{
      movement.current.running=e.shiftKey;
      const key=keysByCode[e.code];if(key){input.current.dirs.delete(key);invalidate()}
    };
    const start=(e:PointerEvent)=>{
      if(!input.current.enabled||e.button!==0||!e.isPrimary)return;
      stage?.focus({preventScroll:true});
      input.current.dragged=false;sliding={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY};
    };
    const move=(e:PointerEvent)=>{
      if(!sliding||sliding.id!==e.pointerId||!input.current.enabled)return;
      if(!input.current.dragged&&Math.hypot(e.clientX-sliding.x,e.clientY-sliding.y)<5)return;
      input.current.dragged=true;interrupt();
      const horizontal=e.pointerType==="mouse"?1:-1;
      pose.current.yaw+=horizontal*(e.clientX-sliding.lastX)*.0034;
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
    const dt=Math.min(.065,delta), p=pose.current;
    const held=input.current.dirs, mover=movement.current;
    const inMotion=input.current.enabled&&(held.size>0||airborne(p,mover));
    if(inMotion){
      manual.current=true;
      waypoints.current=[];destination.current=null;
      // The first frame of an on-demand canvas can include seconds of idle time.
      moveVisitor(p,mover,held,Math.min(delta,moving.current ? .125 : 1/60));
    } else if(destination.current&&input.current.enabled) {
      const target=destination.current;
      const next=waypoints.current[0];
      let aim=target.yaw,pitch=target.pitch;
      if(next){
        const dx=next.x-p.x,dz=next.z-p.z,d=Math.hypot(dx,dz);
        const last=waypoints.current.length===1;
        if(d>.18){
          const heading=Math.atan2(-dx,-dz);
          const sameWallGroup=last&&findGalleryRoom(p.x,p.z)?.id===findGalleryRoom(target.x,target.z)?.id;
          const blend=sameWallGroup?0:last?THREE.MathUtils.smoothstep(d,1.2,4.2):1;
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
    moving.current=inMotion&&(held.size>0||airborne(p,mover));
    camera.rotation.set(p.pitch,p.yaw,0,"YXZ");
    camera.position.set(p.x,eye+mover.lift,p.z);
    if(clock.elapsedTime-lastReport.current>.06||!destination.current){
      drawPlan(p.x,p.z,p.yaw,manual.current);lastReport.current=clock.elapsedTime;
    }
    if(moving.current||(destination.current&&input.current.enabled))invalidate();
  });
  return null;
}

function ArtImage({work,width,height,y}:{work:GalleryWork;width:number;height:number;y:number}) {
  const {gl,invalidate}=useThree();
  const source=useLoader(THREE.TextureLoader,photoSrc(work.id,width>8||work===openingPrint?"modal":"wall"));
  useLayoutEffect(()=>{
    source.colorSpace=THREE.SRGBColorSpace;
    source.anisotropy=Math.min(8,gl.capabilities.getMaxAnisotropy());
    source.minFilter=THREE.LinearMipmapLinearFilter;
    source.magFilter=THREE.LinearFilter;
    source.needsUpdate=true;
    invalidate();
  },[source,gl,invalidate]);
  return <><mesh position={[0,y,.109]}>
    <planeGeometry args={[width,height]} />
    <meshBasicMaterial map={source} toneMapped={false} />
  </mesh>
    {work.room==="sunset"&&<PrintReflection photo={source} width={width} height={height} origin={work.position} yaw={work.yaw}/>}
  </>;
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
  const margin = work.room==="sunset" ? .041 : work === featured ? .055 : work.aspect > 2 ? .08 : Math.min(.125,Math.max(w,h)*.06);
  const width=w+margin*2, height=h+margin*2.22;
  const rail=.035;
  const onPanel = wallFor(work.wall).kind==="screen";
  const washHeight = onPanel ? height+.7 : height+2.7;
  const click=(e:ThreeEvent<MouseEvent>)=>{
    if(input.current.dragged||!input.current.enabled)return;
    e.stopPropagation();gl.domElement.style.cursor="";onOpen(work);
  };
  const num = String(order+1).padStart(2,"0");
  return <group position={work.position} rotation={[0,work.yaw,0]}>
    {work.room!=="sunset"&&<mesh position={[0,onPanel?0:.18,-.052]} renderOrder={-1}>
      <planeGeometry args={[Math.min(width+1.8,wallFor(work.wall).length),washHeight]}/>
      <shaderMaterial vertexShader={shadowVert} fragmentShader={washFragment} transparent depthWrite={false}
        uniforms={{lights:{value:w>5.5?3:w>3.6?2:1}}} blending={THREE.AdditiveBlending}/>
    </mesh>}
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
      <Suspense fallback={null}><ArtImage work={work} width={w} height={h} y={.01} /></Suspense>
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
    ctx.fillStyle="#776f62";ctx.font="22px Georgia";ctx.fillText("ROVELAST    /    PHOTO",148,119);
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

function WallLettering({name,fraction,heading,translation,edition,width,y}:{
  name:string;fraction:number;heading:string;translation:string;edition:string;width:number;y:number;
}){
  const wall=wallFor(name),[x,z]=at(wall,fraction,.135);
  const texture=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=1024;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#ebbc8c";
    ctx.font="44px Georgia";ctx.fillText(edition,63,181);
    ctx.fillRect(65,254,122,4);
    ctx.fillStyle="#fff3dd";ctx.font='500 265px "Songti SC", SimSun, serif';
    ctx.fillText(heading,43,589,934);
    ctx.font="italic 104px Georgia";ctx.fillText(translation,59,748,906);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
    return map;
  },[heading,translation,edition]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={[x,y,z]} rotation={[0,wall.yaw,0]}>
    <planeGeometry args={[width,width]}/>
    <meshBasicMaterial map={texture} toneMapped={false} transparent depthWrite={false}/>
  </mesh>;
}
const wallSigns=galleryPortals.flatMap(p=>[false,true].map(reverse=>{
  const r=roomFor(reverse?p.room:p.to);
  const [x,z]=at(p,.5,reverse?-.123:.123);
  return {at:[x,p.height+.414,z] as [number,number,number],yaw:p.yaw+(reverse?Math.PI:0),
    label:r.label,caption:r.en.toUpperCase(),light:true,width:2.46};
}));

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
  expand: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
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

const roomStops = galleryRooms.map(room => {
  const ids = galleryWorks.filter(work => work.room === room.id).map(work => String(work.id).padStart(2,"0"));
  return { ...room, range: ids.length > 1 ? `${ids[0]} – ${ids.at(-1)}` : ids[0]??"步道" };
});

function positionMarker(dot:SVGGElement|null,x:number,z:number,yaw:number) {
  if(!dot)return;
  dot.setAttribute("transform",`translate(${x} ${z}) rotate(${-yaw*180/Math.PI})`);
  // Keep the two-character room names clear of the marker, in map units.
  const clearance=6.8;
  dot.ownerSVGElement?.querySelectorAll("text").forEach(label=>{
    const dx=x-Number(label.getAttribute("x")), dz=z-Number(label.getAttribute("y"));
    const near=Math.abs(dx)<clearance&&Math.abs(dz)<4.5;
    const shift=near ? dx+(dx<=0?clearance:-clearance) : 0;
    if(shift)label.setAttribute("transform",`translate(${shift} 0)`);
    else label.removeAttribute("transform");
  });
}

function PlanDiagram({dot,active,onVisit}:{dot:RefObject<SVGGElement|null>;active:AreaId;onVisit:(area:AreaId)=>void}) {
  const {x0,x1,z0,z1}=planBounds;
  return <svg aria-label="远处有人平面图，回廊连接山野、序厅、人物及夕阳厅" role="img" className="gallery-map-svg"
    viewBox={`${x0} ${z0} ${x1-x0} ${z1-z0}`}>
    {galleryRooms.map(r=><polygon key={r.id} points={r.outline.map(p=>p.join(",")).join(" ")}
      onClick={()=>onVisit(r.id)} data-hall={r.id}
      className={active===r.id?"gallery-map-room current":"gallery-map-room"}><title>{r.label}</title></polygon>)}
    {galleryWalls.map(w=><line key={w.key} x1={w.a[0]} y1={w.a[1]} x2={w.b[0]} y2={w.b[1]}
      stroke={w.kind==="glass"?"#85bdbe":"#fff0dd"} opacity={w.kind==="screen"?.58:.69}
      strokeWidth={w.kind==="screen"?.42:.33}/>)}
    {galleryPortals.map(p=><line key={p.key} x1={p.a[0]} y1={p.a[1]} x2={p.b[0]} y2={p.b[1]}
      stroke="#dfba92" strokeDasharray=".4 .55" strokeWidth=".26"/>)}
    {galleryObstacles.map((b,i)=>b.kind==="tree"
      ?<circle key={i} cx={b.x} cy={b.z} r={b.width*.6} fill="#96aa7e"/>
      :<rect key={i} x={-b.width/2} y={-b.depth/2} width={b.width} height={b.depth}
        transform={`translate(${b.x} ${b.z}) rotate(${-b.yaw*180/Math.PI})`} fill="#b69a77"/>)}
    {galleryWorks.map(work=><rect key={work.id} width={dimensions(work)[0]} height=".79" x={-dimensions(work)[0]/2} y="-.395"
      transform={`translate(${work.position[0]} ${work.position[2]}) rotate(${-work.yaw*180/Math.PI}) translate(0 .69)`}
      fill="#ffbe7c" rx=".24" />)}
    {galleryRooms.map(r=><text key={r.id} x={r.center[0]} y={r.center[1]} textAnchor="middle">{r.label}</text>)}
    <g ref={dot} transform={`translate(${entry.x} ${entry.z})`}>
      <circle r="2.15" fill="#39201e" stroke="#ffc496" strokeWidth=".22"/>
      <path d="M0-1.52 1.15 1.17 0 .71-1.15 1.17Z" fill="#ffca92"/>
    </g>
  </svg>;
}

export default function GalleryExperience() {
  const stage=useRef<HTMLDivElement>(null);
  const mapDot=useRef<SVGGElement>(null);
  const input=useRef<Inputs>({dirs:new Set(),enabled:true,dragged:false});
  const opener=useRef<HTMLElement|null>(null);
  const [command,setCommand]=useState<Command>({token:0,work:null,area:"sunset"});
  const [active,setActive]=useState(openingPrint.id);
  const [selected,setSelected]=useState<GalleryWork|null>(null);
  const [indexOpen,setIndexOpen]=useState(false);
  const [bookSection,setBookSection]=useState<GalleryWork["section"]>();
  const [planOpen,setPlanOpen]=useState(false);
  const [roomId,setRoomId]=useState<AreaId>("sunset");
  const posRef=useRef<PlanPoint & {yaw:number;room:AreaId}>({...entry,room:"sunset"});
  const [lost,setLost]=useState(()=>!supportsWebGL());
  const [attempt,setAttempt]=useState(0);
  const [retryFailed,setRetryFailed]=useState(false);
  const invalidateRef=useRef<(()=>void)|null>(null);
  const drawPlan=useCallback((x:number,z:number,yaw:number,manual:boolean)=>{
    const area=findGalleryRoom(x,z)?.id??posRef.current.room;
    if(area!==posRef.current.room)setRoomId(area);
    // Keep the label and next/previous controls in step with a free walk.
    if(manual&&area!=="arcade"){
      let nearest=destinations[area], best=Infinity;
      for(const piece of galleryWorks){
        if(piece.room!==area)continue;
        const dx=x-piece.position[0], dz=z-piece.position[2];
        if(dx*Math.sin(piece.yaw)+dz*Math.cos(piece.yaw)<=0)continue;
        const angle=Math.abs(turn(yaw,Math.atan2(dx,dz)));
        const score=angle+.009*Math.hypot(dx,dz);
        if(score<best&&sightline({x,z},{x:piece.position[0],z:piece.position[2]})){best=score;nearest=piece.id}
      }
      setActive(nearest);
    }
    posRef.current={x,z,yaw,room:area};
    positionMarker(mapDot.current,x,z,yaw);
  },[]);
  useLayoutEffect(()=>{
    if(!planOpen)return;
    const {x,z,yaw}=posRef.current;
    positionMarker(mapDot.current,x,z,yaw);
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
    setActive(destinations[area]);setPlanOpen(false);stage.current?.focus({preventScroll:true});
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
    setRetryFailed(false);setLost(false);setAttempt(n=>n+1);direct(galleryWorks[current]);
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

  const location=galleryRooms.find(r=>r.id===(lost?print.room:roomId))!;
  return <div className="gallery-experience" ref={stage} tabIndex={-1} data-room={location.id}>
    {!lost?<CanvasBoundary key={attempt} onError={markLoss} fallback={null}>
      <Canvas className="gallery-world" dpr={dprRange} gl={rendererConfig} camera={viewportCamera}
        frameloop="demand" onCreated={({invalidate,gl})=>{
          invalidateRef.current=invalidate;
          gl.outputColorSpace=THREE.SRGBColorSpace;
        }} fallback={<div className="gallery-no-gl"><p>当前浏览器无法开启 3D。</p><button onClick={markLoss}>改为浏览作品</button></div>}>
        <color attach="background" args={["#777166"]} />
        <GalleryArchitecture />
        <WallLettering name="ember" fraction={.169} y={2.76} width={3.45} heading="夕 阳" translation="Afterglow" edition="05    /    28 — 36"/>
        <WallLettering name="entry1" fraction={.134} y={2.84} width={3.84} heading="远处有人" translation="Someone in the Distance" edition="R O V E L A S T"/>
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
    <nav className="gallery-room-nav" aria-label="选择展厅">
      {galleryRooms.filter(r=>!lost||r.id!=="arcade").map(room=><button type="button" key={room.id} aria-current={location.id===room.id?"location":undefined}
        onClick={()=>visit(room.id)}>{room.id==="sunset"&&<svg viewBox="0 0 22 18" width="21" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M1 12h20M5 15h12M11 1v3M3 4l2 2m14-2-2 2"/><path d="M5 12a6 6 0 0 1 12 0" fill="currentColor" />
        </svg>}{room.label}</button>)}
    </nav>
    <div className="gallery-wayfinding">
      <div className="gallery-tools">
        <button type="button" aria-haspopup="dialog" aria-label="作品图录"
          onClick={()=>{input.current.dirs.clear();setBookSection(location.id==="arcade"?"夕阳":print.section);setIndexOpen(true);setPlanOpen(false)}}>
          <Icon name="list"/>图录
        </button>
        {!lost&&<button type="button" className="gallery-map-trigger" aria-label="展厅地图" aria-expanded={planOpen}
          aria-controls="gallery-plan-panel" onClick={()=>setPlanOpen(x=>!x)}>
          <Icon name="map"/>地图
        </button>}
      </div>
      {!lost&&planOpen&&<section id="gallery-plan-panel" className="gallery-plan" aria-label="平面导览">
        <header><span>展厅地图</span><small>FLOOR PLAN</small></header>
        <PlanDiagram dot={mapDot} active={roomId} onVisit={visit} />
        <div className="gallery-plan-stops">{roomStops.map(r=>
          <button key={r.id} type="button" aria-current={r.id===roomId?"location":undefined}
            onClick={()=>visit(r.id)}>{r.label}<small>{r.range}</small></button>)}</div>
      </section>}
    </div>
    {indexOpen&&<GalleryBook initialSection={bookSection} onClose={()=>setIndexOpen(false)} onOpen={openWork}
      onVisit={lost?undefined:work=>{direct(work);stage.current?.focus({preventScroll:true})}}/>}
    <div className="gallery-location">
      <span>{location.label}</span><em lang="en">{location.en}</em>
    </div>
    {location.id==="arcade" ? <div className="gallery-controls gallery-passages" role="group" aria-label="回廊出口">
      <button type="button" onClick={()=>visit("west")}>山野</button>
      <button type="button" onClick={()=>visit("sunset")}>进入夕阳厅 <Icon name="next"/></button>
      <button type="button" onClick={()=>visit("people")}>人物</button>
    </div> : <div className="gallery-controls" role="group" aria-label="展览导览">
      <button type="button" aria-label="前往上一件作品" onClick={()=>walk(-1)}><Icon name="prev"/></button>
      <button className="gallery-count" aria-label={`放大作品 ${print.title}`} onClick={()=>openWork(print)}>
        <small>{String(current+1).padStart(2,"0")} / {galleryWorks.length}</small>
        <strong>{print.title}</strong><Icon name="expand"/>
      </button>
      <button type="button" aria-label="前往下一件作品" onClick={()=>walk(1)}><Icon name="next"/></button>
    </div>}
    {!lost&&<>
      <p className="gallery-hint">
        <span>WASD</span> 移动　·　按住 <span>Shift</span> 跑动　·　空格跳跃<br/>
        拖动环顾　·　点击照片放大
      </p>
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
