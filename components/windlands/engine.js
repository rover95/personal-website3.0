import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createDog } from './dog.js';
import { createLandmarks } from './landmarks.js';
import { createDayNight } from './daylight.js';
import { ground, terrainSlope, walkingHeight as walkableGround, canWalk, mountainRoad, roadHalfWidth, roadDistance, roadLength, routeTo } from './terrain.js';


/** Mount a standalone, disposable Three.js island inside a client-side host. */
export function mountWindlands(container) {
let stopped=false,frameId=0;
const removeListeners=[];
function listen(target,type,handler,options){
  target.addEventListener(type,handler,options);
  removeListeners.push(()=>target.removeEventListener(type,handler,options));
}
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setClearColor(0x8ed5e0);
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', '小岛风景，左键拖动平移，右键拖动旋转，滚轮或双指缩放，点击道路移动，双击跳跃');
container.appendChild(canvas);
Object.assign(canvas.style,{display:"block",width:"100%",height:"100%",touchAction:"none",userSelect:"none",outline:"none"});
const scene = new THREE.Scene();

const camera = new THREE.OrthographicCamera(-50, 50, 30, -30, .1, 9000);
const hemisphere = new THREE.HemisphereLight(0xcceeff, 0x537b54, 1.65);
scene.add(hemisphere);
const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
sun.position.set(-90, 160, 90);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -145, right: 145, top: 135, bottom: -135, near: 1, far: 480 });
sun.shadow.normalBias = .035;
sun.shadow.bias = -.0001;
sun.shadow.radius = 3;
scene.add(sun);
const moon = new THREE.DirectionalLight(0x8eb6ff, 0);
moon.position.set(80, 120, -70);
scene.add(moon);
const world = new THREE.Group();
world.scale.set(1.5, 1.12, 1.5);
scene.add(world);
const ramp = new THREE.DataTexture(new Uint8Array([105, 160, 210, 255]), 4, 1, THREE.RedFormat);
ramp.needsUpdate = true;
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
const mat = (color, extras = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extras });
const palette = { trunk: mat(0x746044), leaves: mat(0x419c54), leavesLight: mat(0x8bcd55), stone: mat(0x849b94), stoneLight: mat(0xb8c6b4), dark: mat(0x3b5146) };
let seed = 6042;
function rand(a = 0, b = 1) { seed = seed * 16807 % 2147483647; return a + seed / 2147483647 * (b - a); }
const waterY = 0;
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mesh(geo, material, x = 0, y = 0, z = 0, parent = world) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
const terrainGeo = new THREE.PlaneGeometry(200, 156, 280, 220);
terrainGeo.rotateX(-Math.PI / 2);
const positions = terrainGeo.attributes.position;
const colors = [];
const terrainHeightData=new Uint8Array(positions.count*4);
const color = new THREE.Color();
const green = new THREE.Color(0x7bbd52), lightGreen = new THREE.Color(0xa6d56b), highGreen = new THREE.Color(0x5caa62);
const sand = new THREE.Color(0xf1dfae), wetSand = new THREE.Color(0xb6dac3), cliff = new THREE.Color(0xa5ab97);
for (let i = 0; i < positions.count; i++) {
  const x = positions.getX(i), z = positions.getZ(i), y = ground(x, z);
  positions.setY(i, y);
  const packed=Math.round(THREE.MathUtils.clamp((y+16)/64,0,1)*65535);
  terrainHeightData[i*4]=packed>>8;terrainHeightData[i*4+1]=packed&255;terrainHeightData[i*4+3]=255;
  const variation = (Math.sin(x * .21 + z * .07) + Math.cos(z * .25 - x * .08)) * .5;
  color.copy(green).lerp(lightGreen, .3 + variation * .2).lerp(highGreen, smooth(10, 32, y) * .4);
  const slope = terrainSlope(x,z);
  if (y > 4) color.lerp(cliff, smooth(.65, 1.8, slope) * .97);
  color.lerp(sand, 1 - smooth(.5, 2, y));
  if (y < .35) color.lerp(wetSand, 1 - smooth(-1.5, .35, y));
  colors.push(color.r, color.g, color.b);
}
terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
terrainGeo.computeVertexNormals();
const terrainMeshGeo=terrainGeo.toNonIndexed();
terrainMeshGeo.computeVertexNormals();
const terrain = mesh(terrainMeshGeo, mat(0xffffff, { vertexColors: true }));
const terrainHeightMap=new THREE.DataTexture(terrainHeightData,281,221,THREE.RGBAFormat,THREE.UnsignedByteType);
terrainHeightMap.minFilter=terrainHeightMap.magFilter=THREE.LinearFilter;terrainHeightMap.generateMipmaps=false;terrainHeightMap.needsUpdate=true;
terrain.castShadow = false;

