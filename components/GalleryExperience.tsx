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
import { galleryWorks, photoSrc, type GalleryWork } from "@/components/galleryConfig";
import {
  findGalleryRoom, galleryObstacles, galleryPortals, galleryRooms, galleryWalls, museumRoute,
  facets, planBounds, rectangularRooms, sunset, walkable, type AreaId, type PlanPoint,
} from "@/components/galleryPlan";
import "./gallery-experience.css";

const eye = 1.72;
const featured = galleryWorks[0];
const openingPrint = galleryWorks.find(work=>work.source==="H05")!;
const entry = { x: 0, z: 5.85, yaw: 0, pitch: .145 };
const destinations: Record<AreaId, Pose & {workId:number}> = {
  entry: {...entry, workId:featured.id},
  west: {x:-19.6,z:-2.48,yaw:Math.PI/2,pitch:.09,workId:6},
  alley: {x:-17.34,z:-18.6,yaw:0,pitch:.023,workId:12},
  north: {x:2.64,z:-17.64,yaw:-.038,pitch:.09,workId:14},
  market: {x:19.25,z:-19.26,yaw:-1.36,pitch:0,workId:16},
  east: {x:23.38,z:-.55,yaw:-Math.PI+.025,pitch:.06,workId:25},
  arcade: {x:16.45,z:20.02,yaw:1.78,pitch:.067,workId:openingPrint.id},
  sunset: {x:0,z:sunset.z+1.3,yaw:Math.PI,pitch:.105,workId:openingPrint.id},
};
const fieldOfView = (aspect:number) => Math.max(48, Math.min(84, THREE.MathUtils.radToDeg(2*Math.atan(.33/aspect))));

// Leave room for the introductory text on wide screens. On narrower displays
// the complete photograph takes priority, with the title in the site header.
function foyerView(aspect: number): Pose {
  const halfWidth = aspect * Math.tan(THREE.MathUtils.degToRad(fieldOfView(aspect) / 2));
  const [x, y, z] = featured.position;
  const portrait = aspect < 1.2;
  const distance = portrait ? Math.min(17.8, 5.05 / halfWidth) : Math.max(entry.z-z, 9.35 / halfWidth);
  return { x: portrait ? x : 0, z: z + distance, yaw: 0, pitch: Math.atan2(y-eye, distance) };
}

function roomView(area:AreaId,aspect:number):Pose{
  if(area==="entry")return foyerView(aspect);
  const pose=destinations[area];
  if(area==="sunset"){
    const span=aspect*Math.tan(THREE.MathUtils.degToRad(fieldOfView(aspect)/2));
    const distance=clamp(4.15/span,12.3,16.75);
    return {...pose,z:openingPrint.position[2]-distance,pitch:Math.atan2(openingPrint.position[1]-eye,distance)};
  }
  return pose;
}

