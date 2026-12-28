import * as THREE from 'three';
import { ground, creek, paths, sites, terrainSlope, roadDistance } from './terrain.js';
import { builder } from './village.js';

const fallHeight = 14.97;
const fallRun = 10.15;
const gravity = 9.81;

// The mesh and its white streaks share the same streamlines. Vertical displacement
// is quadratic in elapsed flight time, while downstream speed stays constant.
function cascade(t, u) {
  const bend = Math.sin(t * 3);
  return [
    9.4 + 1.56 * bend + (u - 0.5) * (4.94 - 1.68 * bend),
    21.25 - fallHeight * t * t + 0.09 * Math.cos(u * 27),
    -9.8 + fallRun * t + 0.24 * Math.sin(u * 46),
  ];
}

export function clearLand(x, z) {
  if (Math.abs(x + 18) < 8.5 && z < -22 && z > -50) return false;
  if (sites.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 6.6)) return false;
  if (x > 2 && x < 19 && z > -15 && z < 56) {
    const s = creek(z);
    if (Math.abs(x - s.x) < s.width + 1.25 || z < 0) return false;
  }
  return true;
}

export function createValley({ world, rand, obstacles, mesh, time }) {
  // Separate ribbons let the path retain a fine edge even at grazing angles.
  function ribbon(rows, columns, sample, material) {
    const points = [],
      indices = [],
      uvs = [];
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= columns; j++) {
        const a = points.length / 3,
          b = a + columns + 1;
        points.push(...sample(i / rows, j / columns));
        uvs.push(j / columns, i / rows);
        if (i < rows && j < columns) indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const obj = mesh(geo, material);
    obj.castShadow = false;
    return obj;
  }
  const pathMat = new THREE.MeshStandardMaterial({
    name: 'path',
    color: 0xefd39f,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  for (const path of paths) {
    const curve = new THREE.CatmullRomCurve3(path);
    ribbon(
      path.length * 3,
      6,
      (t, u) => {
        const p = curve.getPoint(t),
          dir = curve.getTangent(t);
        const offset = (u - 0.5) * (2.16 + 0.12 * Math.sin(t * path.length * 1.7));
        const x = p.x + offset * dir.z,
          z = p.z - offset * dir.x;
        return [x, ground(x, z) + 0.079, z];
      },
      pathMat,
    );
  }
  const water = new THREE.MeshStandardMaterial({
    name: 'water',
    color: 0x008992,
    emissive: 0x042731,
    roughness: 0.24,
    side: THREE.DoubleSide,
  });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.flow = time;
    shader.vertexShader =
      'varying vec2 flowUv;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nflowUv=uv;');
    shader.fragmentShader =
      'uniform float flow; varying vec2 flowUv;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float f=flowUv.y*250.-flow*4.;
      float u=flowUv.x*32.;
      float ripple=sin(f+sin(2.*u+f*.21)*1.2)+cos(u+f*.62);
      float banks=smoothstep(.22,.51,abs(flowUv.x-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.89,.74),banks*.8);
      diffuseColor.rgb+=vec3(.5,.7,.78)*smoothstep(1.65,2.,ripple);
    `,
      );
  };
  ribbon(
    185,
    18,
    (t, u) => {
      const z = -1.3 + t * 56.3,
        s = creek(z);
      return [
        s.x + (u - 0.5) * 2 * (s.width + 0.12),
        s.y + 0.09 + 0.043 * Math.sin(z * 3 + u * 5) - 0.24 * THREE.MathUtils.smoothstep(z, 48, 55),
        z,
      ];
    },
    water,
  );
  const pond = new THREE.CircleGeometry(1, 32);
  const edge = pond.attributes.position;
  for (let i = 1; i < edge.count; i++) {
    const a = ((i - 1) * Math.PI) / 16,
      r = 1 + 0.13 * Math.sin(a * 3) + 0.084 * Math.sin(a * 7);
    edge.setXY(i, Math.cos(a) * r, Math.sin(a) * r);
  }
  const upper = mesh(pond, water, 9.7, 21.21, -11.25);
  upper.rotation.x = -Math.PI / 2;
  upper.scale.set(4.93, 3.78, 1);
  upper.castShadow = false;
  const fallSeconds = Math.sqrt((2 * fallHeight * world.scale.y) / gravity);
  const fallMat = new THREE.MeshStandardMaterial({
    name: 'cascade',
    color: 0x60cddc,
    emissive: 0x0e3c4d,
    side: THREE.DoubleSide,
  });
  // The ribbon's V coordinate is already time-of-flight, not depth down the cliff.
  // Advect the foam, normals and highlights at the same rate as the spray particles.
  fallMat.onBeforeCompile = (shader) => {
    shader.uniforms.fallTime = time;
    shader.uniforms.duration = { value: fallSeconds };
    shader.vertexShader =
      'uniform float fallTime,duration; varying vec2 stream;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       stream=vec2(uv.x,uv.y-fallTime/duration);
       vNormalMapUv=stream*vec2(1.6,.48);
       vRoughnessMapUv=vNormalMapUv;`,
      );
    shader.fragmentShader =
      'varying vec2 stream;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 lanes=stream*vec2(3.4,.82);
      float slip=texture2D(roughnessMap,lanes).r;
      float foam=smoothstep(.52,.83,slip+.37*pow(abs(stream.x-.5)*2.,4.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,1.04,1.19),foam*.76);
      totalEmissiveRadiance+=vec3(.10,.18,.23)*foam;`,
      );
  };
  ribbon(42, 14, cascade, fallMat);
  const foam = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0xf1ffff, emissive: 0x356171 }),
    116,
  );
  foam.name = 'waterfall-foam';
  foam.frustumCulled = false;
  world.add(foam);
  const dummy = new THREE.Object3D();
  const along = new THREE.Vector3(0, 0, 1);
  const tangent = new THREE.Vector3();
  const spray = Array.from({ length: foam.count }, () => [rand(), rand(-2.32, 2.32), rand(0, Math.PI * 2)]);

  // Reuse a handful of geometries for the entire forest and meadow.
  const groups = new Map();
  function instance(kind, geo) {
    const list = [];
    groups.set(kind, { geo, list });
    return (c, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(rx, ry, rz);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      list.push([dummy.matrix.clone(), new THREE.Color(c)]);
    };
  }
  const trunk = instance('wood', new THREE.CylinderGeometry(0.64, 1, 1, 7));
  const branches = new THREE.ConeGeometry(1, 1, 10, 2);
  const pos = branches.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = pos.getY(i);
    const jag = Math.cos(Math.atan2(z, x) * 5);
    const spread = (1 + jag * 0.16) * (Math.abs(y) < 0.01 ? 0.96 : 1);
    pos.setXYZ(i, x * spread, y + jag * (y < 0 ? 0.09 : 0.036), z * spread);
  }
  branches.computeVertexNormals();
  const pine = instance('pine', branches.toNonIndexed());
  groups.get('pine').geo.computeVertexNormals();
  branches.dispose();
  const leafy = instance('leaf', new THREE.DodecahedronGeometry(1, 0));
  const cherry = instance('bloom', new THREE.IcosahedronGeometry(1, 1));
  const rock = instance('rock', new THREE.IcosahedronGeometry(1, 0));
  const bud = instance('bud', new THREE.OctahedronGeometry(1, 0));
  for (let i = 0; i < 78; i++) {
    const z = rand(-12.5, 16);
    const { x, width } = creek(z),
      side = i % 2 === 0 ? 1 : -1;
    const xx = z < 0 ? 10 + side * rand(2.89, 5.47) : x + side * (width + rand(-0.2, 1.46));
    const h = rand(0.44, 1.31);
    rock(i % 3 ? 0x949384 : 0xb2ad93, xx, ground(xx, z), z, h, h * rand(0.77, 1.69), h * 0.94, rand(0, 6));
  }
  const trees = [];
  function tree(x, z, s, type) {
    const y = ground(x, z);
    if (
      y < 2 ||
      !clearLand(x, z) ||
      roadDistance(x, z) < 2.96 ||
      terrainSlope(x, z) > 0.97 ||
      trees.some((t) => Math.hypot(x - t.x, z - t.z) < 2.35 * (s + t.s))
    )
      return;
    trees.push({ x, z, s });
    obstacles.push({ x, z, r: s * 0.52 });
    trunk(0x774535, x, y + 1.55 * s, z, 0.47 * s, 4.3 * s, 0.52 * s);
    if (type === 0) {
      const greens =
        rand() > 0.5 ? [0x216b44, 0x31884b, 0x499b44, 0x74ad41] : [0x1a5241, 0x236a4e, 0x31814a, 0x489746];
      for (let j = 0; j < 4; j++) {
        const w = (2.86 - j * 0.44) * s;
        pine(
          greens[j],
          x,
          y + (3.48 + 1.43 * j) * s,
          z,
          w,
          (3.88 - j * 0.09) * s,
          w,
          rand(0, 2),
          rand(-0.082, 0.082),
        );
      }
    } else {
      for (const sign of [-1, 1])
        trunk(0x744234, x + sign * 0.75 * s, y + 3.15 * s, z, 0.22 * s, 2.55 * s, 0.25 * s, 0, -sign * 0.73);
      const paint = type === 2 ? cherry : leafy;
      const palette = type === 2 ? [0xff94a7, 0xffb4bd, 0xffd0c2] : [0x79ae31, 0x9dcc38, 0xb9d845];
      for (let j = 0; j < 9; j++) {
        const a = j * 2.4,
          r = j < 7 ? 1.74 * s : 0.61 * s;
        paint(
          palette[j % 3],
          x + r * Math.cos(a),
          y + (4.5 + (j < 7 ? rand(-0.5, 0.5) : 1.32)) * s,
          z + r * Math.sin(a),
          s * 1.84,
          s * 1.61,
          s * 1.75,
          a,
        );
      }
    }
  }
  for (const [x, z, s, k] of [
    [-42, 7, 1.13, 2],
    [-37, 26, 1, 1],
    [-25, 31, 0.89, 1],
    [-3, 18, 0.84, 2],
    [-55, -9, 1.22, 1],
    [-53, 20, 0.96, 0],
    [-48, 23, 1.16, 0],
    [30, 15, 0.88, 1],
    [56, -14, 1.02, 2],
    [54, 24, 0.92, 1],
    [-35, -22, 1.09, 2],
    [27, -23, 0.98, 0],
    [-13, -24, 1, 0],
    [-32, -5, 1.23, 0],
  ])
    tree(x, z, s, k);
  for (const [cx, cz, r, count] of [
    [47, -5, 17, 115],
    [59, 7, 12, 43],
    [-39, -16, 17, 75],
    [-59, 6, 12, 31],
    [1, -28, 14, 35],
    [-47, 29, 9, 13],
    [20, 4, 8, 17],
    [49, -27, 12, 12],
  ]) {
    for (let j = 0; j < count; j++) {
      const x = cx + rand(-r, r),
        z = cz + rand(-r, r);
      if (
        (z > 5 && x > 34 && x < 52 && z < 35) ||
        (x < -42 && z > 3 && z < 23) ||
        (x > -31 && x < -12 && z < -14) ||
        (x > 8 && x < 19 && z > -1)
      )
        continue;
      tree(x, z, rand(0.57, 1.2), rand() < 0.84 ? 0 : 1);
    }
  }
  for (let i = 0; i < 3500; i++) {
    const x = rand(-79, 79),
      z = rand(-56, 56),
      y = ground(x, z);
    if ((z > 9 && z < 18 && x < -54) || y < -2.1 || !clearLand(x, z) || roadDistance(x, z) < 2.2) continue;
    const slope = terrainSlope(x, z);
    if (slope > 1.04 || y < 0.29) {
      const w = rand(0.47, 2.14),
        h = slope > 1 ? rand(1.16, 3.57) : w;
      rock(i % 3 ? 0x898e82 : 0xb0a999, x, y - h * 0.48, z, w, h, w * 0.92, rand(0, 6), rand(-0.14, 0.14));
    } else if (y > 2 && rand() < 0.24) {
      for (let j = 0; j < 3; j++) {
        const xx = x + rand(-1, 1),
          zz = z + rand(-1, 1),
          s = rand(0.4, 1.27);
        leafy(j ? 0x69a237 : 0x509344, xx, ground(xx, zz), zz, s, s * 0.82, s, rand(0, 6));
      }
    }
  }
  for (let i = 0; i < 1000; i++) {
    const cx = rand(-73, 73),
      cz = rand(-49, 49),
      shade = [0xffcb34, 0xffde4e, 0xfff9d9, 0xfffbf4, 0xff9570][i % 5];
    for (let j = 0; j < 15; j++) {
      const x = cx + rand(-3, 3),
        z = cz + rand(-1.65, 1.65),
        y = ground(x, z);
      if (y < 2 || !clearLand(x, z) || roadDistance(x, z) < 1.42 || terrainSlope(x, z) > 0.66) continue;
      const s = rand(0.105, 0.215);
      bud(shade, x, y + rand(0.3, 0.64), z, s, s * 0.92, s);
    }
  }
  const batches = {};
  for (const [kind, { geo, list }] of groups) {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), list.length);
    list.forEach(([matrix, color], i) => {
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, color);
    });
    m.name = kind;
    m.material.name = kind;
    m.castShadow = kind !== 'bud';
    m.receiveShadow = true;
    world.add(m);
    batches[kind] = m;
  }
  const foliage = ['leaf', 'pine', 'bloom'].map((kind) => {
    const batch = batches[kind],
      colors = batch.instanceColor;
    return { batch, original: colors.array.slice(), kind };
  });
  const garden = builder(world, -24, ground(-24, 10), 10);
  const flowers = [];
  for (let i = 0; i < 32; i++) {
    const x = rand(-1.9, 1.9),
      z = rand(-0.7, 0.7),
      h = rand(0.53, 1.16);
    const stem = builder(garden.group, x, ground(x - 24, z + 10) - garden.group.position.y, z);
    stem.cylinder(0x608223, 0, h / 2, 0, 0.048, h);
    for (let j = 0; j < 6; j++)
      stem.ball(
        i % 2 ? 0xff8886 : 0xffdc45,
        0.21 * Math.cos(j * 1.05),
        h,
        0.21 * Math.sin(j * 1.05),
        0.17,
        0.12,
        0.17,
      );
    stem.ball(0xb3622f, 0, h + 0.04, 0, 0.16);
    flowers.push(stem.finish(batches.bud.material));
  }

  return {
    garden(count) {
      flowers.forEach((f, i) => {
        f.visible = i < count;
      });
    },
    season(s) {
      const color = new THREE.Color(),
        snow = new THREE.Color(0xe4f6ff);
      for (const { batch, original, kind } of foliage) {
        const colors = batch.instanceColor;
        colors.array.set(original);
        for (let i = 0; i < colors.count; i++) {
          color.fromBufferAttribute(colors, i);
          if (s === 0 && kind === 'bloom') color.lerp(new THREE.Color(0xffdeef), 0.4);
          if (s === 2 && kind !== 'pine') color.lerp(new THREE.Color(i % 3 === 0 ? 0xe97122 : 0xffb337), 0.85);
          if (s === 3) color.lerp(snow, kind === 'pine' ? 0.06 + 0.23 * (i % 4) : 0.66);
          batch.setColorAt(i, color);
        }
        colors.needsUpdate = true;
      }
      batches.bud.visible = s !== 3;
    },
    update(t) {
      spray.forEach(([p, w, a], i) => {
        if (i < 50) {
          const k = (p + t / fallSeconds) % 1;
          const u = 0.5 + w / 5;
          const [x, y, z] = cascade(k, u);
          dummy.position.set(x, y + 0.11, z + 0.13);
          tangent.set((1.56 - 1.68 * (u - 0.5)) * 3 * Math.cos(3 * k), -2 * fallHeight * k, fallRun);
          dummy.quaternion.setFromUnitVectors(along, tangent.normalize());
          const fade = Math.min(1, k * 12, (1 - k) * 16);
          dummy.scale.set(0.071, 0.072, 0.27 + 0.57 * k).multiplyScalar(fade);
        } else {
          // Foam spreads quickly on impact, then drifts and dissipates on the pool.
          const k = (p + t / (1.45 + 0.23 * Math.cos(a))) % 1;
          const spread = k * (2 - k);
          const splash = Math.min(1, k * 2);
          dummy.position.set(
            10 + w + Math.cos(a) * spread,
            6.69 + 4 * splash * (1 - splash) * (0.28 + 0.09 * Math.sin(a)),
            0.57 + Math.sin(a) * spread + 1.83 * spread,
          );
          dummy.rotation.set(0, a, 0);
          dummy.scale.set(0.48, 0.41 - 0.29 * splash, 0.48).multiplyScalar(Math.sin(k * Math.PI));
        }
        dummy.updateMatrix();
        foam.setMatrixAt(i, dummy.matrix);
      });
      foam.instanceMatrix.needsUpdate = true;
    },
  };
}
