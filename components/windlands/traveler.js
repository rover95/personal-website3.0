import * as THREE from 'three';
import { builder } from './village.js';

const skin = 0xffc497,
  hair = 0x222834,
  sunlitHair = 0x363a49;
const cotton = 0xfcfdf8,
  sky = 0x94c7d4,
  indigo = 0x284766;

// Cross-sections run from bottom to top, in metres. Offset the centres to
// shape a jaw, a tapered trouser leg or the toe of a sneaker with the same mesh.
function profile(b, color, rows, sides = 12) {
  const vertices = [],
    indices = [];
  for (const [y, w, d, z = 0, x = 0] of rows) {
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides;
      vertices.push(x + w * Math.sin(a), y, z + d * Math.cos(a));
    }
  }
  const top = (rows.length - 1) * sides;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    for (let k = 0; k < top; k += sides) {
      indices.push(k + i, k + j, k + i + sides, k + j, k + j + sides, k + i + sides);
    }
    if (i > 0 && j) indices.push(0, j, i, top, top + i, top + j);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  b.part(geo, color, 0, 0, 0);
}
function oval(b, c, x, y, z, w, h, d, tilt = 0, yaw = 0) {
  b.part(new THREE.SphereGeometry(1, 12, 9).scale(w, h, d), c, x, y, z, 0, yaw, tilt);
}

// Short legs, with the ankles and knees articulated at the new lengths.
const thighLength = 0.351,
  shinLength = 0.327,
  soleHeight = 0.072;
const hipHeight = thighLength + shinLength + soleHeight - 0.003;

function makeHead(body, mat) {
  const face = builder(body, 0, 0.706, 0.019);
  face.group.name = 'traveler-head';
  face.group.scale.setScalar(1.26);
  profile(
    face,
    skin,
    [
      [-0.107, 0.029, 0.032, 0.057],
      [-0.094, 0.059, 0.068, 0.034],
      [-0.061, 0.088, 0.089, 0.017],
      [-0.022, 0.094, 0.103, 0.007],
      [0.029, 0.094, 0.104, 0.002],
      [0.076, 0.086, 0.082],
      [0.104, 0.057, 0.056],
    ],
    20,
  );
  const eyes = builder(face.group, 0, -0.024, 0.098);
  for (const s of [-1, 1]) {
    oval(face, skin, s * 0.091, -0.024, -0.003, 0.017, 0.029, 0.017, s * 0.25);
    oval(face, hair, s * 0.04, 0.007, 0.1, 0.021, 0.0035, 0.004, -s * 0.04, s * 0.4);
    oval(eyes, 0x29212a, s * 0.039, 0, 0.002, 0.0125, 0.016, 0.0065, 0, s * 0.39);
    oval(eyes, 0xfff8e8, s * 0.037, 0.005, 0.007, 0.0035, 0.0035, 0.002);
  }
  eyes.finish(mat);
  face.triangle(0xe79e76, [-0.007, -0.044, 0.107], [0.006, -0.044, 0.107], [0, -0.037, 0.119]);
  for (const s of [-1, 1])
    face.triangle(s === 1 ? 0xf9b888 : skin, [0, -0.017, 0.11], [0, -0.037, 0.119], [s * 0.007, -0.044, 0.106]);
  face.part(new THREE.TorusGeometry(0.035, 0.0033, 5, 12, 1.32), 0x994e46, 0, -0.035, 0.104, 0, 0, -2.23);
  face.finish(mat);

  const cut = builder(face.group, 0, 0, 0);
  profile(
    cut,
    hair,
    [
      [-0.091, 0.057, 0.043, -0.054],
      [-0.064, 0.082, 0.067, -0.055],
      [0.006, 0.106, 0.094, -0.038],
      [0.061, 0.111, 0.12, -0.011],
      [0.109, 0.095, 0.097, -0.014, -0.009],
      [0.136, 0.048, 0.048, -0.024, -0.023],
    ],
    16,
  );
  // A continuous dark silhouette with a few asymmetric swept tips.
  for (const s of [-1, 1]) {
    profile(
      cut,
      hair,
      [
        [-0.04, 0.005, 0.005, 0.042, s * 0.085],
        [-0.003, 0.015, 0.046, 0.022, s * 0.085],
        [0.041, 0.024, 0.064, 0.021, s * 0.084],
        [0.085, 0.018, 0.038, 0.019, s * 0.077],
      ],
      8,
    );
  }
  const fringe = builder(cut.finish(mat), 0, 0, 0);
  function lock(color, tip, mid, root, size) {
    profile(
      fringe,
      color,
      [
        [tip[1], 0.001, 0.001, tip[2], tip[0]],
        [mid[1], size, size * 0.6, mid[2], mid[0]],
        [root[1], size * 0.53, size * 0.5, root[2], root[0]],
      ],
      7,
    );
  }
  lock(hair, [-0.101, -0.003, 0.066], [-0.055, 0.06, 0.091], [0.022, 0.117, 0.045], 0.044);
  lock(sunlitHair, [-0.043, 0.006, 0.117], [-0.011, 0.076, 0.105], [0.042, 0.108, 0.051], 0.035);
  lock(hair, [0.001, 0.019, 0.115], [0.033, 0.079, 0.093], [0.048, 0.106, 0.044], 0.023);
  lock(hair, [0.106, 0.002, 0.056], [0.078, 0.067, 0.064], [0.044, 0.118, 0.028], 0.034);
  lock(hair, [-0.144, 0.038, 0.003], [-0.085, 0.075, 0.018], [0.013, 0.129, -0.019], 0.045);
  lock(sunlitHair, [-0.135, 0.12, -0.01], [-0.056, 0.104, 0.026], [0.034, 0.12, 0.002], 0.058);
  lock(hair, [-0.082, 0.148, -0.02], [-0.022, 0.125, -0.016], [0.038, 0.099, -0.046], 0.039);
  lock(hair, [-0.078, 0.041, -0.138], [-0.046, 0.073, -0.108], [0.011, 0.116, -0.046], 0.04);
  fringe.finish(mat);
  return { head: face.group, eyes: eyes.group, fringe: fringe.group };
}

