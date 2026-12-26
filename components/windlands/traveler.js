import * as THREE from 'three';
import { builder } from './village.js';

const skin = 0xffbe8a,
  hair = 0x482422,
  chestnut = 0x653325,
  ink = 0x291922;
const red = 0xd92d22,
  gold = 0xffba38,
  shirt = 0xfff2cd,
  blue = 0x216298,
  denim = 0x183d6b;

// Each builder bakes one rigid part. The pivots stay independent for posing.
function oval(b, color, x, y, z, w, h, d, tilt = 0, pitch = 0) {
  b.part(new THREE.SphereGeometry(1, 16, 12).scale(w, h, d), color, x, y, z, pitch, 0, tilt);
}

function makeHead(body, mat) {
  const face = builder(body, 0, 1.018, 0.01);
  oval(face, skin, 0, 0, 0, 0.412, 0.393, 0.38);
  oval(face, hair, 0, 0.066, -0.075, 0.443, 0.433, 0.398);
  const eyes = builder(face.group, 0, -0.041, 0.35);
  for (const s of [-1, 1]) {
    oval(face, skin, s * 0.399, -0.059, 0, 0.083, 0.101, 0.074);
    oval(face, 0xef8864, s * 0.431, -0.062, 0.049, 0.039, 0.059, 0.026);
    face.part(
      new THREE.SphereGeometry(1, 12, 8).scale(0.073, 0.032, 0.016),
      0xf7836b,
      s * 0.221,
      -0.121,
      0.289,
      0.26,
      s * 0.56,
      -s * 0.09,
    );
    oval(face, hair, s * 0.159, 0.057, 0.347, 0.064, 0.019, 0.014, -s * 0.14);
    oval(eyes, ink, s * 0.158, 0, 0, 0.043, 0.065, 0.027);
    oval(eyes, 0xffffff, s * 0.149, 0.024, 0.023, 0.014, 0.017, 0.008);
    oval(face, hair, s * 0.36, 0.04, 0.163, 0.069, 0.19, 0.084, -0.17 * s);
    oval(face, chestnut, s * 0.328, 0.17, 0.215, 0.092, 0.167, 0.099, 0.42 * s);
  }
  eyes.finish(mat);
  oval(face, 0xffac7b, 0, -0.104, 0.369, 0.037, 0.027, 0.036);
  face.part(new THREE.TorusGeometry(0.077, 0.011, 6, 14, 1.93), 0x8e4234, 0, -0.115, 0.336, 0, 0, -2.54);
  // A side part, loose fringe, and three short locks at the nape.
  for (const [x, y, z, rx, ry, tilt] of [
    [-0.222, 0.208, 0.287, 0.116, 0.181, -0.78],
    [-0.08, 0.242, 0.322, 0.108, 0.189, -0.86],
    [0.083, 0.229, 0.322, 0.091, 0.172, -0.65],
    [0.233, 0.206, 0.276, 0.11, 0.162, 0.5],
  ])
    oval(face, chestnut, x, y, z, rx, ry, 0.087, tilt);
  for (const x of [-0.18, 0, 0.18]) oval(face, hair, x, -0.123, -0.298, 0.1, 0.143, 0.092, 0.24);
  face.finish(mat);

  // Lift the front brim so the face stays visible from the island's high camera.
  const hat = builder(face.group, 0, 0.305, -0.065);
  hat.group.rotation.x = -0.24;
  hat.group.rotation.z = -0.064;
  hat.cylinder(0xe19733, 0, 0, 0, 0.591, 0.044, 0.588, 32);
  hat.cylinder(0xffd36c, 0, 0.02, 0, 0.569, 0.032, 0.57, 32);
  hat.cylinder(0xf6b94b, 0, 0.125, 0, 0.351, 0.24, 0.418, 28);
  hat.cylinder(red, 0, 0.082, 0, 0.399, 0.09, 0.421, 28);
  hat.cylinder(0xffcf61, 0, 0.254, 0, 0.314, 0.032, 0.357, 28);
  hat.part(new THREE.TorusGeometry(0.263, 0.009, 5, 32), 0xe9a641, 0, 0.271, 0, Math.PI / 2);
  oval(hat, 0x388045, 0.392, 0.18, 0.053, 0.049, 0.147, 0.044, -0.43);
  oval(hat, 0x8cbc42, 0.441, 0.13, 0.078, 0.048, 0.12, 0.038, -1.12);
  hat.ball(gold, 0.395, 0.083, 0.104, 0.045);
  hat.finish(mat);
  return { head: face.group, eyes: eyes.group };
}

