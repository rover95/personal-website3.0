"use client";

import { useMemo } from "react";
import * as THREE from "three";

export const vertex = /* glsl */ `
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


export const horizon = /* glsl */ `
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

// Ash plaster, honed limestone and low sidelighting throughout the building.
// Work in linear colour here. The prints themselves use unlit sRGB materials.
export const plaster=/* glsl */ `
  varying vec2 vUv;
  varying vec3 world;
  uniform vec3 tint;
  uniform vec2 size;
  uniform float screenWall;
  uniform float daylight;
  ${noise}
  void main(){
    vec2 q=vec2(vUv.x*size.x,world.y);
    float edge=min(q.x,size.x-q.x);
    float fleck=grain(gl_FragCoord.xy)-.5;
    float pores=(fb(q*17.)-.5)*.037+(fb(q*3.3)-.5)*.042+(fb(q*.74)-.5)*.058+fleck*.052;
    float upper=max(0.,size.y-q.y);
    float ao=(1.-.48*exp(-q.y*2.6))*(1.-.32*exp(-max(0.,edge)*1.9));
    ao*=1.-.27*exp(-upper*2.4);
    float wash=.69+.34*exp(-pow(abs(q.y-size.y*.58)*.35,2.));
    vec3 c=tint*(wash+pores)*ao*(.55+daylight*.42);
    if(screenWall>.5){
      float panel=mod(q.x,2.16);
      c*=1.-.23*line(panel-.02,.004);
      c*=1.-.18*line(mod(q.y,1.35)-.02,.004);
      vec2 pin=mod(q,vec2(1.08,.675))-.13;
      c*=1.-.62*(1.-smoothstep(.012,.023,length(pin)));
      float blade=smoothstep(4.25,4.36,q.y+q.x*.38);
      float upperRay=1.-smoothstep(5.84,5.94,q.y+q.x*.38);
      c+=vec3(.13,.077,.039)*blade*upperRay*smoothstep(4.,5.5,q.y);
    }else{
      c+=vec3(.145,.098,.048)*exp(-upper*1.13);
    }
    c+=vec3(.057,.029,.012)*exp(-q.y*3.);
    if(q.y<.084)c*=.19;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;
export const stone=/* glsl */ `
  varying vec3 world;
  uniform vec3 tint;
  uniform vec2 source;
  uniform float isCeiling;
  uniform float evening;
  ${noise}
  void main(){
    vec2 q=world.xz;
    vec2 p=q-source;
    vec2 a=mat2(.948,-.318,.318,.948)*p;
    if(isCeiling>.5){
      float r=length(a/vec2(1.,1.45));
      vec3 c=tint*.47;
      float slats=fract((q.x+q.y*.25)*5.5);
      c*=.72+.18*sin(slats*3.14159)+.1*fb(q*3.1);
      c+=vec3(.32,.205,.11)*exp(-abs(r-4.5));
      if(r<4.6)c=vec3(.15,.078,.05);
      if(r<4.47)c=mix(vec3(.65,.75,.85),vec3(1.,.62,.34),smoothstep(-5.,4.,a.y));
      if(r>4.78&&r<4.83)c=vec3(1.,.86,.62);
      gl_FragColor=vec4(c,1.);
    }else{
      vec2 stone=vec2(q.x/2.6+floor(q.y/1.35)*.5,q.y/1.35);
      vec2 joint=fract(stone+.5)-.5;
      float tile=grain(floor(stone+.5));
      float detail=fb(q*.7+.46*fb(q*3.8))*.48+fb(q*7.)*.17+grain(gl_FragCoord.xy)*.35;
      vec3 c=tint*(.33+detail*.14+tile*.028);
      c*=1.-.23*max(line(joint.x,.0017),line(joint.y,.002));
      float light=1.-smoothstep(4.2,4.75,length((a-vec2(2.,-2.3))/vec2(1.,1.43)));
      c+=mix(vec3(.54,.45,.32),vec3(.52,.293,.128),evening)*light*(.93+.1*detail);
      if(evening>.5){
        vec2 b=vec2(q.x+4.1+.6*(q.y-24.),q.y-24.);
        float ray=(1.-smoothstep(5.,5.45,abs(b.y)))*(1.-smoothstep(5.,5.3,abs(b.x)));
        float fins=.26+.74*smoothstep(.02,.072,abs(fract((b.x+1.3)/1.95)-.5));
        c+=vec3(.43,.235,.096)*ray*fins;
      }
      gl_FragColor=vec4(c,1.);
    }
    #include <colorspace_fragment>
  }
`;