// Layered wave normals, view-dependent sky reflection and depth-tinted water.
const time = { value: 0 };
const oceanMaterial = new THREE.ShaderMaterial({
  uniforms: {
    time,
    terrainHeightMap:{value:terrainHeightMap},
    shallow: { value: new THREE.Color(0x61c7bc) },
    deep: { value: new THREE.Color(0x147792) },
    sky: { value: new THREE.Color(0xb9dce9) },
    daylight: { value: 1 },
    lightDirection: { value: new THREE.Vector3(-.45,.8,.35) },
  },
  vertexShader: `uniform float time; varying vec3 worldPosition;
    void main(){vec3 p=position;
      p.y=sin(p.x*.075+p.z*.04-time*.7)*.17+sin(p.x*-.045+p.z*.105-time*.95)*.10;
      vec4 wp=modelMatrix*vec4(p,1.);worldPosition=wp.xyz;
      gl_Position=projectionMatrix*viewMatrix*wp;
    }`,
  fragmentShader: `uniform float time;uniform vec3 shallow;uniform vec3 deep;uniform vec3 sky;uniform float daylight;uniform vec3 lightDirection;uniform sampler2D terrainHeightMap;varying vec3 worldPosition;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
    float fbm(vec2 p){return noise(p)*.55+noise(p*2.03+19.1)*.28+noise(p*4.07-8.3)*.17;}
    vec3 waveNormal(vec2 p){
      vec2 q=p+vec2(noise(p*.035+time*.025),noise(p*.04-time*.02))*4.;
      vec2 slope=vec2(.075,.04)*cos(dot(q,vec2(.075,.04))-time*.7)*.17
        +vec2(-.045,.105)*cos(dot(q,vec2(-.045,.105))-time*.95)*.10
        +vec2(.24,.17)*cos(dot(q,vec2(.24,.17))+time*.72+noise(q*.08)*3.)*.075
        +vec2(-.38,.29)*cos(dot(q,vec2(-.38,.29))-time*1.15)*.035;
      slope+=(vec2(noise(q*.6+time*.06),noise(q*.61-time*.08+13.))-.5)*.055;
      return normalize(vec3(-slope.x,1.,-slope.y));
    }
    float islandHeight(vec2 p,float r){
      vec2 uv=clamp((p+vec2(100.,78.))/vec2(200.,156.),0.,1.);
      uv=(uv*vec2(280.,220.)+.5)/vec2(281.,221.);
      vec2 heightBytes=texture2D(terrainHeightMap,uv).rg;
      return dot(heightBytes,vec2(65280.,255.))/65535.*64.-16.;
    }
    void main(){
      vec2 p=worldPosition.xz;
      vec3 n=waveNormal(p);
      vec3 viewDir=normalize(cameraPosition-worldPosition);
      float fresnel=.025+.30*pow(1.-max(dot(n,viewDir),0.),4.);
      vec2 local=p/1.5;
      float a=atan(local.y/46.,local.x/58.);
      float r=length(local/vec2(58.,46.))/(1.+.075*sin(a*3.+.6)+.045*cos(a*5.-.3));
      float depth=max(0.,-islandHeight(local,r)*1.12)+max(0.,r-1.04)*24.;
      float clarity=exp(-depth*.16);
      vec3 waterColor=mix(deep,shallow,clarity);
      waterColor*=.95+.065*fbm(p*.055+time*.01);
      vec3 reflected=reflect(-viewDir,n);
      vec3 reflection=mix(sky,vec3(.83,.92,.96)*(.07+.93*daylight),clamp(reflected.y*.7,0.,1.));
      float cloud= smoothstep(.54,.8,fbm(reflected.xz/max(.3,reflected.y)*2.+time*.008));
      reflection=mix(reflection,vec3(.93,.96,.97)*(.1+.9*daylight),cloud*.14);
      vec3 color=mix(waterColor,reflection,fresnel);
      vec3 light=normalize(lightDirection);
      vec3 halfVector=normalize(light+viewDir);
      float specular=pow(max(dot(n,halfVector),0.),110.);
      color+=mix(vec3(.35,.55,1.),vec3(1.,.96,.83),daylight)*specular*(.04+.12*daylight);
      float shore=1.-smoothstep(.06,.72,depth);
      float wash=.5+.5*sin(time*.85+noise(local*.3)*4.-depth*4.);
      float broken=smoothstep(.24,.7,noise(local*1.4+time*.035));
      vec3 shoreTint=mix(shallow,sky,.2);
      shoreTint=mix(shoreTint,vec3(.48,.62,.68),1.-daylight);
      color=mix(color,shoreTint,shore*wash*broken*(.055+.16*daylight));
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const oceanGeo = new THREE.PlaneGeometry(12000, 12000, 256, 256);
oceanGeo.rotateX(-Math.PI / 2);
const ocean = mesh(oceanGeo, oceanMaterial, 0, waterY, 0, scene);
ocean.castShadow = ocean.receiveShadow = false;
// This ribbon follows the same graded centerline used by the terrain and walking.
const roadVerts=[],roadIndices=[],roadUv=[],roadColors=[];
for(let i=0;i<mountainRoad.length;i++){
  const p=mountainRoad[i],a=mountainRoad[Math.max(0,i-1)],b=mountainRoad[Math.min(mountainRoad.length-1,i+1)];
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)||1;
  for(const side of [-1,1]){const x=p.x-dz/length*roadHalfWidth*(.9+.075*Math.sin(i*.115)+.045*Math.sin(i*.37+side))*side,z=p.z+dx/length*roadHalfWidth*(.9+.075*Math.sin(i*.115)+.045*Math.sin(i*.37+side))*side;roadVerts.push(x,ground(x,z)+.045,z);roadUv.push(side===-1?0:1,i/6);const c=new THREE.Color(0xd9c594).multiplyScalar(.97+.035*Math.sin(i*.17+side));roadColors.push(c.r,c.g,c.b);}
  if(i<mountainRoad.length-1){const j=i*2;roadIndices.push(j,j+2,j+1,j+1,j+2,j+3);}
}
const roadGeo=new THREE.BufferGeometry();roadGeo.setAttribute('position',new THREE.Float32BufferAttribute(roadVerts,3));roadGeo.setAttribute('uv',new THREE.Float32BufferAttribute(roadUv,2));roadGeo.setIndex(roadIndices);roadGeo.setAttribute('color',new THREE.Float32BufferAttribute(roadColors,3));roadGeo.computeVertexNormals();
mesh(roadGeo,mat(0xffffff,{side:THREE.DoubleSide,vertexColors:true}));

const obstacles = [], treeCrowns = [];
const windUniform = time;
function addWindToMaterial(material, displacement) {
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = windUniform;
    shader.vertexShader = `uniform float windTime;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float windPhase = windTime * 1.15 + modelMatrix[3].x * .075 + modelMatrix[3].z * .09;
      transformed.x += sin(windPhase) * ${displacement.toFixed(3)};
    `);
  };
  material.customProgramCacheKey = () => `wind-${displacement}`;
}
addWindToMaterial(palette.leaves, .24);
addWindToMaterial(palette.leavesLight, .24);
function tree(x, z, size = 1) {
  const y = ground(x, z); if (y < 2.5 || roadDistance(x,z)<2.5 || terrainSlope(x,z)>.75 || Math.hypot(x+20,z+14)<7) return;
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(size); world.add(g);
  mesh(new THREE.CylinderGeometry(.13, .25, 2.9, 7), palette.trunk, 0, 1.45, 0, g);
  const branch = mesh(new THREE.CylinderGeometry(.07, .12, 1.5, 6), palette.trunk, .3, 2.3, 0, g); branch.rotation.z = -.6;
  const crown = new THREE.Group(); crown.position.y = 2.7; g.add(crown);
  for (let i = 0; i < 5; i++) {
    const leaf = mesh(new THREE.IcosahedronGeometry(i ? rand(1, 1.4) : 1.8, 1), i % 2 ? palette.leaves : palette.leavesLight, i ? rand(-1.2, 1.2) : 0, i ? rand(.25, 1.4) : 1, i ? rand(-.8, .8) : 0, crown);
    leaf.scale.set(1.12, .85, 1);
  }
  treeCrowns.push({ crown, phase: rand(0, 6) }); obstacles.push({ x, z, r: .4 * size });
}
for (const [x,z,s] of [[-14,7,1.15],[-19,3,.95],[-12,12,1.05],[-16,11,.8],[15,4,1.25],[19,1,.85],[11,12,1],[16,10,.8],[-17,-7,.9],[-13,-14,.8],[7,-14,.8],[14,-10,.9]]) tree(x,z,s);
for (let i = 0; i < 15; i++) { const x = rand(-23,23), z = rand(-18,15); if (roadDistance(x,z)>4 && Math.hypot(x+9,z+7)>7) tree(x,z,rand(.55,.95)); }
function rock(x,z,s=1) {
  const y=ground(x,z); if (y<.1 || roadDistance(x,z)<2.1) return;
  const m=mesh(new THREE.DodecahedronGeometry(s,0),palette.stone,x,y+s*.3,z);m.scale.set(1.2,.72,.85);m.rotation.set(rand(0,.7),rand(0,5),rand(0,.4));if(s>.7)obstacles.push({x,z,r:s*.7});
}
for(let i=0;i<44;i++){const x=rand(-29,29),z=rand(-23,23);if(roadDistance(x,z)>1.8)rock(x,z,rand(.2,.85));}
// Rock faces break up the grassy summit without a separate mountain stuck on top.
for(const [x,z,s] of [[-28,-16,1.5],[-22,-23,1.2],[-27,-8,1.1],[23,-18,1.3]])rock(x,z,s);
const ruin = new THREE.Group();ruin.position.set(2,ground(2,-6),-6);ruin.rotation.y=-.2;world.add(ruin);
for(const x of [-1.6,1.6]) {
  mesh(new THREE.BoxGeometry(1,.25,1.1),palette.stone,x,.13,0,ruin);
  for(let j=0;j<3;j++)mesh(new THREE.BoxGeometry(.7,.8,.8),j%2?palette.stone:palette.stoneLight,x,.65+j*.8,0,ruin);
  mesh(new THREE.BoxGeometry(.95,.2,.95),palette.stoneLight,x,2.8,0,ruin);
  obstacles.push({x:2+x,z:-6,r:.6});
}
for(let i=0;i<7;i++){const a=Math.PI*i/6;const block=mesh(new THREE.BoxGeometry(.65,.72,.85),palette.stoneLight,Math.cos(a)*1.6,2.85+Math.sin(a)*1.1,0,ruin);block.rotation.z=a-Math.PI/2;}
for(const [x,z,h] of [[-1,-9,1.2],[6,-7,.8]]){mesh(new THREE.CylinderGeometry(.35,.45,h,7),palette.stone,x,ground(x,z)+h/2,z);}

const grassGeo = new THREE.BufferGeometry();
const grassVerts=[];
for (const angle of [0, Math.PI / 2]) {
  const dx=Math.cos(angle),dz=Math.sin(angle),levels=[0,.32,.67,1.04],widths=[.085,.065,.035,0];
  for(let segment=0;segment<levels.length-1;segment++){
    const low=levels[segment],high=levels[segment+1],lowWidth=widths[segment],highWidth=widths[segment+1];
    const a=[-dx*lowWidth,low,-dz*lowWidth],b=[dx*lowWidth,low,dz*lowWidth],c=[-dx*highWidth,high,-dz*highWidth],d=[dx*highWidth,high,dz*highWidth];
    grassVerts.push(...a,...b,...c,...b,...d,...c);
  }
}
grassGeo.setAttribute('position',new THREE.Float32BufferAttribute(grassVerts,3));grassGeo.computeVertexNormals();
const grassMat=mat(0x71b948,{side:THREE.DoubleSide});
grassMat.onBeforeCompile=shader=>{
  shader.uniforms.windTime=windUniform;
  shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float worldX=instanceMatrix[3].x, worldZ=instanceMatrix[3].z;
    float bladeHeight=max(position.y,0.0);
    float waveA=sin(windTime*1.35+worldX*.105+worldZ*.14);
    float waveB=sin(windTime*.72-worldX*.055+worldZ*.08+1.1);
    transformed.x += (waveA*.46+waveB*.16)*bladeHeight*bladeHeight;
  `);
};
const grass=new THREE.InstancedMesh(grassGeo,grassMat,42000),dummy=new THREE.Object3D();let gi=0;
for(let i=0;i<135000&&gi<42000;i++){
  const x=rand(-84,84),z=rand(-59,59),y=ground(x,z);
  if(y<1.9||terrainSlope(x,z)>.8||Math.hypot(x+20,z+14)<5||roadDistance(x,z)<roadHalfWidth+.2)continue;
  dummy.position.set(x,y,z);dummy.rotation.y=0;dummy.scale.setScalar(rand(.82,1.5));dummy.updateMatrix();grass.setMatrixAt(gi++,dummy.matrix);
}
grass.count=gi;world.add(grass);
// Embedded vertical stone ribs reveal the scale and fractures of the cliff faces.
const ribSamples=[];
for(let i=0;i<2200&&ribSamples.length<150;i++){
  const x=rand(-48,40),z=rand(-38,30),y=ground(x,z);
  if(y>7&&terrainSlope(x,z)>1.6&&roadDistance(x,z)>2.5&&Math.hypot(x+20,z+14)>5.5)ribSamples.push({x,y,z,height:rand(2.5,6),width:rand(.8,1.7)});
}
const cliffRibs=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),mat(0xffffff),ribSamples.length);
const ribDummy=new THREE.Object3D(),ribColor=new THREE.Color();
ribSamples.forEach(({x,y,z,height,width},i)=>{
  ribDummy.position.set(x,y-height*.4,z);ribDummy.rotation.set(rand(-.035,.035),rand(0,Math.PI),rand(-.035,.035));ribDummy.scale.set(width,height*.5,width*.8);ribDummy.updateMatrix();cliffRibs.setMatrixAt(i,ribDummy.matrix);
  ribColor.set(i%3===0?0xa4afa0:i%3===1?0x8b9e96:0x7a918b);cliffRibs.setColorAt(i,ribColor);
});
cliffRibs.castShadow=cliffRibs.receiveShadow=true;world.add(cliffRibs);

