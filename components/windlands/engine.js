import { createWeather } from './weather.js';
import { createLens } from './lens.js';
import { createPanel } from './panel.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createTraveler } from './traveler.js';
import { createDash, turnTowards } from './dash.js';
import { pickActor } from './picking.js';
import { createDog } from './dog.js';
import { createLandmarks } from './landmarks.js';
import { createDayNight } from './daylight.js';
import {
  ground,
  terrainSlope,
  walkingHeight as walkableGround,
  canWalk,
  roadHalfWidth,
  roadDistance,
  routeTo,
  chestSpot,
  inCave,
} from './terrain.js';
import { createVillage, places } from './village.js';
import { createCave, cutEntrance } from './cave.js';
import { createValley, clearLand } from './valley.js';
import { createWildlife } from './wildlife.js';

/** Mount a standalone, disposable Three.js island inside a client-side host. */
export function mountWindlands(container) {
  let stopped = false,
    frameId = 0;
  const removeListeners = [];
  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    removeListeners.push(() => target.removeEventListener(type, handler, options));
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.55 : 1.8));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x8ed5e0);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute(
    'aria-label',
    '小岛风景，左键拖动平移，右键或 Shift 加左键拖动旋转，滚轮或双指缩放，点击道路移动，点小男孩或小动物让他们跑开，双击跳跃',
  );
  container.appendChild(canvas);
  Object.assign(canvas.style, {
    display: 'block',
    width: '100%',
    height: '100%',
    touchAction: 'none',
    userSelect: 'none',
    outline: 'none',
  });
  const scene = new THREE.Scene();

  const camera = new THREE.OrthographicCamera(-50, 50, 30, -30, 0.1, 9000);
  const hemisphere = new THREE.HemisphereLight(0xcceeff, 0x537b54, 1.65);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
  sun.position.set(-90, 160, 90);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -145, right: 145, top: 135, bottom: -135, near: 1, far: 480 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.075;
  sun.shadow.bias = -0.00025;
  sun.shadow.radius = 2.5;
  scene.add(sun);
  const moon = new THREE.DirectionalLight(0x8eb6ff, 0);
  moon.position.set(80, 120, -70);
  scene.add(moon);
  const world = new THREE.Group();
  world.scale.set(1.5, 1.33, 1.5);
  scene.add(world);
  const ramp = new THREE.DataTexture(new Uint8Array([105, 160, 210, 255]), 4, 1, THREE.RedFormat);
  ramp.needsUpdate = true;
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  const mat = (color, extras = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extras });
  const palette = {
    trunk: mat(0x746044),
    leaves: mat(0x419c54),
    leavesLight: mat(0x8bcd55),
    stone: mat(0xb8b2a1),
    stoneLight: mat(0xe4d8bf),
    dark: mat(0x3b5146),
  };
  let seed = 6042;
  function rand(a = 0, b = 1) {
    seed = (seed * 16807) % 2147483647;
    return a + (seed / 2147483647) * (b - a);
  }
  const waterY = 0;
  const smooth = (a, b, x) => {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  function mesh(geo, material, x = 0, y = 0, z = 0, parent = world) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const terrainGeo = new THREE.PlaneGeometry(200, 156, 280, 220);
  terrainGeo.rotateX(-Math.PI / 2);
  const positions = terrainGeo.attributes.position;
  const colors = [];
  const terrainHeightData = new Uint8Array(positions.count * 4);
  const color = new THREE.Color();
  const green = new THREE.Color(0x7fae34),
    lightGreen = new THREE.Color(0xb7d342),
    highGreen = new THREE.Color(0x76a633);
  const sand = new THREE.Color(0xf1dfae),
    wetSand = new THREE.Color(0xb6dac3),
    cliff = new THREE.Color(0x898681);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      z = positions.getZ(i),
      y = ground(x, z);
    positions.setY(i, y);
    const packed = Math.round(THREE.MathUtils.clamp((y + 16) / 64, 0, 1) * 65535);
    terrainHeightData[i * 4] = packed >> 8;
    terrainHeightData[i * 4 + 1] = packed & 255;
    terrainHeightData[i * 4 + 3] = 255;
    const variation = (Math.sin(x * 0.21 + z * 0.07) + Math.cos(z * 0.25 - x * 0.08)) * 0.5;
    color
      .copy(green)
      .lerp(lightGreen, 0.3 + variation * 0.2)
      .lerp(highGreen, smooth(10, 32, y) * 0.4);
    const slope = terrainSlope(x, z);
    if (y > 4) color.lerp(cliff, smooth(0.61, 1.38, slope) * 0.97);
    color.lerp(sand, 1 - smooth(0.5, 2, y));
    if (y < 0.35) color.lerp(wetSand, 1 - smooth(-1.5, 0.35, y));
    colors.push(color.r, color.g, color.b);
  }
  terrainGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  cutEntrance(terrainGeo);
  terrainGeo.computeVertexNormals();
  const terrainMeshGeo = terrainGeo.toNonIndexed();
  terrainMeshGeo.computeVertexNormals();
  const faceColor = terrainMeshGeo.attributes.color;
  for (let i = 0; i < faceColor.count; i++) {
    if (terrainMeshGeo.attributes.position.getY(i) < 2) continue;
    const steepness = 1 - terrainMeshGeo.attributes.normal.getY(i);
    color.fromBufferAttribute(faceColor, i).lerp(cliff, smooth(0.29, 0.68, steepness) * 0.95);
    faceColor.setXYZ(i, color.r, color.g, color.b);
  }
  terrainGeo.dispose();
  const terrain = mesh(terrainMeshGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  const terrainHeightMap = new THREE.DataTexture(
    terrainHeightData,
    281,
    221,
    THREE.RGBAFormat,
    THREE.UnsignedByteType,
  );
  terrainHeightMap.minFilter = terrainHeightMap.magFilter = THREE.LinearFilter;
  terrainHeightMap.generateMipmaps = false;
  terrainHeightMap.needsUpdate = true;
  terrain.castShadow = true;
  const summer = terrainMeshGeo.attributes.color.array.slice();
  function repaint(season) {
    const attr = terrainMeshGeo.attributes.color;
    attr.array.set(summer);
    const tint = new THREE.Color([0x99ce63, 0x94bf39, 0xe5993d, 0xe6faff][season]);
    for (let i = 0; i < attr.count && season !== 1; i++) {
      color.fromBufferAttribute(attr, i);
      if (color.g > color.r * 1.025) color.lerp(tint, season === 3 ? 0.92 : 0.66);
      attr.setXYZ(i, color.r, color.g, color.b);
    }
    attr.needsUpdate = true;
    valley.season(season);
    grass.visible = season !== 3;
    grassMat.color.set([0x71bf57, 0x87bc37, 0xdb8c3d, 0xeeeeee][season]);
  }

  // Layered wave normals, view-dependent sky reflection and depth-tinted water.
  const time = { value: 0 };
  const oceanMaterial = new THREE.ShaderMaterial({
    uniforms: {
      time,
      terrainHeightMap: { value: terrainHeightMap },
      shallow: { value: new THREE.Color(0x61c7bc) },
      deep: { value: new THREE.Color(0x147792) },
      sky: { value: new THREE.Color(0xb9dce9) },
      daylight: { value: 1 },
      lightDirection: { value: new THREE.Vector3(-0.45, 0.8, 0.35) },
    },
    vertexShader: `uniform float time; varying vec3 worldPosition;
    void main(){vec3 p=position;
      p.y=sin(p.x*.075+p.z*.04-time*.7)*.065+sin(p.x*-.045+p.z*.105-time*.95)*.045;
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
      float a=atan(local.y/53.,local.x/76.);
      float r=length(local/vec2(76.,53.))/(1.+.075*sin(a*3.+.6)+.045*cos(a*5.-.3));
      float depth=max(0.,-islandHeight(local,r)*1.12)+max(0.,r-1.24)*8.;
      float clarity=exp(-depth*.114);
      vec3 waterColor=mix(deep,shallow,clarity);
      waterColor*=.76+.46*fbm(p*vec2(.11,.47)+time*.094);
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
      float froth=1.-smoothstep(.09,.55,depth+.2*sin(local.x*2.+time));
      color+=vec3(.8,1.,1.)*(froth*(.42+.46*broken)+shore*wash*.27)*(.14+.86*daylight);
      float change=noise(p*vec2(.96,3.)+time*.17);
      float glint=smoothstep(.78,.995,change+noise(p*.05+time*.032)*.15);
      float gold=exp(-abs(p.x-light.x*152.+p.y*.25)*.031)*(1.-smoothstep(-110.,78.,p.y));
      color+=vec3(1.,.72,.42)*gold*(.21+glint*1.52)*daylight;
      float star=pow(hash(floor(p*.39)),44.)*pow(max(0.,1.-length(fract(p*.39)-.5)*6.),2.);
      color+=vec3(.75,.86,1.)*star*(1.-daylight);
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const oceanGeo = new THREE.PlaneGeometry(12000, 12000, 256, 256);
  oceanGeo.rotateX(-Math.PI / 2);
  const ocean = mesh(oceanGeo, oceanMaterial, 0, waterY, 0, scene);
  ocean.castShadow = ocean.receiveShadow = false;

  const obstacles = [];
  const village = createVillage({ world, mesh, obstacles });
  const cave = createCave(world);
  const valley = createValley({ world, mesh, rand, obstacles, time });
  const runners = [];
  const wildlife = createWildlife(world, obstacles, runners);
  const windUniform = time;
  const grassGeo = new THREE.BufferGeometry();
  const grassVerts = [];
  for (const angle of [0, Math.PI / 2]) {
    const dx = Math.cos(angle),
      dz = Math.sin(angle),
      levels = [0, 0.32, 0.67, 1.04],
      widths = [0.085, 0.065, 0.035, 0];
    for (let segment = 0; segment < levels.length - 1; segment++) {
      const low = levels[segment],
        high = levels[segment + 1],
        lowWidth = widths[segment],
        highWidth = widths[segment + 1];
      const a = [-dx * lowWidth, low, -dz * lowWidth],
        b = [dx * lowWidth, low, dz * lowWidth],
        c = [-dx * highWidth, high, -dz * highWidth],
        d = [dx * highWidth, high, dz * highWidth];
      grassVerts.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  }
  grassGeo.setAttribute('position', new THREE.Float32BufferAttribute(grassVerts, 3));
  grassGeo.computeVertexNormals();
  const grassMat = mat(0x71b948, { side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = windUniform;
    shader.vertexShader = 'uniform float windTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
    float worldX=instanceMatrix[3].x, worldZ=instanceMatrix[3].z;
    float bladeHeight=max(position.y,0.0);
    float waveA=sin(windTime*1.35+worldX*.105+worldZ*.14);
    float waveB=sin(windTime*.72-worldX*.055+worldZ*.08+1.1);
    transformed.x += (waveA*.46+waveB*.16)*bladeHeight*bladeHeight;
  `,
    );
  };
  const grass = new THREE.InstancedMesh(grassGeo, grassMat, 17500),
    dummy = new THREE.Object3D();
  let gi = 0;
  for (let i = 0; i < 95000 && gi < 17500; i++) {
    const x = rand(-84, 84),
      z = rand(-59, 59),
      y = ground(x, z);
    if (
      !clearLand(x, z) ||
      y < 1.9 ||
      terrainSlope(x, z) > 0.8 ||
      Math.hypot(x + 20, z + 14) < 5 ||
      roadDistance(x, z) < roadHalfWidth + 0.2
    )
      continue;
    dummy.position.set(x, y, z);
    dummy.rotation.y = 0;
    dummy.scale.setScalar(rand(0.37, 0.83));
    dummy.updateMatrix();
    grass.setMatrixAt(gi++, dummy.matrix);
  }
  grass.count = gi;
  world.add(grass);
  const landmarks = createLandmarks({
    THREE,
    world,
    ground,
    mesh,
    mat,
    palette,
    obstacles,
    random: rand,
    roadDistance,
  });
  const forestFlyPositions = new Float32Array(90 * 3),
    forestFlySeeds = [];
  for (let i = 0; i < 90; i++) {
    let x = rand(-48, 48),
      z = rand(-36, 36);
    if (ground(x, z) < 2) {
      x = -30 + rand(-6, 6);
      z = 14 + rand(-6, 6);
    }
    forestFlySeeds.push({ x, z, y: ground(x, z) + rand(0.7, 3), phase: rand(0, 6) });
  }
  const forestFlyGeo = new THREE.BufferGeometry();
  forestFlyGeo.setAttribute('position', new THREE.BufferAttribute(forestFlyPositions, 3));
  const forestFlyMat = new THREE.PointsMaterial({
    color: 0xb4f5b2,
    size: 2,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const forestFlies = new THREE.Points(forestFlyGeo, forestFlyMat);
  forestFlies.frustumCulled = false;
  world.add(forestFlies);

  const clouds = [],
    cloudMat = mat(0xffffff),
    cloudGeo = new THREE.SphereGeometry(1, 9, 7);
  for (const [x, z] of [
    [-68, -52],
    [62, -55],
    [-74, 79],
    [72, 78],
    [-102, 0],
    [97, 10],
  ]) {
    const g = new THREE.Group();
    g.position.set(x, 9, z);
    world.add(g);
    for (let j = 0; j < 6; j++) {
      const radius = rand(2.3, 3.5);
      const puff = mesh(cloudGeo, cloudMat, j * 2.5 - 6, rand(-0.2, 0.65), rand(-0.9, 0.9), g);
      puff.scale.set(radius * 1.1, radius * 0.52, radius * 0.85);
      puff.receiveShadow = puff.castShadow = false;
    }
    clouds.push({ g, x, z });
  }
  // Swallows circle above the ridge.
  const birds = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xfff9ea, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const wings = [];
    for (const side of [-1, 1]) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, 0, side * 0.65, 0.06, -0.15, side * 0.16, 0, 0.12], 3),
      );
      const wing = mesh(geo, birdMat, 0, 0, 0, g);
      wing.castShadow = false;
      wings.push(wing);
    }
    world.add(g);
    const bird = {
      group: g,
      height: 0,
      radius: 1.35,
      wings,
      phase: i * 1.4,
      lift: 0,
      burst: 0,
      flap: i * 1.4,
      flee() {
        bird.burst = 1;
      },
    };
    birds.push(bird);
  }
  const traveler = createTraveler(world);
  const player = traveler.group;
  const dash = createDash(player.position, obstacles, 11.5, 8.3, 0.25, runners);
  player.position.set(-4, 4, 29);
  player.rotation.y = 0.29;
  const dog = createDog({ THREE, world, ground: walkableGround, canWalk, obstacles, runners, random: rand });
  const shadow = mesh(
    new THREE.CircleGeometry(0.6, 24),
    new THREE.MeshBasicMaterial({ color: 0x345b49, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.castShadow = false;
  const keys = new Set();
  let vy = 0,
    airborne = false,
    elapsed = 0,
    lastFrame = performance.now();
  let destination = null,
    navigation = [];
  const direction = new THREE.Vector3(),
    raycaster = new THREE.Raycaster(),
    pointer = new THREE.Vector2();
  let trail = false,
    following = false,
    watching = false,
    showTime = Infinity,
    inside = false;
  function faceTreasure() {
    turnTowards(player, Math.atan2(chestSpot.x - player.position.x, chestSpot.z - player.position.z), 1);
  }
  function stopJourney() {
    trail = following = watching = false;
    destination = null;
    navigation = [];
  }
  const actors = [
    {
      group: player,
      height: traveler.height,
      radius: traveler.radius,
      flee(away) {
        stopJourney();
        dash.start(away);
      },
    },
    dog,
    ...wildlife,
    ...birds,
  ];
  function jump() {
    if (!airborne) {
      vy = 7.6;
      airborne = true;
    }
  }
  const moves = [
    'Space',
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ShiftLeft',
    'ShiftRight',
  ];
  listen(window, 'keydown', (e) => {
    if (
      e.target.closest?.('input,textarea,select,button,a') ||
      !moves.includes(e.code) ||
      panel.photo ||
      panel.expanded
    )
      return;
    e.preventDefault();
    keys.add(e.code);
    dash.stop();
    if (e.code.startsWith('Shift')) return;
    if (trail || watching) trip = null;
    stopJourney();
    if (e.code === 'Space' && !e.repeat) jump();
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  function clearInput() {
    keys.clear();
  }
  listen(window, 'blur', clearInput);
  listen(document, 'visibilitychange', clearInput);
  function aim(e) {
    pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    raycaster.setFromCamera(pointer, camera);
  }
  function pointToGround(e) {
    aim(e);
    if (panel.photo || panel.expanded) return;
    const hit = raycaster.intersectObjects(
      [...village.targets, terrain, village.bridge, landmarks.altar, cave.rock, cave.chest],
      true,
    )[0];
    const chestHit = hit && cave.chest.getObjectById(hit.object.id);
    if (chestHit && inside) {
      panel.unpin();
      if (cave.open(elapsed)) {
        dash.stop();
        stopJourney();
        watching = true;
        showTime = 0;
        faceTreasure();
      }
      return true;
    }
    const picked = pickActor(actors, camera, raycaster, e, hit?.distance ?? Infinity, innerWidth, innerHeight);
    if (picked) {
      picked.actor.flee(picked.away);
      canvas.style.cursor = '';
      return true;
    }
    if (!hit) {
      panel.unpin();
      return;
    }
    if (chestHit || cave.rock.getObjectById(hit.object.id)) {
      panel.unpin();
      if (!inside) fly('trail');
      else if (cave.floor.getObjectById(hit.object.id)) {
        const pos = world.worldToLocal(hit.point.clone());
        stopJourney();
        dash.stop();
        destination = pos;
      } else fly('cave');
      return true;
    }
    let obj = hit.object;
    while (obj && !obj.userData.place) obj = obj.parent;
    if (obj) {
      panel.visit(obj.userData.place);
      return;
    }
    panel.unpin();
    const local = world.worldToLocal(hit.point.clone());
    if (walkableGround(local.x, local.z) > 0.32) {
      dash.stop();
      stopJourney();
      navigation = routeTo(player.position, local);
      destination = navigation.shift() || null;
    }
  }
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 10, 0);
  camera.position.set(0, 550, 900);
  camera.lookAt(controls.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.panSpeed = 0.8;
  controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
  controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
  controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
  controls.minPolarAngle = Math.PI * 0.12;
  controls.maxPolarAngle = Math.PI * 0.45;
  controls.minZoom = 0.55;
  controls.maxZoom = 11;
  controls.zoomSpeed = 0.8;
  controls.rotateSpeed = 0.55;
  controls.touches.ONE = THREE.TOUCH.ROTATE;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  controls.update();

  const homePosition = camera.position.clone(),
    homeLook = controls.target.clone();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let trip = null;
  const anchor = new THREE.Vector3();
  function frameSite(id) {
    if (['cave', 'sky', 'trail', 'exitView'].includes(id)) {
      const aspect = innerWidth / innerHeight;
      let focus, offset, width;
      if (id === 'sky') {
        focus = [0, 44, -14];
        offset = [0, 166, -960];
        width = Math.max(144, 132 * aspect);
      } else if (id === 'trail') {
        focus = [player.position.x, player.position.y + 2, player.position.z];
        offset = [-690, 711, 340];
        width = Math.max(64, 56 * aspect);
      } else if (id === 'exitView') {
        focus = [-18, 10, -30];
        offset = [-225, 490, -950];
        width = Math.max(64, 50 * aspect);
      } else {
        focus = [-18, 9.34, -27];
        offset = [0, 192, -960];
        width = Math.max(25, 20 * aspect);
      }
      const target = world.localToWorld(new THREE.Vector3(...focus));
      return {
        target,
        position: target.clone().add(new THREE.Vector3(...offset)),
        zoom: Math.min(controls.maxZoom, (camera.right - camera.left) / width),
      };
    }
    const site = places[id];
    if (!site) return { target: homeLook.clone(), position: homePosition.clone(), zoom: 1 };
    const floor = id === 'pier' ? 1.1 : ground(site.x, site.z);
    const zoom = Math.min(10, (camera.right - camera.left) / Math.max(51, (34 * innerWidth) / innerHeight));
    const offset = new THREE.Vector3(id === 'house' ? 336 : -336, 474, 930);
    // Frame the roof below the navigation and leave room for a full-size bubble.
    const verticalScale = Math.hypot(offset.x, offset.z) / offset.length();
    const clearance = Math.max(
      0,
      Math.min(innerHeight * 0.19, innerHeight * 0.5 - (innerHeight < 520 ? 97 : 211)),
    );
    const targetHeight = Math.max(
      site.roof * 0.4,
      site.roof -
        (clearance * (camera.top - camera.bottom)) / (innerHeight * zoom * world.scale.y * verticalScale),
    );
    const target = world.localToWorld(new THREE.Vector3(site.x, floor + targetHeight, site.z));
    anchor.set(site.x, floor + site.roof, site.z);
    world.localToWorld(anchor);
    return { target, position: target.clone().add(offset), zoom };
  }
  const orbit = new THREE.Spherical();
  const delta = new THREE.Vector3();
  function fly(id) {
    if (id === 'trail' || id === 'exit') {
      dash.stop();
      stopJourney();
      trail = true;
      following = id === 'trail';
      const end = id === 'trail' ? { x: -16.65, z: -25.85 } : { x: -18.2, z: -35.65 };
      navigation = routeTo(player.position, end);
      destination = navigation.shift();
      if (id === 'exit') id = 'exitView';
      else if (inside || (player.position.z < -29 && Math.abs(player.position.x + 18) < 10)) id = 'cave';
    } else if (id !== 'cave' && id !== 'sky' && (trail || watching)) stopJourney();
    if (id === 'cave') following = false;
    const { target, position, zoom } = frameSite(id);
    // Interpolate the shortest camera arc, even when approaching from the back.
    const from = new THREE.Spherical().setFromVector3(delta.subVectors(camera.position, controls.target));
    const to = new THREE.Spherical().setFromVector3(delta.subVectors(position, target));
    const yaw = to.theta - from.theta;
    trip = {
      id,
      start: performance.now(),
      target,
      zoom,
      from,
      to,
      turn: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
      look: controls.target.clone(),
      initial: camera.zoom,
    };
  }
  function moveCamera(now, dt) {
    if (trip) {
      const p = Math.min(1, (now - trip.start) / (reduceMotion ? 1 : 880)),
        t = 1 - (1 - p) ** 3 * (1 + 1.2 * p);
      if (trip.id === 'trail') {
        world.localToWorld(trip.target.copy(player.position));
        trip.target.y += 3;
      }
      camera.zoom = THREE.MathUtils.lerp(trip.initial, trip.zoom, t);
      // Couple pan to orthographic zoom, so the selected building travels steadily to centre.
      controls.target.lerpVectors(trip.look, trip.target, (t * trip.zoom) / camera.zoom);
      orbit.set(
        THREE.MathUtils.lerp(trip.from.radius, trip.to.radius, t),
        THREE.MathUtils.lerp(trip.from.phi, trip.to.phi, t),
        trip.from.theta + trip.turn * t,
      );
      camera.position.setFromSpherical(orbit).add(controls.target);
      camera.updateProjectionMatrix();
      if (p >= 1) trip = null;
    } else if (following && !inside && destination) {
      const pos = player.position;
      const angle = THREE.MathUtils.smoothstep(12 - pos.z, 0, 42) * 1.9 + 1.11;
      const focus = world.localToWorld(delta.copy(pos));
      focus.y += 3;
      controls.target.lerp(focus, 1 - Math.exp(-dt * 6));
      camera.position.set(-Math.sin(angle) * 760, 710, Math.cos(angle) * 760).add(controls.target);
    } else if (panel.orbit && !inside && !watching && !trail) {
      camera.position
        .sub(controls.target)
        .applyAxisAngle(camera.up, dt * 0.044)
        .add(controls.target);
    }
    controls.update();
  }
  controls.addEventListener('start', () => {
    trip = null;
    watching = following = false;
  });
  const pointers = new Map();
  let gestureHadMultiple = false,
    lastTap = 0;
  listen(canvas, 'pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: false });
    if (pointers.size > 1) gestureHadMultiple = true;
  });
  let actorTapTime = -Infinity;
  listen(canvas, 'pointermove', (e) => {
    if (e.pointerType === 'mouse' && !pointers.size && !panel.photo && !panel.expanded) {
      aim(e);
      const picked = pickActor(actors, camera, raycaster, e, Infinity, innerWidth, innerHeight);
      const overChest = inside && raycaster.intersectObject(cave.chest, true).length > 0;
      canvas.style.cursor = picked || overChest ? 'pointer' : '';
    } else canvas.style.cursor = '';
    const start = pointers.get(e.pointerId);
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) start.moved = true;
  });
  function endPointer(e) {
    const start = pointers.get(e.pointerId);
    if (start && !start.moved && !gestureHadMultiple && e.type === 'pointerup' && e.button === 0) {
      if (pointToGround(e)) {
        actorTapTime = performance.now();
        lastTap = -Infinity;
      } else if (!panel.photo && !panel.pinned && !panel.expanded && e.pointerType === 'touch') {
        const now = performance.now();
        if (now - lastTap < 300) jump();
        lastTap = now;
      }
    }
    pointers.delete(e.pointerId);
    if (!pointers.size) gestureHadMultiple = false;
  }
  listen(canvas, 'pointerup', endPointer);
  listen(canvas, 'pointercancel', endPointer);
  listen(canvas, 'dblclick', (e) => {
    e.preventDefault();
    if (!panel.photo && !panel.pinned && !panel.expanded && performance.now() - actorTapTime > 500) jump();
  });
  listen(canvas, 'contextmenu', (e) => e.preventDefault());
  listen(window, 'blur', () => {
    pointers.clear();
    gestureHadMultiple = false;
  });
  const forward = new THREE.Vector3(),
    right = new THREE.Vector3();
  let panel,
    resized = false;
  function resize() {
    const aspect = innerWidth / innerHeight;
    const portrait = aspect < 0.85;
    const height = portrait ? Math.max(276, 192 / aspect) : Math.max(150, 256 / aspect);
    const change = homePosition.x !== 0;
    if (portrait !== change) {
      homePosition.set(...(portrait ? [587, 845, 188] : [0, 550, 900]));
      camera.position.copy(homePosition);
      controls.target.copy(homeLook);
      camera.zoom = 1;
      trip = null;
      controls.update();
    }
    camera.left = (-height * aspect) / 2;
    camera.right = (height * aspect) / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
    resized = true;
    const activeView = panel?.pinned || (watching && showTime >= 0.87 ? 'sky' : inside ? 'cave' : null);
    if (activeView) {
      const frame = frameSite(activeView);
      controls.target.copy(frame.target);
      camera.position.copy(frame.position);
      camera.zoom = frame.zoom;
      trip = null;
      controls.update();
      camera.updateProjectionMatrix();
    }
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 1.55 : 1.8));
  }
  listen(window, 'resize', resize);
  resize();

  const dayCycle = createDayNight({ THREE, renderer, scene, camera, sun, moon, hemisphere, oceanMaterial });
  let nightFactor = 0;
  function updateDayNight() {
    const dusk = smooth(0.8, 2.06, showTime) * (1 - smooth(7.42, 8.84, showTime));
    const phase = THREE.MathUtils.lerp(panel.phase, panel.phase < 0.12 ? -0.4 : 0.6, dusk);
    const result = dayCycle.update(elapsed, phase);
    nightFactor = result.nightFactor;
    if (activeSeason !== panel.season) {
      activeSeason = panel.season;
      repaint(activeSeason);
    }
    weather(elapsed, panel.sky, activeSeason, phase, nightFactor, camera.position.distanceTo(controls.target));
    landmarks.update(elapsed, nightFactor);
    forestFlyMat.opacity = nightFactor * 0.85;
    forestFlySeeds.forEach((fly, i) => {
      forestFlyPositions[i * 3] = fly.x + Math.sin(elapsed * 0.45 + fly.phase) * 0.6;
      forestFlyPositions[i * 3 + 1] = fly.y + Math.sin(elapsed * 0.7 + fly.phase) * 0.35;
      forestFlyPositions[i * 3 + 2] = fly.z + Math.cos(elapsed * 0.4 + fly.phase) * 0.6;
    });
    forestFlyGeo.attributes.position.needsUpdate = true;
  }
  const lens = createLens(renderer, camera, render);
  const weather = createWeather({ world, scene, sun, hemisphere, oceanMaterial, rand });
  let activeSeason = -1,
    defocus = 0;
  const projected = new THREE.Vector3();
  panel = createPanel({
    container,
    listen,
    fly,
    camera,
    plant: valley.garden,
    lock(locked) {
      controls.enabled = !locked;
      clearInput();
      lastFrame = performance.now();
    },
    shoot: () => lens.capture(defocus),
    adjust(active, hide, exposure, blur) {
      if (active) {
        keys.clear();
        dash.stop();
        stopJourney();
        trip = null;
      }
      player.visible = shadow.visible = dog.group.visible = !hide;
      renderer.toneMappingExposure = 1.07 * Math.pow(2, exposure);
      defocus = blur;
    },
  });
  function animate() {
    if (stopped) return;
    frameId = requestAnimationFrame(animate);
    const now = performance.now();
    if (document.hidden || (panel.covered && !resized)) return;
    resized = false;
    const dt = Math.min((now - lastFrame) / 1000, 0.04);
    lastFrame = now;
    elapsed += dt;
    time.value = elapsed;
    const horizontal =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const vertical =
      Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, camera.up).normalize();
    direction.copy(right).multiplyScalar(horizontal).addScaledVector(forward, -vertical);
    if (!direction.lengthSq()) {
      while (destination && Math.hypot(destination.x - player.position.x, destination.z - player.position.z) < 0.3)
        destination = navigation.shift() || null;
      if (destination) direction.set(destination.x - player.position.x, 0, destination.z - player.position.z);
    }
    const moving = direction.lengthSq() > 0.001;
    let pace = 0;
    if (dash.active) {
      pace = dash.step(dt);
      turnTowards(player, dash.heading, dt, 20);
    } else if (moving) {
      direction.normalize();
      const speed = trail ? 9.6 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 7.2 : 4.2;
      const nx = player.position.x + direction.x * speed * dt,
        nz = player.position.z + direction.z * speed * dt;
      const blocked = obstacles.some((o) => Math.hypot(nx - o.x, nz - o.z) < o.r + 0.25) && !airborne;
      if (!blocked && canWalk(player.position.x, player.position.z, nx, nz, airborne, player.position.y)) {
        player.position.x = nx;
        player.position.z = nz;
        pace = speed;
      } else if (destination) {
        if (trail) panel.toast('前面有障碍，换个位置再出发');
        stopJourney();
      }
      turnTowards(player, Math.atan2(direction.x, direction.z), dt);
    }
    const floor = walkableGround(player.position.x, player.position.z);
    if (airborne) {
      vy -= 19 * dt;
      player.position.y += vy * dt;
      if (player.position.y <= floor) {
        player.position.y = floor;
        airborne = false;
        vy = 0;
      }
    } else player.position.y = floor;
    traveler.update(dt, elapsed, pace, airborne);
    shadow.position.set(player.position.x, floor + 0.035, player.position.z);
    shadow.material.opacity = 0.18 / (1 + Math.max(0, player.position.y - floor) * 0.4);

    const wasInside = inside;
    inside = inCave(player.position.x, player.position.z);
    if (inside && !wasInside && !panel.photo && !panel.pinned) fly('cave');
    if (wasInside && !inside && !trail && !panel.photo && !panel.pinned) fly('exitView');
    if (trail && !destination) {
      trail = following = false;
      if (inside) faceTreasure();
    }
    const previousShowTime = showTime;
    showTime = cave.update(elapsed);
    if (watching) {
      if (previousShowTime < 0.87 && showTime >= 0.87) fly('sky');
      if (previousShowTime < 7.85 && showTime >= 7.85) {
        fly('cave');
        watching = false;
      }
    }
    const hideExit = !inside || watching || Boolean(panel.pinned) || panel.expanded;
    if (panel.exitButton.hidden !== hideExit) panel.exitButton.hidden = hideExit;
    moveCamera(now, dt);
    dog.update(dt, elapsed, player.position);
    updateDayNight();
    village.update(elapsed, nightFactor);
    for (const animal of wildlife) animal.update(dt, elapsed);
    valley.update(elapsed);
    for (const { g, x, z } of clouds) {
      g.position.x = x + Math.sin(elapsed * 0.043 + z) * 7;
    }
    for (const bird of birds) {
      const { group: g, wings } = bird;
      bird.burst = Math.max(0, bird.burst - dt * 0.65);
      bird.lift += (bird.burst - bird.lift) * (1 - Math.exp(-dt * 4));
      bird.phase += dt * (0.14 + bird.burst * 0.72);
      bird.flap += dt * (4 + bird.burst * 12);
      const a = bird.phase;
      g.position.set(Math.cos(a) * 48, 8 + Math.sin(a * 2) * 2 + bird.lift * 11, Math.sin(a) * 12 + 52);
      g.rotation.y = Math.atan2(-48 * Math.sin(a), 12 * Math.cos(a));
      g.scale.setScalar(2.3);
      wings[0].rotation.z = Math.sin(bird.flap) * (0.35 + bird.burst * 0.42);
      wings[1].rotation.z = -wings[0].rotation.z;
    }
    if (panel.pinned && !trip) {
      camera.updateMatrixWorld();
      projected.copy(anchor).project(camera);
      panel.position(((projected.x + 1) * innerWidth) / 2, ((1 - projected.y) * innerHeight) / 2);
    }
    panel.syncZoom();
    lens.render(defocus);
  }
  function render() {
    dayCycle.renderSky(renderer, camera);
    renderer.render(scene, camera);
  }

  animate();

  return () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frameId);
    removeListeners.forEach((remove) => remove());
    controls.dispose();
    panel.dispose();
    lens.dispose();
    dayCycle.dispose();
    sun.shadow.dispose();
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set([ramp, terrainHeightMap]);
    scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.isInstancedMesh) object.dispose();
      const list = Array.isArray(object.material) ? object.material : object.material ? [object.material] : [];
      list.forEach((material) => {
        materials.add(material);
        Object.values(material).forEach((value) => {
          if (value?.isTexture) textures.add(value);
        });
        Object.values(material.uniforms || {}).forEach((uniform) => {
          if (uniform.value?.isTexture) textures.add(uniform.value);
        });
      });
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}
