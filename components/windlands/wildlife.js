import * as THREE from 'three';
import { builder } from './village.js';
import { walkingHeight } from './terrain.js';
import { createDash, turnTowards } from './dash.js';
import { makeLegs } from './paws.js';

export function createWildlife(world, obstacles, runners) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const animals = [];
  for (const [x, z, yaw, rabbit] of [
    [-62, 11, 1.21, false],
    [-56, 15, -1.02, false],
    [29, 21, -1.05, true],
    [32, 20, 0.76, true],
    [-6, 20, 2.1, true],
  ]) {
    const group = new THREE.Group();
    world.add(group);
    group.position.set(x, walkingHeight(x, z), z);
    group.rotation.y = yaw;
    group.scale.setScalar(rabbit ? 1.17 : 1.42);
    const h = rabbit ? 0.624 : 1.23;
    const b = builder(group, 0, h, 0);
    const fur = rabbit ? 0xfff5dc : 0xc37330,
      white = 0xffedca;
    b.ball(fur, 0, 0.13, 0, 0.49, rabbit ? 0.468 : 0.58, rabbit ? 0.77 : 1.04);
    b.ball(white, 0, -0.038, 0.33, 0.399, 0.347, 0.55);
    const tail = builder(b.group, 0, 0.25, rabbit ? -0.643 : -0.934);
    tail.ball(white, 0, 0.021, -0.11, 0.232, 0.236, 0.247);
    tail.finish(mat);
    const poseLegs = rabbit
      ? makeLegs(b.group, mat, 'rabbit', fur, white, fur, h, 0.237, 0.459, 0.132)
      : makeLegs(b.group, mat, 'deer', fur, 0x945134, 0x432934, h, 0.265, 0.629, 0.138);
    const head = builder(b.group, 0, 0.29, rabbit ? 0.425 : 0.615);
    if (rabbit) {
      b.ball(fur, 0, 0.277, -0.267, 0.482, 0.497, 0.5);
      head.ball(fur, 0, 0.096, 0.085, 0.355, 0.36, 0.372);
    } else {
      head.part(new THREE.CylinderGeometry(0.292, 0.39, 1.11, 10), fur, 0, 0.459, 0.146, 0.242);
      b.ball(fur, 0, 0.115, 0.588, 0.44, 0.528, 0.544);
    }
    const top = rabbit ? 0.391 : 1.08;
    head.ball(fur, 0, top, 0.34, rabbit ? 0.521 : 0.435, 0.47, rabbit ? 0.495 : 0.56);
    head.ball(white, 0, top - 0.11, rabbit ? 0.621 : 0.74, 0.32, 0.233, rabbit ? 0.214 : 0.34);
    head.ball(
      rabbit ? 0xcd735b : 0x322222,
      0,
      top - 0.071,
      rabbit ? 0.822 : 1.04,
      rabbit ? 0.081 : 0.139,
      rabbit ? 0.054 : 0.12,
      0.084,
    );
    const ears = [];
    for (const side of [-1, 1]) {
      if (!rabbit)
        for (let i = 0; i < 5; i++) b.ball(white, side * 0.367, 0.29 + (i % 2) * 0.073, i * 0.225 - 0.555, 0.088);
      const eyeX = side * (rabbit ? 0.346 : 0.324),
        eyeZ = rabbit ? 0.637 : 0.641;
      head.ball(0x231e20, eyeX, top + 0.05, eyeZ, 0.092);
      head.ball(0xffffff, eyeX, top + 0.084, eyeZ + 0.072, 0.028);
      const ear = builder(head.group, side * 0.221, top + 0.282, 0.265);
      ear.group.rotation.z = -side * (rabbit ? 0.227 : 0.938);
      const length = rabbit ? 0.59 : 0.292;
      ear.ball(fur, 0, length * 0.655, 0, 0.184, length, 0.139);
      ear.ball(rabbit ? 0xfaada5 : 0x793f2d, 0, length * 0.72, 0.096, 0.092, length * 0.72, 0.059);
      ears.push(ear.finish(mat));
      if (x === -62) {
        head.box(0x795029, side * 0.43, top + 0.77, 0.12, 0.1, 1.17, 0.12, -side * 0.47);
        head.box(0x795029, side * 0.72, top + 1.01, 0.12, 0.51, 0.09, 0.1, side * 0.6);
      }
    }
    head.finish(mat);
    b.finish(mat);
    const index = animals.length;
    const dash = createDash(
      group.position,
      obstacles,
      rabbit ? 6.4 : 11.4,
      rabbit ? 5.66 : 9.7,
      rabbit ? 0.4 : 0.65,
      runners,
    );
    let phase = 0,
      stride = 0,
      idle = 1.6 + index * 0.735;
    const rest = new THREE.Vector3().copy(group.position);
    function flee(angle) {
      dash.start(angle);
      idle = 3 + index * 0.66;
      rest.copy(group.position);
    }
    function update(dt, t) {
      if (rabbit && !dash.active && (idle -= dt) <= 0) {
        // Little hops stay close to the clearing where the rabbit last stopped.
        const dx = rest.x - group.position.x,
          dz = rest.z - group.position.z;
        const yaw = Math.hypot(dx, dz) > 0.85 ? Math.atan2(dx, dz) : t * 1.73 + index;
        dash.start(yaw, 1.87);
        idle = 2.5 + index * 0.4;
      }
      if (dash.active) {
        turnTowards(group, dash.heading, dt, 19);
        const speed = dash.step(dt);
        group.position.y = walkingHeight(group.position.x, group.position.z);
        if (!dash.active && group.position.distanceTo(rest) > 2) rest.copy(group.position);
        phase += dt * speed * (rabbit ? 2.92 : 1.24);
      }
      stride += ((dash.active ? 1 : 0) - stride) * (1 - Math.exp(-dt * 15));
      const watch = t * 0.82 + index * 2.23;
      const bound = Math.cos(phase);
      b.group.rotation.x = stride * (rabbit ? 0.29 : 0.139) * Math.sin(phase);
      poseLegs(phase, stride);
      const graze = rabbit ? 0 : 1.35 * Math.max(0, Math.sin(watch * 0.69)) ** 2;
      head.group.rotation.x =
        (0.081 + 0.212 * Math.sin(watch) + graze) * (1 - stride) + stride * (0.14 - 0.118 * bound);
      head.group.rotation.y = Math.cos(watch * 2.32) * 0.31 * (1 - stride);
      tail.group.rotation.x = 0.39 * stride + Math.sin(watch * 4) * 0.175;
      ears.forEach((ear, i) => {
        ear.rotation.x =
          -(rabbit ? 1.09 : 0.55) * stride +
          stride * Math.sin(phase - 0.36) * 0.22 +
          0.159 * Math.sin(watch * 3 + i);
      });
    }
    animals.push({ group, update, flee, height: rabbit ? 2.32 : 4.5, radius: rabbit ? 1.07 : 1.61 });
  }
  return animals;
}