// Dense coastal pine groves use instancing, so a larger island stays light to render.
const pineSamples=[];
for(let i=0;i<220;i++){
  const x=rand(-55,55),z=rand(-40,40),y=ground(x,z);
  if(y<2.6||y>40||terrainSlope(x,z)>.7||Math.hypot(x+20,z+14)<9||Math.hypot(x-35,z-22)<18||roadDistance(x,z)<2.5)continue;
  pineSamples.push({x,y,z,s:rand(.65,1.3)});
  obstacles.push({x,z,r:.3});
}
const pineTrunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.11,.19,2.8,6),palette.trunk,pineSamples.length);
const pineNeedleMat=mat(0xffffff);
pineNeedleMat.onBeforeCompile=shader=>{
  shader.uniforms.windTime=windUniform;
  shader.vertexShader='uniform float windTime;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float pinePhase=windTime*1.05+instanceMatrix[3].x*.07+instanceMatrix[3].z*.085;
    transformed.x += sin(pinePhase)*max(position.y,0.0)*.24;
  `);
};
const pineNeedles=new THREE.InstancedMesh(new THREE.ConeGeometry(1,2.4,7),pineNeedleMat,pineSamples.length*3);
const pineDummy=new THREE.Object3D(),pineColor=new THREE.Color();
pineSamples.forEach(({x,y,z,s},i)=>{
  pineDummy.position.set(x,y+1.4*s,z);pineDummy.rotation.set(0,0,0);pineDummy.scale.setScalar(s);pineDummy.updateMatrix();pineTrunks.setMatrixAt(i,pineDummy.matrix);
  for(let j=0;j<3;j++){
    pineDummy.position.set(x,y+(2.1+j*.7)*s,z);pineDummy.scale.set(s*(1.35-j*.24),s*(1-j*.1),s*(1.35-j*.24));pineDummy.updateMatrix();pineNeedles.setMatrixAt(i*3+j,pineDummy.matrix);
    pineColor.set(j===2?0x78b765:i===0?0x367a60:0x4b9560);pineNeedles.setColorAt(i*3+j,pineColor);
  }
});
pineTrunks.castShadow=pineNeedles.castShadow=true;pineTrunks.receiveShadow=pineNeedles.receiveShadow=true;world.add(pineTrunks,pineNeedles);
for(let i=0;i<85;i++){const x=rand(-56,56),z=rand(-42,42);if(ground(x,z)>1.1&&Math.hypot(x+20,z+14)>6)rock(x,z,rand(.3,1.15));}
for(const [x,z,s] of [[-39,9,1.4],[-43,-8,1.2],[-7,31,1.15],[12,28,1.05],[30,-24,1.2],[37,-12,1.35],[-16,-32,1.1],[-35,25,1.3],[15,-29,1.15]])tree(x,z,s);

// Paths branch into the woods and zigzag up to the summit circle.
function trail(points,width=.5){
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
  const vertices=[],indices=[],trailColors=[],count=160;
  for(let i=0;i<=count;i++){
    const p=curve.getPoint(i/count),t=curve.getTangent(i/count);const length=Math.hypot(t.x,t.z)||1;
    for(const sign of [-1,1]){const x=p.x-t.z/length*width*sign,z=p.z+t.x/length*width*sign;vertices.push(x,ground(x,z)+.04,z);const c=new THREE.Color(terrainSlope(x,z)>1.2?0xa9ad98:0xc1c78a);trailColors.push(c.r,c.g,c.b);}
    if(i<count){const k=i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.setAttribute('color',new THREE.Float32BufferAttribute(trailColors,3));geo.computeVertexNormals();mesh(geo,mat(0xffffff,{side:THREE.DoubleSide,vertexColors:true}));
}

trail([[5,27],[13,28],[21,27],[26,25],[30,22]],.65);
trail([[-3,16],[-12,21],[-22,23],[-32,17],[-40,9]],.42);

// A small weathered jetty and a moored sailing dinghy nestle inside the cove.
const wood=mat(0x97704c),oldWood=mat(0xba9670),ropeMat=mat(0xb9b49a);
let jettyShore=23;
for(let x=23;x<35;x+=.1){if(ground(x,22)<.65){jettyShore=x;break;}}
const pier=new THREE.Group();pier.position.x=jettyShore-23;world.add(pier);
for(let i=0;i<19;i++)mesh(new THREE.BoxGeometry(.48,.13,2.2),i%3?oldWood:wood,23+i*.48,.86,22,pier);
for(const x of [23.2,26.5,30.5])for(const z of [21.15,22.85]){
  mesh(new THREE.CylinderGeometry(.12,.17,2.7,7),wood,x,-.05,z,pier);
  mesh(new THREE.SphereGeometry(.16,7,5),oldWood,x,1.35,z,pier);
}
for(const z of [21.15,22.85])mesh(new THREE.BoxGeometry(8,.12,.12),wood,27,1.25,z,pier);
const boat=new THREE.Group();boat.position.set(jettyShore+9.8,.25,25.4);boat.rotation.y=-.28;world.add(boat);
const hull=mesh(new THREE.SphereGeometry(1,12,7,0,Math.PI*2,Math.PI*.44,Math.PI*.56),wood,0,0,0,boat);hull.scale.set(.82,.56,1.6);hull.rotation.z=Math.PI;
mesh(new THREE.BoxGeometry(1.2,.12,2.5),oldWood,0,.1,0,boat);
mesh(new THREE.CylinderGeometry(.045,.075,3.6,6),wood,0,1.8,0,boat);
const sailGeo=new THREE.BufferGeometry();sailGeo.setAttribute('position',new THREE.Float32BufferAttribute([.08,.6,0,.08,3.35,0,.08,.75,1.6],3));sailGeo.computeVertexNormals();mesh(sailGeo,mat(0xf1e5c4,{side:THREE.DoubleSide}),0,0,0,boat);
mesh(new THREE.TorusGeometry(.2,.035,5,12),ropeMat,0,.25,1.25,boat).rotation.x=Math.PI/2;

// Fallen logs, mushroom clusters and small fern patches bring the clearings to life.
for(const [x,z] of [[-30,17],[16,-24],[-40,-12],[7,31],[29,-6]]){
  const y=ground(x,z);if(y<2||roadDistance(x,z)<3)continue;
  const log=mesh(new THREE.CylinderGeometry(.26,.35,3.2,8),palette.trunk,x,y+.35,z);log.rotation.z=Math.PI/2;log.rotation.y=rand(0,3);
  for(let j=0;j<4;j++){
    const px=x+rand(-1.5,1.5),pz=z+rand(-1.5,1.5),py=ground(px,pz);
    mesh(new THREE.CylinderGeometry(.035,.05,.25,5),mat(0xe6dcc3),px,py+.13,pz);
    const cap=mesh(new THREE.SphereGeometry(.18,8,6,0,Math.PI*2,0,Math.PI/2),mat(j%2?0xc37f64:0xe1b37e),px,py+.25,pz);cap.scale.y=.6;
  }
}
const wildflowerSamples=[];
for(let i=0;i<700;i++){const x=rand(-62,62),z=rand(-44,44),y=ground(x,z);if(y>2&&y<44&&roadDistance(x,z)>roadHalfWidth+.4&&terrainSlope(x,z)<.6&&Math.hypot(x+20,z+14)>7)wildflowerSamples.push({x,y,z});}
const wildflowers=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.11,0),mat(0xffffff),wildflowerSamples.length);
wildflowerSamples.forEach(({x,y,z},i)=>{dummy.position.set(x,y+.25,z);dummy.rotation.set(0,0,0);dummy.scale.set(1,.65,1);dummy.updateMatrix();wildflowers.setMatrixAt(i,dummy.matrix);pineColor.set(i%3===0?0xbeddf5:i%3===1?0xffe9a0:0xf6f6e2);wildflowers.setColorAt(i,pineColor);});world.add(wildflowers);

const landmarks=createLandmarks({THREE,world,ground,mesh,mat,palette,obstacles,random:rand,roadDistance});
const forestFlyPositions=new Float32Array(90*3),forestFlySeeds=[];
for(let i=0;i<90;i++){
  let x=rand(-48,48),z=rand(-36,36);if(ground(x,z)<2){x=-30+rand(-6,6);z=14+rand(-6,6);}
  forestFlySeeds.push({x,z,y:ground(x,z)+rand(.7,3),phase:rand(0,6)});
}
const forestFlyGeo=new THREE.BufferGeometry();forestFlyGeo.setAttribute('position',new THREE.BufferAttribute(forestFlyPositions,3));
const forestFlyMat=new THREE.PointsMaterial({color:0xb4f5b2,size:2,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
const forestFlies=new THREE.Points(forestFlyGeo,forestFlyMat);forestFlies.frustumCulled=false;world.add(forestFlies);

const clouds=[],cloudMat=mat(0xffffff),cloudGeo=new THREE.SphereGeometry(1,12,8);
for(let i=0;i<18;i++){
  const backLayer=i<9;
  const g=new THREE.Group();g.position.set(rand(-100,100),rand(backLayer?34:30,backLayer?52:46),backLayer?rand(-72,-48):rand(48,72));g.scale.setScalar(rand(.8,1.08));world.add(g);
  const puffCount=5+(i%2);
  for(let j=0;j<puffCount;j++){const radius=rand(2.35,3.15);const puff=mesh(cloudGeo,cloudMat,j*2.45-(puffCount-1)*1.225,rand(-.2,.65),rand(-.9,.9),g);puff.scale.set(radius*1.1,radius*.48,radius*.85);puff.receiveShadow=false;}
  clouds.push({g,speed:rand(.3,.55)});
}
// Swallows circle above the ridge.
const birds=[];const birdMat=new THREE.MeshBasicMaterial({color:0x3f6d79,side:THREE.DoubleSide});
for(let i=0;i<5;i++){
  const g=new THREE.Group();const wings=[];
  for(const side of [-1,1]){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,side*.65,.06,-.15,side*.16,0,.12],3));const wing=mesh(geo,birdMat,0,0,0,g);wing.castShadow=false;wings.push(wing);}
  world.add(g);birds.push({g,wings,phase:i*1.4});
}
// A tiny traveler: blue tunic, warm scarf, boots, backpack and a wooden sword.
const player = new THREE.Group(); player.scale.setScalar(1.2); world.add(player);
const body = new THREE.Group(); player.add(body);
const tunic = mat(0x518e9d), skin = mat(0xe9c29a), hair = mat(0x9c7940), boots = mat(0x574d39), cloth = mat(0xc6c49b), scarfMat = mat(0xd5a15b);
mesh(new THREE.CylinderGeometry(.25,.37,.65,7),tunic,0,1.12,0,body);
mesh(new THREE.CylinderGeometry(.37,.28,.3,7),tunic,0,.73,0,body);
mesh(new THREE.CylinderGeometry(.27,.28,.08,8),boots,0,.9,0,body);
mesh(new THREE.SphereGeometry(.26,12,10),skin,0,1.7,0,body);
const hairCap = mesh(new THREE.SphereGeometry(.28,10,8,0,Math.PI*2,0,Math.PI*.65),hair,0,1.78,0,body);
hairCap.rotation.x=-.12;
mesh(new THREE.BoxGeometry(.36,.21,.16),hair,0,1.78,-.17,body);
mesh(new THREE.TorusGeometry(.2,.07,5,10),scarfMat,0,1.48,0,body).rotation.x=Math.PI/2;
const scarf = mesh(new THREE.BoxGeometry(.16,.48,.05),scarfMat,-.2,1.25,-.28,body); scarf.rotation.z=-.25;
mesh(new THREE.BoxGeometry(.39,.44,.22),cloth,0,1.12,-.29,body);
const sword = mesh(new THREE.BoxGeometry(.06,1.1,.06),palette.trunk,.27,1.2,-.35,body); sword.rotation.z=-.35;
const arms = [], legs = [];
for (const side of [-1,1]) {
  const arm = new THREE.Group(); arm.position.set(side*.33,1.36,0); body.add(arm);
  mesh(new THREE.CylinderGeometry(.09,.075,.42,6),tunic,0,-.18,0,arm); mesh(new THREE.SphereGeometry(.083,7,6),skin,0,-.42,0,arm); arms.push(arm);
  const leg = new THREE.Group(); leg.position.set(side*.16,.67,0); body.add(leg);
  mesh(new THREE.CylinderGeometry(.085,.075,.43,6),cloth,0,-.18,0,leg); mesh(new THREE.BoxGeometry(.17,.23,.28),boots,0,-.4,.045,leg); legs.push(leg);
}
// Stand on the final approach, several body widths outside the altar steps.
let spawn=mountainRoad.at(-1).clone(),spawnRemaining=8.4;
for(let i=mountainRoad.length-1;i>0;i--){
  const end=mountainRoad[i],start=mountainRoad[i-1],length=end.distanceTo(start);
  if(spawnRemaining<=length){spawn.copy(end).lerp(start,spawnRemaining/length);break;}
  spawnRemaining-=length;
}
player.position.set(spawn.x,walkableGround(spawn.x,spawn.z),spawn.z);
player.rotation.y=Math.atan2(-20-spawn.x,-14-spawn.z);
const dog=createDog({THREE,world,ground:walkableGround,obstacles,random:rand});
const shadow=mesh(new THREE.CircleGeometry(.45,24),new THREE.MeshBasicMaterial({color:0x345b49,transparent:true,opacity:.18,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.castShadow=false;
const keys=new Set();let vy=0,airborne=false,walk=0,elapsed=0,lastFrame=performance.now();
let destination=null,navigation=[];
const direction=new THREE.Vector3(),raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
function jump(){if(!airborne){vy=7.6;airborne=true;}}
listen(window,'keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys.add(e.code);destination=null;navigation=[];if(e.code==='Space'&&!e.repeat)jump();});
listen(window,'keyup',e=>keys.delete(e.code));
function clearInput(){keys.clear();}
listen(window,'blur',clearInput);listen(document,'visibilitychange',clearInput);
function pointToGround(e){
  pointer.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObject(terrain,false)[0];
  if(hit){const local=world.worldToLocal(hit.point.clone());if(ground(local.x,local.z)>.32){navigation=routeTo(player.position,local);destination=navigation.shift()||null;}}
}
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 11, 0);
camera.position.set(1300, 1450, 1800);
camera.lookAt(controls.target);
controls.enableDamping = true;
controls.dampingFactor = .08;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.panSpeed = .8;
controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
controls.minPolarAngle = Math.PI * .12;
controls.maxPolarAngle = Math.PI * .43;
controls.minZoom = .55;
controls.maxZoom = 5;
controls.zoomSpeed = .8;
controls.rotateSpeed = .55;
controls.touches.ONE = THREE.TOUCH.ROTATE;
controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
controls.update();
// Orthographic approach uses zoom as well as target motion; moving the camera
// alone would not change the island's apparent size.
const intro={active:true,duration:16,start:performance.now(),progress:0};
const introStartTarget=new THREE.Vector3(0,11,0);
const introEndTarget=world.localToWorld(player.position.clone()).add(new THREE.Vector3(0,1.1,0));
const introRadius=Math.hypot(1300,1800),introAngle=Math.atan2(1300,1800);
function stopIntro(){intro.active=false;}
function updateIntro(now){
  if(!intro.active)return;
  const t=THREE.MathUtils.clamp((now-intro.start)/(intro.duration*1000),0,1);
  intro.progress=t;
  const eased=t*t*(3-2*t),angle=introAngle+Math.PI*2*eased;
  controls.target.lerpVectors(introStartTarget,introEndTarget,eased);
  const radius=THREE.MathUtils.lerp(introRadius,introRadius*.83,eased);
  camera.position.set(controls.target.x+Math.sin(angle)*radius,controls.target.y+THREE.MathUtils.lerp(1450,1250,eased),controls.target.z+Math.cos(angle)*radius);
  camera.zoom=THREE.MathUtils.lerp(.72,1.65,eased);
  camera.updateProjectionMatrix();
  camera.lookAt(controls.target);
  if(t===1)intro.active=false;
}
// A deliberate gesture immediately gives the camera back to the visitor.
listen(canvas,'pointerdown',stopIntro,{capture:true});
listen(canvas,'wheel',stopIntro,{passive:true});
listen(window,'keydown',e=>{if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))stopIntro();});
updateIntro(performance.now());
const pointers = new Map();let gestureHadMultiple=false,lastTap=0;
listen(canvas,'pointerdown',e=>{
  canvas.focus({preventScroll:true});
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:false});
  if(pointers.size>1)gestureHadMultiple=true;
});
listen(canvas,'pointermove',e=>{
  const start=pointers.get(e.pointerId);
  if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>6)start.moved=true;
});
function endPointer(e){
  const start=pointers.get(e.pointerId);
  if(start&&!start.moved&&!gestureHadMultiple&&e.type==='pointerup'&&e.button===0){
    pointToGround(e);
    if(e.pointerType==='touch'){const now=performance.now();if(now-lastTap<300)jump();lastTap=now;}
  }
  pointers.delete(e.pointerId);if(!pointers.size)gestureHadMultiple=false;
}
listen(canvas,'pointerup',endPointer);listen(canvas,'pointercancel',endPointer);
listen(canvas,'dblclick',e=>{e.preventDefault();jump();});
listen(canvas,'contextmenu',e=>e.preventDefault());
listen(window,'blur',()=>{pointers.clear();gestureHadMultiple=false;});
const forward=new THREE.Vector3(),right=new THREE.Vector3();
function resize(){
  const aspect=innerWidth/innerHeight;
  const height=aspect<1?185/aspect:aspect>1.8?128:138;
  camera.left=-height*aspect/2;camera.right=height*aspect/2;camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
}
listen(window,'resize',resize);resize();
// Complete sunrise → day → sunset → night → sunrise in two real minutes.
const cycleStart=performance.now();
const dayCycle=createDayNight({THREE,renderer,scene,camera,sun,moon,hemisphere,oceanMaterial});
let dayOverride=null,dayPhase=.1,nightFactor=0;
function updateDayNight(){
  const result=dayCycle.update((performance.now()-cycleStart)/1000,dayOverride);
  dayPhase=result.phase;nightFactor=result.nightFactor;
  landmarks.update(elapsed,nightFactor);
  forestFlyMat.opacity=nightFactor*.85;
  forestFlySeeds.forEach((fly,i)=>{
    forestFlyPositions[i*3]=fly.x+Math.sin(elapsed*.45+fly.phase)*.6;
    forestFlyPositions[i*3+1]=fly.y+Math.sin(elapsed*.7+fly.phase)*.35;
    forestFlyPositions[i*3+2]=fly.z+Math.cos(elapsed*.4+fly.phase)*.6;
  });
  forestFlyGeo.attributes.position.needsUpdate=true;
}
// Development-only inspection keeps long cycle verification out of the visible scene.
if(process.env.NODE_ENV === "development"){
  window.__windlandsDebug={
    setDayPhase(value){dayOverride=value===null?null:((value%1)+1)%1;},
    getState(){return {elapsed,dayPhase,nightFactor,dog:dog.getState(),player:{x:player.position.x,y:player.position.y,z:player.position.z},summit:{x:-20,z:-14,height:ground(-20,-14)},cycleSeconds:120,roadLength,navigationRemaining:navigation.length,roadObstructions:obstacles.filter(o=>roadDistance(o.x,o.z)<o.r+.3),mainIslandWidth:174,mainIslandDepth:138,landAreaMultiplier:4,islandCount:1,trees:pineSamples.length+treeCrowns.length,camera:{introActive:intro.active,introProgress:intro.progress,zoom:camera.zoom,target:controls.target.toArray(),position:camera.position.toArray(),leftAction:controls.mouseButtons.LEFT,rightAction:controls.mouseButtons.RIGHT},grassCount:grass.count};},
    ground(x,z){return ground(x,z);},
    road:mountainRoad.map(p=>({x:p.x,y:p.y,z:p.z})),
    walkTo(x,z){navigation=routeTo(player.position,new THREE.Vector3(x,ground(x,z),z));destination=navigation.shift()||null;},
  };
}

function animate(){
  if(stopped)return;
  frameId=requestAnimationFrame(animate);
  const now=performance.now(),dt=Math.min((now-lastFrame)/1000,.04);lastFrame=now;elapsed+=dt;time.value=elapsed;
  const horizontal=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
  const vertical=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
  camera.getWorldDirection(forward);forward.y=0;forward.normalize();
  right.crossVectors(forward,camera.up).normalize();
  direction.copy(right).multiplyScalar(horizontal).addScaledVector(forward,-vertical);
  if(!direction.lengthSq()){
    while(destination&&Math.hypot(destination.x-player.position.x,destination.z-player.position.z)<.3)destination=navigation.shift()||null;
    if(destination)direction.set(destination.x-player.position.x,0,destination.z-player.position.z);
  }
  const moving=direction.lengthSq()>.001;let advanced=false;
  if(moving){
    direction.normalize();const speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?7.2:4.2;
    const nx=player.position.x+direction.x*speed*dt,nz=player.position.z+direction.z*speed*dt;
    const blocked=obstacles.some(o=>Math.hypot(nx-o.x,nz-o.z)<o.r+.25)&&!airborne;
    if(!blocked&&canWalk(player.position.x,player.position.z,nx,nz,airborne,player.position.y)){player.position.x=nx;player.position.z=nz;walk+=dt*speed*2.5;advanced=true;}
    else if(destination){destination=null;navigation=[];}
    const angle=Math.atan2(direction.x,direction.z);player.rotation.y+=Math.atan2(Math.sin(angle-player.rotation.y),Math.cos(angle-player.rotation.y))*Math.min(dt*14,1);
  }
  const floor=walkableGround(player.position.x,player.position.z);
  if(airborne){vy-=19*dt;player.position.y+=vy*dt;if(player.position.y<=floor){player.position.y=floor;airborne=false;vy=0;}}else player.position.y=floor;
  const swing=advanced?Math.sin(walk)*.65:Math.sin(elapsed*2)*.025;
  legs[0].rotation.x=airborne?-.45:swing;legs[1].rotation.x=airborne?.4:-swing;
  arms[0].rotation.x=airborne?-1.1:-swing*.7;arms[1].rotation.x=airborne?-1.1:swing*.7;
  body.position.y=!airborne&&advanced?Math.abs(Math.sin(walk))*.07:0;scarf.rotation.x=Math.sin(elapsed*6)*.12+(moving?.4:0);
  shadow.position.set(player.position.x,floor+.035,player.position.z);shadow.material.opacity=.18/(1+Math.max(0,player.position.y-floor)*.4);
  updateIntro(now);
  controls.update();
  dog.update(dt,elapsed,player.position);
  updateDayNight();
  boat.position.y=.25+Math.sin(elapsed*.9)*.055;boat.rotation.z=Math.sin(elapsed*.65)*.025;
  for(const cloud of clouds){cloud.g.position.x+=dt*cloud.speed;if(cloud.g.position.x>115)cloud.g.position.x=-115;}
  for(const {crown,phase} of treeCrowns){const gust=.75+.25*Math.sin(elapsed*.38+phase*.3);crown.rotation.z=(Math.sin(elapsed*1.1+phase)*.035+.02)*gust;crown.rotation.x=Math.cos(elapsed*.85+phase)*.024*gust;}
  for(const {g,wings,phase} of birds){const a=elapsed*.12+phase;g.position.set(Math.cos(a)*13,19+Math.sin(a*2)*1.2,Math.sin(a)*8-6);g.rotation.y=-a;wings[0].rotation.z=Math.sin(elapsed*4+phase)*.25;wings[1].rotation.z=-Math.sin(elapsed*4+phase)*.25;}
  dayCycle.renderSky(renderer,camera);
  renderer.render(scene,camera);
}
const debugState=process.env.NODE_ENV === "development"?window.__windlandsDebug:undefined;
animate();

return () => {
  if(stopped)return;
  stopped=true;
  cancelAnimationFrame(frameId);
  removeListeners.forEach(remove=>remove());
  controls.dispose();
  dayCycle.dispose();
  const geometries=new Set(),materials=new Set(),textures=new Set([ramp,terrainHeightMap]);
  scene.traverse(object=>{
    if(object.geometry)geometries.add(object.geometry);
    if(object.isInstancedMesh)object.dispose();
    const list=Array.isArray(object.material)?object.material:object.material?[object.material]:[];
    list.forEach(material=>{
      materials.add(material);
      Object.values(material).forEach(value=>{if(value?.isTexture)textures.add(value);});
      Object.values(material.uniforms||{}).forEach(uniform=>{if(uniform.value?.isTexture)textures.add(uniform.value);});
    });
  });
  geometries.forEach(geometry=>geometry.dispose());
  materials.forEach(material=>material.dispose());
  textures.forEach(texture=>texture.dispose());
  renderer.dispose();
  renderer.forceContextLoss();
  canvas.remove();
  if(debugState&&window.__windlandsDebug===debugState)delete window.__windlandsDebug;
};
}