function makeLimbs(hips, body, mat, s) {
  const arm = builder(body, s * 0.284, 0.514, 0);
  oval(arm, shirt, 0, -0.072, 0, 0.127, 0.149, 0.125);
  arm.cylinder(0xf6d391, 0, -0.159, 0, 0.117, 0.057, 0.117);
  arm.cylinder(skin, 0, -0.211, 0, 0.087, 0.115, 0.08);
  const elbow = builder(arm.finish(mat), 0, -0.252, 0);
  oval(elbow, skin, 0, -0.088, 0, 0.083, 0.162, 0.083);
  oval(elbow, skin, 0, -0.24, 0.012, 0.089, 0.106, 0.098);
  oval(elbow, skin, -s * 0.045, -0.218, 0.08, 0.046, 0.062, 0.046);
  elbow.finish(mat);

  const thigh = builder(hips, s * 0.134, 0, 0);
  thigh.cylinder(blue, 0, -0.085, 0, 0.14, 0.221, 0.133);
  thigh.cylinder(0x488bb4, 0, -0.19, 0, 0.143, 0.063, 0.143);
  thigh.cylinder(skin, 0, -0.265, 0, 0.099, 0.11, 0.091);
  const knee = builder(thigh.finish(mat), 0, -0.307, 0);
  oval(knee, skin, 0, -0.034, 0, 0.094, 0.127, 0.097);
  knee.cylinder(shirt, 0, -0.195, 0, 0.096, 0.19, 0.079);
  knee.cylinder(red, 0, -0.131, 0, 0.099, 0.026, 0.099);
  const boot = builder(knee.finish(mat), 0, -0.279, 0);
  oval(boot, 0x954424, 0, -0.004, 0.036, 0.116, 0.115, 0.155);
  oval(boot, 0xbe572b, 0, -0.038, 0.111, 0.119, 0.081, 0.143);
  oval(boot, 0x492b29, 0, -0.085, 0.065, 0.126, 0.052, 0.2);
  for (const z of [0.104, 0.145]) boot.box(shirt, 0, 0.095 - z * 0.329, z, 0.128, 0.022, 0.021);
  boot.finish(mat);
  return { s, arm: arm.group, elbow: elbow.group, thigh: thigh.group, knee: knee.group, boot: boot.group };
}