const viewportCamera = { position: [entry.x, eye, entry.z] as [number, number, number], fov: 48, near: 0.075, far: 85 };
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
  const nearest = THREE.MathUtils.lerp(3.95, 5.75, THREE.MathUtils.smoothstep(aspect,.5,1.25));
  const margin = aspect < .85
    ? THREE.MathUtils.lerp(1.78, 1.28, THREE.MathUtils.smoothstep(Math.max(w,h),2.8,5.1))
    : 1.48;
  const ideal = clamp(fit * margin, nearest, 17.6);
  const [artX,artY,artZ]=work.position;
  let best:Pose|null=null,cost=Infinity;
  for(const shift of [0,.45,-.45,.85,-.85,1.2,-1.2]){
    for(let dist=2.25;dist<=18.3;dist+=.22){
      const x=artX+n.x*dist+n.z*shift,z=artZ+n.z*dist-n.x*shift;
      if(!walkable(x,z)||findGalleryRoom(x,z)?.id!==work.room)continue;
      const score=Math.abs(dist-ideal)+Math.abs(shift)*1.4;
      if(score<cost){
        cost=score;
        best={x,z,yaw:Math.atan2(x-artX,z-artZ),pitch:Math.atan2(artY-eye,Math.hypot(x-artX,z-artZ))};
      }
    }
  }
  return best??destinations[work.room];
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
    const next=command.work ? workPose(command.work,aspect) : roomView(command.area??"entry",aspect);
    const resized=lastCommand.current===command;
    if(resized&&manual.current)return;
    manual.current=false;
    lastCommand.current=command;
    // For distant wings use a direct cut. Short guided walks still follow the portals.
    const far=Math.hypot(pose.current.x-next.x,pose.current.z-next.z)>30;
    if(motion.current||resized||command.token===0||far){Object.assign(pose.current,next);waypoints.current=[];destination.current=null;}
    else {waypoints.current=museumRoute(pose.current,next);destination.current=waypoints.current.length?next:null;}
    invalidate();
  },[command,invalidate,size.width,size.height]);

  useEffect(()=>{
    const canvas=gl.domElement;
    let sliding:{ id:number;x:number;y:number;lastX:number;lastY:number }|null=null;
    const interrupt=()=>{manual.current=true;waypoints.current=[];destination.current=null;};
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
    const dt=Math.min(.065,delta), p=pose.current;
    const held=input.current.dirs;
    let moveX=0,moveZ=0;
    if(input.current.enabled&&held.size){
      manual.current=true;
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
          const inRoundRoom=target.z>24.6 && p.z>24.6;
          const blend=inRoundRoom?0:last?THREE.MathUtils.smoothstep(d,1.2,4.2):1;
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
      drawPlan(p.x,p.z,p.yaw,manual.current);lastReport.current=clock.elapsedTime;
    }
    if((held.size||destination.current)&&input.current.enabled)invalidate();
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
  const margin = work.room==="sunset" ? .064 : work === featured ? .055 : work.aspect > 2 ? .08 : .125;
  const width=w+margin*2, height=h+margin*2.22;
  const rail=.035;
  const onPanel = work.id===9 || work.id===23;
  const washHeight = onPanel ? height+.7 : height+2.7;
  const click=(e:ThreeEvent<MouseEvent>)=>{
    if(input.current.dragged||!input.current.enabled)return;
    e.stopPropagation();gl.domElement.style.cursor="";onOpen(work);
  };
  const num = String(order+1).padStart(2,"0");
  return <group position={work.position} rotation={[0,work.yaw,0]}>
    {work.room!=="sunset"&&<mesh position={[0,onPanel?0:.18,-.052]} renderOrder={-1}>
      <planeGeometry args={[width+2.45,washHeight]}/>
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

function ExhibitionTitle() {
  const texture=useMemo(()=>{
    const board=document.createElement("canvas");
    board.width=board.height=1536;
    const ctx=board.getContext("2d")!;
    const line=(text:string,y:number,font:string,color="#fcf1d9")=>{
      ctx.fillStyle=color;ctx.font=font;ctx.fillText(text,104,y,1328);
    };
    line("R O V E L A S T     /     P H O T O G R A P H Y",222,"48px Georgia","#dfc59d");
    line("远 处 有 人",589,'500 244px "Songti SC", "Noto Serif CJK SC", serif');
    line("Someone in the Distance",737,"italic 99px Georgia");
    ctx.fillStyle="#dcb582";ctx.fillRect(106,933,157,6);
    line("山坡上，一人停在半路。",1136,'76px "Songti SC", serif');
    line("街角，两个人并肩走远。",1270,'76px "Songti SC", serif');
    const map=new THREE.CanvasTexture(board);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
    return map;
  },[]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <mesh position={[-6.14,3.91,-7.885]}>
    <planeGeometry args={[5.04,5.04]}/>
    <meshBasicMaterial map={texture} toneMapped={false} transparent depthWrite={false}/>
  </mesh>;
}

const wallSigns = [
  {at:[-9.29,5.9,-3.82],yaw:Math.PI/2,label:"01   山野",caption:"LANDSCAPES",width:3.4},
  {at:[7.51,5.88,-7.89],yaw:0,label:"02   城中",caption:"IN THE CITY",width:2.15,light:true},
  {at:[9.29,5.9,-3.82],yaw:-Math.PI/2,label:"03   光影",caption:"LIGHT AND SHADOW",width:3.4},
  {at:[-16,4.35,-7.89],yaw:0,label:"02   街巷",caption:"OLD STREETS",width:2.95},
  {at:[15.9,4.35,-7.89],yaw:0,label:"02   夜街",caption:"AFTER DARK",width:2.95,light:true},
  {at:[-9.89,4.45,-16.55],yaw:Math.PI/2,label:"街 巷",caption:"OLD STREETS",width:2.8},
  {at:[9.89,4.45,-16.55],yaw:-Math.PI/2,label:"夜 街",caption:"AFTER DARK",width:2.8},
  {at:[-21.65,2.43,.89],yaw:Math.PI,label:"01   山野",caption:"LANDSCAPES",width:3.8},
  {at:[18.71,2.1,2.4],yaw:Math.PI/2,label:"03   光影",caption:"LIGHT AND SHADOW",width:3.45,light:true},
  {at:[-1.2,3.4,-8.11],yaw:Math.PI,label:"02   城中",caption:"IN THE CITY",width:5.1},
  {at:[0,6.72,10.89],yaw:Math.PI,label:"04   夕阳",caption:"AFTERGLOW",width:5.45},
  {at:[0,6.48,24.74],yaw:0,label:"回 廊",caption:"ARCADE",width:4.4,light:true},
  {at:[-21.9,4.34,14.38],yaw:Math.PI,label:"←  夕 阳",caption:"VIA THE ARCADE",width:2.7},
  {at:[17.5,4.33,16.39],yaw:Math.PI,label:"夕 阳  →",caption:"VIA THE ARCADE",width:2.7,light:true},
  {at:[-11.8,2.73,18.12],yaw:0,label:"←  山 野",caption:"LANDSCAPES",width:4.6},
  {at:[10.3,2.73,18.12],yaw:0,label:"光 影  →",caption:"LIGHT AND SHADOW",width:4.6},
  {at:[-23.39,2.35,21.3],yaw:Math.PI/2,label:"山 野  →",caption:"LANDSCAPES",width:3.8},
  {at:[18.89,2.35,21.3],yaw:-Math.PI/2,label:"←  光 影",caption:"LIGHT AND SHADOW",width:3.8},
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

function PlanDiagram({dot,active}:{dot:RefObject<SVGGElement|null>;active:AreaId}) {
  const {x0,x1,z0,z1}=planBounds;
  return <svg aria-label="远处有人展厅平面图，南侧回廊通向十边形夕阳厅" role="img" className="gallery-map-svg"
    viewBox={`${x0} ${z0} ${x1-x0} ${z1-z0}`}>
    {rectangularRooms.map(r=><rect key={r.id+":"+r.z0+":"+r.x0} x={r.x0} y={r.z0} width={r.x1-r.x0} height={r.z1-r.z0}
        className={active===r.id?"gallery-map-room current":"gallery-map-room"}/>)}
    <polygon points={facets.map(({corner})=>`${corner.x},${corner.z}`).join(" ")}
      className={active==="sunset"?"gallery-map-room current":"gallery-map-room"} stroke="#ffc38b" strokeWidth=".2" />
    {galleryRooms.map(r=><text key={r.id} x={(r.x0+r.x1)/2} y={(r.z0+r.z1)/2+(r.id==="arcade"?0:r.id==="sunset"?5.1:1.85)} textAnchor="middle">{r.label}</text>)}
    {galleryWalls.map((w,i)=><line key={i} x1={w.axis==="x"?w.at:w.from} y1={w.axis==="x"?w.from:w.at}
      x2={w.axis==="x"?w.at:w.to} y2={w.axis==="x"?w.to:w.at} stroke="#f4ecdb" strokeOpacity=".75" strokeWidth=".13"/>)}
    {galleryPortals.map((w,i)=><line key={i} x1={w.axis==="x"?w.at:w.from} y1={w.axis==="x"?w.from:w.at}
      x2={w.axis==="x"?w.at:w.to} y2={w.axis==="x"?w.to:w.at} stroke="#c1aa81" strokeOpacity=".85" strokeWidth=".11" strokeDasharray=".22 .21"/>)}
    {galleryObstacles.map((b,i)=><rect key={i} x={b.x0} y={b.z0} width={b.x1-b.x0} height={b.z1-b.z0} fill={b.kind==="garden"?"#89927b":"#a18c76"} opacity=".7"/>)}
    {galleryWorks.map(work=><rect key={work.id} width={dimensions(work)[0]} height=".55" x={-dimensions(work)[0]/2} y="-.275"
      transform={`translate(${work.position[0]} ${work.position[2]}) rotate(${-work.yaw*180/Math.PI}) translate(0 .35)`}
      fill="#dfb674" rx=".14" />)}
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
  const posRef=useRef<PlanPoint & {yaw:number;room:AreaId}>({...destinations.sunset,room:"sunset"});
  const [lost,setLost]=useState(()=>!supportsWebGL());
  const [attempt,setAttempt]=useState(0);
  const [retryFailed,setRetryFailed]=useState(false);
  const invalidateRef=useRef<(()=>void)|null>(null);
  const drawPlan=useCallback((x:number,z:number,yaw:number,manual:boolean)=>{
    const area=findGalleryRoom(x,z)?.id??posRef.current.room;
    if(area!==posRef.current.room)setRoomId(area);
    // Keep the label and next/previous controls in step with a free walk.
    if(manual&&area!=="arcade"){
      let nearest=destinations[area].workId, best=Infinity;
      for(const piece of galleryWorks){
        if(piece.room!==area)continue;
        const dx=x-piece.position[0], dz=z-piece.position[2];
        if(dx*Math.sin(piece.yaw)+dz*Math.cos(piece.yaw)<=0)continue;
        const angle=Math.abs(turn(yaw,Math.atan2(dx,dz)));
        const score=angle+.009*Math.hypot(dx,dz);
        if(score<best){best=score;nearest=piece.id}
      }
      setActive(nearest);
    }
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
    setActive(destinations[area].workId);setPlanOpen(false);stage.current?.focus({preventScroll:true});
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
        <ExhibitionTitle />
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
        <PlanDiagram dot={mapDot} active={roomId} />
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
      <button type="button" onClick={()=>visit("east")}>光影</button>
    </div> : <div className="gallery-controls" role="group" aria-label="展览导览">
      <button type="button" aria-label="前往上一件作品" onClick={()=>walk(-1)}><Icon name="prev"/></button>
      <button className="gallery-count" aria-label={`放大作品 ${print.title}`} onClick={()=>openWork(print)}>
        <small>{String(current+1).padStart(2,"0")} / {galleryWorks.length}</small>
        <strong>{print.title}</strong><Icon name="expand"/>
      </button>
      <button type="button" aria-label="前往下一件作品" onClick={()=>walk(1)}><Icon name="next"/></button>
    </div>}
    {!lost&&<>
      <p className="gallery-hint"><span>WASD</span> 移动　·　拖动环顾　·　点击放大</p>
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
