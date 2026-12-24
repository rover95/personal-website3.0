"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { arcadeBays, facets, facetWidth, sunset, wallThickness } from "./galleryPlan";

const vertex = /* glsl */ `
  varying vec3 world;
  varying vec2 vUv;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    vUv=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }
`;
const noise = /* glsl */ `
  float grain(vec2 p) {
    vec3 a = fract(p.xyx * .1031);
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
  }
  float fb(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
  }
  float line(float d,float weight){
    float w=max(fwidth(d),.0001);
    return (1.-smoothstep(weight,weight+w,abs(d)))*min(1.,weight*2./w);
  }
`;

// Plaster, oak reveals and bronze skirting share a continuous wash of light.
const wall = /* glsl */ `
  varying vec2 vUv;
  varying vec3 world;
  ${noise}
  void main(){
    vec2 q=vec2((vUv.x-.5)*8.12,world.y);
    float edge=4.06-abs(q.x);
    float fleck=grain(gl_FragCoord.xy)-.5;
    float plaster=(fb(q*1.7)-.5)*.016+(fb(q*6.)-.5)*.006+fleck*.008;
    float glow=exp(-pow(abs(q.x)*.32,2.)-pow(abs(q.y-4.45)*.39,2.));
    vec3 c=vec3(.067,.043,.046)+plaster;
    c+=vec3(.14,.083,.049)*glow;
    c*=.55+.45*smoothstep(.03,1.5,edge);
    if(edge<.255){
      float flute=.5+.5*cos(q.x*138.);
      c=vec3(.032,.014,.011)*(.48+flute)+plaster*.32;
    }
    c+=line(edge-.256,.009)*vec3(.43,.205,.07);
    c*=1.-.65*exp(-q.y*3.);
    c+=vec3(.47,.18,.05)*exp(-max(0.,q.y-.14)*6.);
    if(q.y<.12)c=vec3(.021,.012,.011);
    c+=vec3(.53,.235,.11)*exp(-abs(7.14-q.y)*6.);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;

const stone = /* glsl */ `
  varying vec3 world;
  uniform float center;
  ${noise}
  void main(){
    vec2 p=world.xz-vec2(0.,center);
    float r=length(p);
    float a=atan(p.x,p.y);
    float fold=mod(a+.314159, .628318)-.314159;
    float edge=12.5-r*cos(fold);
    float seam=abs(fract(a*15.91549+.5)-.5);
    float pattern=fb(p*1.6+fb(p*3.))*.5+fb(p*6.)*.23+grain(gl_FragCoord.xy)*.27;
    vec3 c=vec3(.057,.043,.041)+.027*(pattern-.5);
    c*=.58+.42*smoothstep(.15,3.,edge);
    c+=vec3(.17,.077,.039)*exp(-edge*.85)*(.7+.3*cos(10.*a));
    c+=vec3(.31,.112,.046)*exp(-edge*6.);
    c+=vec3(.023,.015,.01)*exp(-.07*r*r);
    c*=1.-.23*line(seam,.005)*smoothstep(.5,6.,r);
    c*=1.-.3*line(fract(r*.5)-.5,.003);
    c+=vec3(.33,.158,.049)*(line(r-9.,.016)+line(r-9.12,.007)+line(r-3.,.01));
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;

// Trace a reflected view ray to the print. Sampling a softer mip level towards
// the top of the image gives the stone a brushed finish without a second scene.
const reflection = /* glsl */ `
  varying vec3 world;
  uniform vec3 origin;
  uniform vec3 normalIn;
  uniform vec2 size;
  uniform sampler2D photo;
  ${noise}
  void main(){
    vec3 ray=world-cameraPosition;
    ray.y=-ray.y;
    float denom=dot(ray,normalIn);
    if(denom>=-.001) discard;
    float t=dot(origin-world,normalIn)/denom;
    if(t<=0.) discard;
    vec3 hit=world+ray*t-origin;
    vec2 p=vec2(dot(hit,vec3(normalIn.z,0.,-normalIn.x)),hit.y)/size+.5;
    float rough=grain(gl_FragCoord.xy);
    p+=vec2(rough-.5,fb(world.xz*37.)-.5)*(.023+.055*p.y);
    float fade=smoothstep(-.045,.065,min(p.x,1.-p.x))*smoothstep(-.07,.12,min(p.y,1.-p.y));
    vec3 color=textureLod(photo,clamp(p,0.,1.),4.6+max(0.,p.y)*1.8).rgb;
    gl_FragColor=vec4(color,fade*.37*(.66+.34*rough));
    #include <colorspace_fragment>
  }
`;

type Point = [number,number,number];
export function PrintReflection({photo,width,height,origin,yaw}:{
  photo:THREE.Texture; width:number; height:number; origin:Point; yaw:number;
}){
  const uniforms=useMemo(()=>({
    photo:{value:photo},size:{value:new THREE.Vector2(width,height)},
    origin:{value:new THREE.Vector3(...origin)},
    normalIn:{value:new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw))},
  }),[photo,width,height,origin,yaw]);
  return <mesh position={[0,.008-origin[1],6.1]} rotation={[-Math.PI/2,0,0]} raycast={()=>null}>
    <planeGeometry args={[15,12.2]} />
    <shaderMaterial vertexShader={vertex} fragmentShader={reflection} transparent depthWrite={false}
      blending={THREE.AdditiveBlending} uniforms={uniforms} />
  </mesh>;
}