export function createTraveler(world) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const group = new THREE.Group(),
    hips = new THREE.Group();
  group.scale.setScalar(1.88);
  group.add(hips);
  world.add(group);
  const torso = builder(hips, 0, 0, 0);
  oval(torso, shirt, 0, 0.336, 0, 0.306, 0.32, 0.215);
  oval(torso, blue, 0, 0.111, 0, 0.298, 0.226, 0.218);
  torso.box(blue, 0, 0.261, 0.174, 0.39, 0.249, 0.081);
  torso.box(denim, 0, 0.222, 0.221, 0.189, 0.107, 0.021);
  torso.box(0x4e92b4, 0, 0.266, 0.234, 0.2, 0.025, 0.018);
  torso.box(0x98512c, 0, 0.344, -0.239, 0.47, 0.475, 0.22);
  torso.box(0xd58337, 0, 0.481, -0.313, 0.49, 0.204, 0.135);
  torso.box(0xe8af63, 0, 0.251, -0.362, 0.358, 0.143, 0.061);
  for (const s of [-1, 1]) {
    torso.box(blue, s * 0.172, 0.452, 0.143, 0.082, 0.245, 0.047, -s * 0.15, 0, -0.44);
    torso.ball(gold, s * 0.155, 0.351, 0.227, 0.035);
    torso.box(0x734128, s * 0.131, 0.361, -0.375, 0.059, 0.24, 0.029);
    torso.box(gold, s * 0.131, 0.318, -0.394, 0.065, 0.047, 0.024);
  }
  oval(torso, red, 0, 0.586, 0, 0.282, 0.105, 0.238);
  oval(torso, red, -0.092, 0.544, 0.188, 0.141, 0.09, 0.073, -0.44);
  oval(torso, 0xb3211f, -0.218, 0.584, -0.155, 0.091, 0.085, 0.089);
  const body = torso.finish(mat);
  const flutter = builder(body, -0.246, 0.589, -0.164);
  flutter.box(red, 0, -0.228, 0, 0.149, 0.476, 0.046);
  flutter.box(gold, 0, -0.382, 0, 0.154, 0.041, 0.053);
  flutter.triangle(red, [-0.075, -0.464, -0.02], [0.075, -0.464, -0.02], [0.074, -0.546, -0.02]);
  const scarf = flutter.finish(mat);
  scarf.rotation.z = -0.56;
  const { head, eyes } = makeHead(body, mat);
  const limbs = [-1, 1].map((s) => makeLimbs(hips, body, mat, s));
  let flutterPhase = 0;
  let phase = 0,
    stride = 0,
    run = 0;
  function update(dt, t, speed, jumping) {
    const blend = 1 - Math.exp(-dt * 16);
    stride += ((speed > 0 ? 1 : 0) - stride) * blend;
    run += ((speed > 6 ? 1 : 0) - run) * blend;
    phase += dt * speed * (1.74 - 0.39 * run);
    const swing = Math.cos(phase) * stride;
    hips.position.y =
      0.708 + (jumping ? 0 : stride * (0.042 + 0.065 * run) * Math.cos(phase) ** 2 - 0.014 * stride);
    body.position.y = 0.009 * Math.sin(t * 2.9) * (1 - stride);
    body.rotation.x = jumping ? 0.11 : stride * (0.075 + run * 0.19);
    body.rotation.y = swing * 0.161;
    head.rotation.x = -0.31 - body.rotation.x * 0.74 + 0.029 * Math.sin(phase * 2) * stride;
    head.rotation.y = 0.166 * Math.sin(t * 1.37) * (1 - stride) - body.rotation.y * 0.7;
    head.rotation.z = 0.047 * Math.sin(t * 1.9) * (1 - stride);
    eyes.scale.y = 1 - 0.94 * Math.max(0, 1 - Math.abs((t % 3.7) - 2.6) * 12);
    flutterPhase += dt * (4 + stride * 11);
    scarf.rotation.x = 0.46 + stride * 0.91 + Math.sin(flutterPhase) * 0.133;
    for (const { s, arm, elbow, thigh, knee, boot } of limbs) {
      const reach = s * swing;
      const lift = Math.max(0, -s * Math.sin(phase - 0.24)) * stride;
      thigh.rotation.x = jumping ? -0.34 + s * 0.67 : -(0.47 + run * 0.35) * reach - 0.19 * stride;
      knee.rotation.x = jumping ? 0.96 : 0.09 + stride * 0.12 + lift * (0.61 + 0.72 * run);
      boot.rotation.x = -0.08 - (thigh.rotation.x + knee.rotation.x) * 0.64 + lift * 0.37;
      arm.rotation.z = s * (jumping ? 1.35 : 0.172 + 0.052 * Math.sin(t * 2.9) * (1 - stride) + run * 0.08);
      arm.rotation.x = jumping ? -0.61 : 0.095 + reach * (0.47 + 0.414 * run) + 0.342 * run;
      elbow.rotation.x = jumping ? -0.26 : -0.21 - stride * 0.23 - run * 0.67;
    }
  }
  update(0, 0, 0, false);
  return { group, update };
}
