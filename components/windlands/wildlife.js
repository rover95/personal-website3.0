import * as THREE from 'three';
import { builder } from './village.js';
import { ground } from './terrain.js';

export function createWildlife(world) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const animals = [];
  for (const [x, z, yaw, rabbit] of [
    [-62, 11, 1.21, false],
    [-56, 15, -1.02, false],
    [29, 21, -1.05, true],
    [32, 20, 0.76, true],
    [-6, 20, 2.1, true],
  ]) {
    const b = builder(world, x, ground(x, z), z, yaw);
    const fur = rabbit ? 0xfff5dc : 0xc37330,
      white = 0xffedca;
    const h = rabbit ? 0.53 : 1.32;
    b.ball(fur, 0, h, 0, 0.49, 0.54, 0.98);
    b.ball(white, 0, h + 0.16, -0.98, 0.24, 0.27, 0.21);
    for (const sign of [-1, 1]) {
      for (const a of [-1, 1]) {
        b.cylinder(fur, sign * 0.24, h * 0.5, a * 0.54, 0.127, h, 0.082, 6);
        b.ball(0x4e332a, sign * 0.24, 0.06, a * 0.54, 0.12, 0.12, 0.17);
      }
      if (!rabbit) for (let i = 0; i < 5; i++) b.ball(white, sign * 0.4, h + 0.17, i * 0.22 - 0.63, 0.07);
    }
    const head = builder(b.group, 0, h + 0.2, 0.61);
    if (!rabbit) head.cylinder(fur, 0, 0.37, 0.12, 0.29, 1.36, 0.45, 8);
    const top = rabbit ? 0.43 : 1.08;
    head.ball(fur, 0, top, 0.36, 0.43, 0.43, 0.56);
    head.ball(white, 0, top - 0.11, 0.74, 0.32, 0.26, 0.34);
    head.ball(0x322222, 0, top - 0.06, 1.04, 0.14, 0.12, 0.1);
    for (const side of [-1, 1]) {
      head.ball(0x231e20, side * 0.34, top + 0.05, 0.65, 0.078);
      head.ball(fur, side * 0.29, top + 0.42, 0.27, 0.18, rabbit ? 0.64 : 0.26, 0.14);
      if (rabbit) head.ball(0xf6ada5, side * 0.29, top + 0.52, 0.36, 0.097, 0.45, 0.05);
      if (x === -62) {
        head.box(0x795029, side * 0.43, top + 0.77, 0.12, 0.1, 1.17, 0.12, -side * 0.47);
        head.box(0x795029, side * 0.72, top + 1.01, 0.12, 0.51, 0.09, 0.1, side * 0.6);
      }
    }
    head.finish(mat);
    b.finish(mat);
    b.group.scale.setScalar(rabbit ? 1.04 : 1.42);
    animals.push({ body: b.group, head: head.group, x, z, rabbit });
  }
  return (t) => {
    animals.forEach(({ body, head, x, z, rabbit }, i) => {
      const phase = t * 0.62 + i * 2.23;
      head.rotation.x =
        0.14 + 0.26 * Math.sin(phase) + (rabbit ? 0 : Math.pow(Math.max(0, Math.sin(phase * 0.82)), 2) * 1.22);
      head.rotation.y = Math.cos(phase * 2.32) * 0.31;
      if (!rabbit) return;
      const p = Math.sin(phase) * 1.15;
      body.position.x = x + p;
      body.position.z = z + p * 0.46;
      body.rotation.y = Math.atan2(Math.cos(phase), 0.46 * Math.cos(phase));
      body.position.y =
        ground(x + p, z + p * 0.46) + Math.abs(Math.sin(phase * 5)) * Math.abs(Math.cos(phase)) * 0.51;
    });
  };
}