// Open summer shirt. The shoulder seam is anchored while the hem can lift,
// stream backwards and flutter without rotating the whole torso.
function makeShirt(body, mat) {
  const rows = [
    [-0.057, 0.214, 0.178, -0.004, 0.54],
    [0.036, 0.193, 0.159, -0.001, 0.39],
    [0.165, 0.17, 0.137, 0, 0.321],
    [0.296, 0.166, 0.132, 0, 0.266],
    [0.422, 0.172, 0.142, 0, 0.299],
    [0.49, 0.196, 0.115, 0, 0.367],
    [0.541, 0.142, 0.09, 0, 0.55],
    [0.564, 0.076, 0.064, 0, 0.594],
  ];
  const vertices = [],
    indices = [];
  const n = 18;
  rows.forEach(([y, w, d, z, gap], j) => {
    for (let i = 0; i <= n; i++) {
      const a = gap + ((2 * Math.PI - 2 * gap) * i) / n;
      const fold = 1 + 0.038 * Math.sin(a * 7 + 0.7 * j);
      vertices.push(Math.sin(a) * w * fold, y + (j === 0 ? 0.025 * Math.cos(a) : 0), z + Math.cos(a) * d * fold);
      const k = j * (n + 1) + i;
      if (j && i) indices.push(k - n - 2, k - n - 1, k - 1, k - 1, k - n - 1, k);
    }
  });
  const geo = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(vertices, 3);
  position.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', position);
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: cotton, side: THREE.DoubleSide }));
  mesh.name = 'traveler-shirt';
  mesh.castShadow = mesh.receiveShadow = true;
  body.add(mesh);
  const folds = builder(body, 0, 0, 0);
  for (const s of [-1, 1]) {
    const neck = [s * 0.041, 0.565, 0.062],
      tip = [s * 0.116, 0.492, 0.112];
    folds.triangle(cotton, neck, tip, [s * 0.079, 0.583, -0.059]);
    folds.triangle(0xd8e8ed, neck, [s * 0.039, 0.415, 0.148], tip);
  }
  folds.finish(mat);
  return (t, pace) => {
    for (let i = 0; i < 3 * (n + 1); i++) {
      const x = vertices[i * 3],
        y = vertices[i * 3 + 1],
        z = vertices[i * 3 + 2];
      const loose = (1 - Math.max(y, 0) / 0.29) ** 2;
      const wave = Math.sin(4.2 * t + z * 13 + x * 7);
      const wind = loose * (0.026 + 0.017 * wave + pace * 0.087);
      const back = THREE.MathUtils.smoothstep(0.165 - z, 0, 0.34);
      position.setXYZ(
        i,
        x + Math.sign(x) * wind * (0.283 + z * 2.47) - loose * 0.013,
        y + wind * (0.18 + 0.54 * back),
        z - wind * back * 1.38,
      );
    }
    position.needsUpdate = true;
    geo.computeVertexNormals();
  };
}