// The view is direction-based so the horizon continues across all seven bays.
const horizon = /* glsl */ `
  varying vec3 world;
  ${noise}
  void main(){
    vec3 dir=normalize(world-cameraPosition);
    float u=atan(dir.x,dir.z), v=dir.y;
    vec3 sky=mix(vec3(1.,.47,.19),vec3(.19,.23,.34),smoothstep(.01,.55,v));
    float distanceToSun=length(vec2(u+.84,v-.122));
    sky+=vec3(.66,.27,.13)*exp(-distanceToSun*5.);
    sky+=vec3(2.,1.7,1.1)*(1.-smoothstep(.043,.045,distanceToSun));
    for(int i=0;i<5;i++){
      float j=float(i);
      float ridge=-.018-j*.062+.109*fb(vec2(u*4.+j*19.,j))
        +.039*fb(vec2(u*15.,j*28.))+.009*fb(vec2(u*80.,j*36.));
      vec3 mountain=mix(vec3(.56,.26,.16),vec3(.028,.022,.037),sqrt(j*.24));
      mountain+=.11*max(0.,ridge-v);
      sky=mix(sky,mountain,1.-smoothstep(ridge-.001,ridge+.001,v));
    }
    sky+=(grain(gl_FragCoord.xy)-.5)*.009;
    gl_FragColor=vec4(sky,1.);
    #include <colorspace_fragment>
  }
`;
const lid = /* glsl */ `
  varying vec3 world;
  uniform float center;
  ${noise}
  void main(){
    vec2 p=world.xz-vec2(0.,center);
    float r=length(p), a=atan(p.x,p.y);
    float ribs=fract(a*38.197);
    vec3 c=vec3(.059,.028,.018)*(.64+.36*sin(ribs*3.14159));
    c*=.38+.62*smoothstep(.03,.16,ribs);
    c+=vec3(.47,.22,.07)*exp(-abs(r-10.8)*3.);
    c+=vec3(.48,.17,.04)*exp(-abs(r-4.75)*2.);
    if(r<4.7)c=vec3(.93,.44,.23)+.19*p.y;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;

function opening(radius:number, spring:number, height:number, side:number, depth:number){
  const shape=new THREE.Shape();
  shape.moveTo(-side,0);
  shape.lineTo(-radius,0);
  shape.lineTo(-radius,spring);
  shape.absarc(0,spring,radius,Math.PI,0,true);
  shape.lineTo(radius,0);
  shape.lineTo(side,0);
  shape.lineTo(side,height);
  shape.lineTo(-side,height);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape,{depth,curveSegments:32,bevelEnabled:false});
}

function Arcade(){
  const materials=useMemo(()=>({
    view:new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:horizon}),
    lime:new THREE.MeshStandardMaterial({color:"#edc5a2",roughness:.93}),
    trim:new THREE.MeshStandardMaterial({color:"#ad8157",roughness:.6,metalness:.3}),
    bronze:new THREE.MeshStandardMaterial({color:"#674631",roughness:.7}),
    bulb:new THREE.MeshBasicMaterial({color:"#ffe1ac",toneMapped:false}),
  }),[]);
  const windows=useMemo(()=>opening(1.82,2.85,5.6,2.48,.24),[]);
  const arches=useMemo(()=>opening(3.05,2.35,5.6,3.21,.24),[]);
  useEffect(()=>()=>{windows.dispose();arches.dispose();Object.values(materials).forEach(m=>m.dispose())},[windows,arches,materials]);
  return <group name="落照回廊">
    {arcadeBays.map(x=><group key={x} position={[x,0,24.49]} rotation={[0,Math.PI,0]}>
      <mesh material={materials.view} position={[0,2.61,.005]}><planeGeometry args={[3.7,4.24]}/></mesh>
      <mesh geometry={windows} material={materials.lime} />
      <mesh position={[0,.29,.15]} material={materials.bronze}><boxGeometry args={[3.64,.58,.29]}/></mesh>
      <mesh position={[0,.6,.18]} material={materials.trim}><boxGeometry args={[3.88,.055,.47]}/></mesh>
      <mesh position={[0,2.85,.14]} material={materials.trim}>
        <torusGeometry args={[1.82,.04,8,48,Math.PI]} />
      </mesh>
      {[-1,1].map(s=><mesh key={s} position={[s*1.82,1.71,.14]} material={materials.trim}>
        <boxGeometry args={[.08,2.25,.06]}/>
      </mesh>)}
    </group>)}
    {[-18.5,-13.5,-8.5,-3.5,3.5,8.5,13.5].map(x=>
      <mesh key={x} geometry={arches} material={materials.lime} position={[x-.12,0,21.3]} rotation={[0,Math.PI/2,0]}/>)}
    {[11.5,14.65,17.8,24.1].map(z=>
      <mesh key={z} geometry={arches} material={materials.lime} position={[0,0,z]}/>)}
    {[-1,1].map(s=><group key={s}>
      <mesh position={[s*2.91,5.53,14.5]} material={materials.bulb}><boxGeometry args={[.05,.03,7]}/></mesh>
      <mesh position={[-2.25,.008,21.3+s*2.67]} material={materials.trim}><boxGeometry args={[42.3,.012,.045]}/></mesh>
      <mesh position={[s*2.67,.008,14.5]} material={materials.trim}><boxGeometry args={[.045,.012,7]}/></mesh>
    </group>)}
    {[-21.9,-16,-11,-6,0,6,11,16].map(x=><group key={x} position={[x,5.6,21.3]}>
      <mesh position={[0,-.55,0]} material={materials.bronze}><cylinderGeometry args={[.016,.016,1.1,8]}/></mesh>
      <mesh position={[0,-1.1,0]} material={materials.bulb}><sphereGeometry args={[.18,16,12]}/></mesh>
      <mesh position={[0,-.96,0]} material={materials.bronze}><cylinderGeometry args={[.075,.165,.105,16]}/></mesh>
    </group>)}
  </group>;
}

export function SunsetWing(){
  const materials=useMemo(()=>{
    const surface=(fragmentShader:string)=>new THREE.ShaderMaterial({
      vertexShader:vertex,fragmentShader,uniforms:{center:{value:sunset.z}},
    });
    return {plaster:surface(wall),stone:surface(stone),ceiling:surface(lid),
      glow:new THREE.MeshBasicMaterial({color:"#ffcf93",toneMapped:false}),
      brass:new THREE.MeshStandardMaterial({color:"#b37546",metalness:.47,roughness:.55})};
  },[]);
  useEffect(()=>()=>Object.values(materials).forEach(m=>m.dispose()),[materials]);
  const radius=sunset.radius/Math.cos(Math.PI/sunset.sides);
  const roof=sunset.height;
  return <group onClick={e=>e.stopPropagation()} onPointerMove={e=>e.stopPropagation()}>
    <Arcade/>
    <group name="夕阳 · Afterglow">
      <mesh position={[0,0,sunset.z]} rotation={[-Math.PI/2,0,0]} material={materials.stone}>
        <circleGeometry args={[radius,sunset.sides]} />
      </mesh>
      <mesh position={[0,roof,sunset.z]} rotation={[Math.PI/2,0,0]} material={materials.ceiling}>
        <circleGeometry args={[radius,sunset.sides]} />
      </mesh>
      {[4.7,10.8].map(r=><group key={r} rotation={[Math.PI/2,0,0]} position={[0,roof-.1,sunset.z]}>
        <mesh material={materials.brass}><torusGeometry args={[r,.09,12,160]}/></mesh>
        <mesh position={[0,0,.072]} material={materials.glow}><torusGeometry args={[r,.038,10,160]}/></mesh>
      </group>)}
      {facets.map(({x,z,yaw},i)=><group key={i} position={[x,0,z]} rotation={[0,yaw,0]}>
        {i===0 ? <>
          <mesh position={[0,(roof+5.6)/2,.108]} material={materials.plaster}>
            <planeGeometry args={[facetWidth,roof-5.6]}/>
          </mesh>
          {[-1,1].map(s=><mesh key={s} position={[s*(facetWidth/4+1.65),2.8,.108]} material={materials.plaster}>
            <planeGeometry args={[facetWidth/2-3.3,5.6]}/>
          </mesh>)}
        </> : <mesh position={[0,roof/2,0]} material={materials.plaster}>
          <boxGeometry args={[facetWidth,roof,wallThickness]}/>
        </mesh>}
        {[.143,7.12].map(y=>i===0&&y<1?null:<mesh key={y} position={[0,y,.103]} material={materials.glow}>
          <boxGeometry args={[facetWidth-.056,.021,.016]}/>
        </mesh>)}
      </group>)}
    </group>
  </group>;
}