function makeLimbs(hips, body, mat, s) {
  const arm = builder(body, s * 0.169, 0.463, 0);
  profile(arm, cotton, [
    [-0.169, 0.078, 0.083],
    [-0.13, 0.075, 0.083],
    [-0.043, 0.07, 0.085],
    [0.006, 0.067, 0.079, -0.002, -s * 0.004],
    [0.04, 0.05, 0.056, -0.004, -s * 0.018],
    [0.061, 0.024, 0.033, -0.002, -s * 0.043],
  ]);
  profile(arm, skin, [
    [-0.266, 0.04, 0.04],
    [-0.224, 0.042, 0.043],
    [-0.146, 0.047, 0.048],
  ]);
  const elbow = builder(arm.finish(mat), 0, -0.254, 0);
  oval(elbow, skin, 0, 0, 0, 0.04, 0.044, 0.041);
  profile(elbow, skin, [
    [-0.218, 0.026, 0.027],
    [-0.19, 0.028, 0.031],
    [-0.084, 0.043, 0.044],
    [-0.039, 0.044, 0.046],
    [0.014, 0.04, 0.041],
  ]);
  oval(elbow, skin, 0, -0.244, 0.006, 0.032, 0.063, 0.041, -s * 0.09);
  oval(elbow, skin, -s * 0.02, -0.234, 0.041, 0.017, 0.036, 0.016, s * 0.19);
  elbow.finish(mat);

  const thigh = builder(hips, s * 0.079, 0, 0);
  profile(thigh, indigo, [
    [-thighLength - 0.013, 0.067, 0.073],
    [-0.313, 0.071, 0.076, 0.003],
    [-0.187, 0.086, 0.089],
    [-0.073, 0.087, 0.107, -0.006],
    [0.019, 0.076, 0.088, -0.011],
  ]);
  const knee = builder(thigh.finish(mat), 0, -thighLength, 0);
  oval(knee, indigo, 0, 0, 0.002, 0.068, 0.069, 0.071);
  profile(knee, indigo, [
    [-0.283, 0.057, 0.06],
    [-0.228, 0.055, 0.062, -0.004],
    [-0.113, 0.068, 0.079, -0.011],
    [-0.037, 0.064, 0.068],
    [0.006, 0.066, 0.071],
  ]);
  knee.cylinder(skin, 0, -0.303, 0, 0.038, 0.083, 0.034);
  const foot = builder(knee.finish(mat), 0, -shinLength, 0);
  profile(foot, cotton, [
    [-0.053, 0.054, 0.122, 0.058],
    [-0.037, 0.057, 0.126, 0.06],
    [-0.021, 0.054, 0.117, 0.053],
    [0.019, 0.051, 0.069, 0.004],
    [0.032, 0.043, 0.052, -0.004],
  ]);
  profile(foot, 0xdce4e6, [
    [-soleHeight, 0.057, 0.128, 0.059],
    [-0.049, 0.058, 0.129, 0.059],
  ]);
  foot.finish(mat).scale.z = 0.91;
  return { s, arm: arm.group, elbow: elbow.group, thigh: thigh.group, knee: knee.group, foot: foot.group };
}

export function createTraveler(world) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const group = new THREE.Group();
  // Compensate for the island's lower vertical scale.
  group.scale.set(2.57, 2.9, 2.57);
  world.add(group);
  const pelvis = builder(group, 0, hipHeight, 0);
  profile(pelvis, indigo, [
    [-0.075, 0.154, 0.108, -0.01],
    [0.014, 0.157, 0.094],
    [0.083, 0.133, 0.084],
  ]);
  const hips = pelvis.finish(mat);
  const torso = builder(hips, 0, 0, 0);
  profile(torso, sky, [
    [-0.002, 0.166, 0.13],
    [0.145, 0.15, 0.116],
    [0.296, 0.142, 0.113],
    [0.416, 0.154, 0.123],
    [0.493, 0.15, 0.092],
    [0.538, 0.077, 0.074],
  ]);
  profile(torso, skin, [
    [0.501, 0.071, 0.071],
    [0.562, 0.052, 0.051],
    [0.665, 0.054, 0.055, 0.008],
  ]);
  const body = torso.finish(mat);
  const shirt = makeShirt(body, mat);
  const { head, eyes, fringe } = makeHead(body, mat);
  const limbs = [-1, 1].map((s) => makeLimbs(hips, body, mat, s));
  let phase = 0,
    stride = 0,
    run = 0;
  function update(dt, t, speed, jumping) {
    const blend = 1 - Math.exp(-dt * 16);
    stride += ((speed > 0 ? 1 : 0) - stride) * blend;
    run += ((speed > 6 ? 1 : 0) - run) * blend;
    // A shorter stride needs a quicker cadence at the same island speed.
    phase += dt * speed * (1.74 - 0.4 * run);
    const idle = 1 - stride;
    const swing = Math.cos(phase) * stride;
    const breath = idle * Math.sin(t * 2.4);
    hips.position.y = hipHeight + (jumping ? 0 : stride * (-0.012 + 0.052 * run) * Math.cos(phase) ** 2);
    hips.rotation.y = -swing * 0.082;
    body.position.y = 0.005 * breath;
    body.rotation.x = jumping ? 0.12 : stride * (0.052 + run * 0.195) - idle * 0.036;
    body.rotation.y = swing * 0.27 + idle * 0.08;
    body.rotation.z = 0.034 * idle + 0.024 * swing;
    head.rotation.x = -0.218 - body.rotation.x * 0.61 + 0.021 * Math.sin(phase * 2) * stride - 0.036 * breath;
    head.rotation.y = idle * (0.158 * Math.sin(t * 0.918) + 0.051) - body.rotation.y * 0.66;
    head.rotation.z = -0.043 * idle + 0.018 * breath;
    eyes.scale.y = 1 - 0.95 * Math.max(0, 1 - Math.abs((t % 3.7) - 2.6) * 12);
    fringe.rotation.x = -0.084 * run - 0.041 * Math.sin(t * 4.3);
    fringe.rotation.z = 0.052 * Math.sin(t * 3.6) + 0.035 * run;
    shirt(t, run + 0.19 * stride);
    for (const { s, arm, elbow, thigh, knee, foot } of limbs) {
      const reach = s * swing;
      const lift = Math.max(0, -s * Math.sin(phase - 0.28)) * stride;
      thigh.rotation.z = s * idle * (s === 1 ? 0.107 : 0.013);
      foot.rotation.y = s * idle * 0.17;
      thigh.rotation.x = jumping
        ? -0.34 + s * 0.69
        : -(0.37 + run * 0.335) * reach - 0.124 * stride - 0.088 * run + idle * (s * 0.09 - 0.043);
      knee.rotation.x = jumping ? 0.97 : 0.073 + stride * 0.122 + 0.114 * run + lift * (0.57 + 0.86 * run);
      foot.rotation.x = -(thigh.rotation.x + knee.rotation.x) * 0.74 + lift * (0.14 + 0.42 * run) + run * 0.09;
      arm.rotation.z =
        s * (jumping ? 1.14 : 0.139 + 0.023 * breath + 0.17 * run + 0.065 * idle * (s === 1 ? 1 : 0));
      elbow.rotation.z = s * (idle * (s === 1 ? -0.24 : -0.084) - 0.128 * run);
      arm.rotation.x = jumping ? -0.58 : 0.075 + reach * (0.39 + 0.291 * run) + 0.183 * run + idle * s * 0.133;
      elbow.rotation.x = jumping
        ? -0.33
        : -0.223 - stride * 0.266 - run * (0.995 - 0.13 * reach) - idle * (s === 1 ? 0.291 : 0);
    }
  }
  update(0, 0, 0, false);
  return { group, update, height: 4.75, radius: 0.93 };
}
