import * as THREE from 'three';
import { builder } from './village.js';
import { caveMouth, chestSpot } from './terrain.js';
import { createFireworks } from './fireworks.js';

// Cut only the lower part of the cliff. Keep the original ridgeline and the path above it.
export function cutEntrance(geometry) {
  const p = geometry.attributes.position,
    indices = geometry.index.array,
    keep = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
    if (
      z > caveMouth.z &&
      z < -25 &&
      Math.abs((p.getX(a) + p.getX(b) + p.getX(c)) / 3 - caveMouth.x) < 5.4 &&
      (p.getY(a) + p.getY(b) + p.getY(c)) / 3 < 17.6
    )
      continue;
    keep.push(a, b, c);
  }
  geometry.setIndex(keep);
}

function chamber(world, stone, glow) {
  const { x, y, z } = caveMouth;
  const rock = builder(world, x, y, z);
  const light = builder(rock.group, 0, 0, 0);
  // A faceted vault, with overlapping ribs to meet both sides of the cut cliff.
  rock.box(0x384058, 0, 5.8, 11.6, 14, 14, 3);
  rock.box(0x414764, 0, 10.7, 5.3, 14, 3.6, 11);
  for (let i = 0; i < 7; i++)
    rock.ball(i % 2 ? 0x383e59 : 0x313750, -5.4 + i * 1.78, 3.6, 10.8, 1.9, 6.3, 1.4 + 0.36 * Math.sin(i));
  for (const s of [-1, 1]) {
    rock.box(0x464961, s * 6.55, 4.4, 6, 3.2, 12, 12);
    for (let i = 0; i < 4; i++) {
      const v = i * 2.9;
      rock.ball(i % 2 ? 0x515776 : 0x454c68, s * (6.1 + Math.sin(i) * 0.4), 3, v + 1.8, 1.95, 5.2, 2.65);
      rock.ball(0x464963, s * 4.95, 8, v + 1.9, 2.25, 2.6, 2.46);
      rock.ball(0x646581, s * 4.95, 0.06, v + 1.4, 1.42, 0.76, 1.6);
    }
    for (let i = 0; i < 3; i++) {
      rock.ball(
        [0x797984, 0x949092, 0x858691][i],
        s * (7.55 - i * 0.58),
        1.1 + i * 3.6 + s * 0.43,
        1.7,
        3.25,
        3.9,
        3.45 + 0.36 * Math.cos(2 * i + s),
      );
    }
    rock.ball(0x979595, s * 4.42, 10.45, 2.65, 3.5, 3.1, 4.4);
    rock.ball(0x8e9094, s * 8.15, 9.4, 4.8, 4, 5.8, 4.2);
    rock.ball(0x787782, s * 7.58, 10.76, 2.32, 3.32, 2.23, 3.67);
    rock.ball(0x88ab45, s * 7.5, 12.06, 1.9, 3, 0.89, 2.84);
    for (let i = 0; i < 6; i++) {
      const dx = s * (4.55 + i * 0.82),
        dz = -0.7 - Math.sin(i * 2.4 + s);
      rock.ball(i % 2 ? 0x676979 : 0x9f9b95, dx, 0.22, dz, 1.15, 0.55 + 0.84 * Math.abs(Math.sin(dx)), 1.2);
      rock.ball(0x759840, dx, 0.95, dz, 1, 0.46, 0.85);
      if (i % 2 === 0) light.ball(s > 0 ? 0xffab68 : 0xffefa4, dx, 1.42, dz - 0.67, 0.12);
      for (let j = -2; j <= 2; j++)
        rock.ball(
          j % 2 ? 0x96c549 : 0x56a56a,
          dx + j * 0.23,
          1.02 + Math.cos(j) * 0.26,
          dz - 0.42,
          0.22,
          0.6,
          0.29,
        );
    }
    // Crystal gardens and two suspended brass lamps.
    for (const [cx, cz, size] of [
      [3.8, 7.25, 1.17],
      [4, 0.5, 0.76],
      [3.9, 3.55, 0.46],
    ]) {
      for (let i = -1; i < 2; i++) {
        const h = (2.1 - Math.abs(i) * 0.73) * size;
        const px = s * cx + i * 0.42,
          pz = cz + i * 0.35;
        light.cylinder(
          i === 0 ? 0x41d5d5 : 0x589cce,
          px,
          h * 0.4,
          pz,
          0.245 * size,
          h * 0.86,
          0.295 * size,
          5,
          -i * 0.26,
        );
        light.cylinder(
          i === 0 ? 0xbaffee : 0x98f8ee,
          px + i * h * 0.13,
          h * 0.85,
          pz,
          0,
          0.52 * size,
          0.25 * size,
          5,
          -i * 0.26,
        );
      }
    }
    const dx = s * 3.72,
      dy = s > 0 ? 5.75 : 4.63;
    rock.cylinder(0x453941, dx, dy + 2.2, 0.18, 0.044, 4.4);
    rock.cylinder(0xb26e32, dx, dy + 0.48, 0.18, 0.13, 0.38, 0.48, 6);
    light.cylinder(0xffd273, dx, dy, 0.18, 0.32, 0.68, 0.28, 6);
    rock.cylinder(0xc37d38, dx, dy - 0.4, 0.18, 0.39, 0.16, 0.25, 6);
    light.ball(0xffcd6b, dx, dy - 0.64, 0.18, 0.08, 0.17, 0.08);
  }
  rock.ball(0x84838a, 0, 11.44, 2.8, 5.35, 3.6, 4.65);
  rock.ball(0x797783, -1.37, 13.05, 2.88, 5.83, 2.58, 4.04);
  rock.ball(0x95b545, -1.15, 14.82, 2.64, 5.42, 1.2, 3.72);
  rock.ball(0x8a8582, 4.52, 12.63, 2.9, 3.07, 2.12, 4.62);
  rock.ball(0x729f46, 4.42, 14.14, 2.43, 3, 1.16, 3.68);
  for (let i = 0; i < 12; i++) {
    const dx = -6.5 + i * 1.16;
    rock.ball(i % 3 === 0 ? 0x567b38 : 0x719e42, dx, 13.13 + 0.65 * Math.sin(i * 0.61), -0.43, 0.96, 1.12, 0.89);
    if (i % 3 === 0) rock.ball(0xf4d888, dx, 13.72 + 0.65 * Math.sin(i * 0.61), -1, 0.2, 0.22, 0.18);
  }
  for (let i = 0; i < 19; i++) {
    const dx = -6.3 + i * 0.7,
      length = 0.5 + 0.52 * Math.cos(2.35 * i) + 0.66 * Math.abs(dx);
    const top = 12.6 - 0.047 * dx * dx,
      dz = -1.05 + 0.22 * Math.cos(i);
    rock.ball(i % 2 ? 0x709a38 : 0x9fbd43, dx, top, dz, 0.97, 0.8, 1.04);
    rock.cylinder(0x466739, dx, top - length * 0.5, dz - 0.5, 0.055, length);
    for (let j = 0; j < length / 0.45; j++)
      rock.ball(
        j % 2 ? 0x75a849 : 0x517c40,
        dx + (j % 2 ? 0.13 : -0.13),
        top - j * 0.45,
        dz - 0.5,
        0.22,
        0.36,
        0.12,
      );
  }
  const floor = builder(rock.group, 0, 0, 0);
  floor.box(0x777183, 0, -0.48, 5.2, 12, 0.94, 11.45);
  for (let i = 0; i < 10; i++) {
    const u = i / 9;
    floor.cylinder(
      i % 2 ? 0x96909d : 0xaaa19a,
      0.86 * Math.cos(5 * u),
      -0.086,
      0.25 + i * 0.77,
      0.85,
      0.19,
      0.91,
      7,
    );
  }
  floor.cylinder(0x565372, -1.65, 0.01, 7.85, 2.08, 0.18, 2.2, 10);
  floor.cylinder(0x998695, -1.65, 0.12, 7.85, 1.88, 0.15, 1.94, 10);
  floor.finish(stone);
  light.finish(glow);
  rock.finish(stone);
  return { rock: rock.group, floor: floor.group };
}

function treasure(world, glow) {
  const base = builder(world, chestSpot.x, caveMouth.y + 0.195, chestSpot.z, -0.13);
  const lid = builder(base.group, 0, 1.12, 0.85);
  const gold = 0xffb33e,
    edge = 0xffdc78,
    timber = 0xac4526;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, emissive: 0x421605 });
  base.box(0x582739, 0, 0.58, 0, 2.96, 1.06, 1.65);
  for (let i = 0; i < 3; i++) base.box(i === 1 ? 0xca5b25 : timber, 0, 0.26 + i * 0.306, 0, 3, 0.28, 1.72);
  for (const y of [0.1, 1.05]) base.box(gold, 0, y, 0, 3.12, 0.18, 1.84);
  for (const x of [-1.18, 1.18]) {
    base.box(gold, x, 0.57, 0, 0.26, 1.15, 1.86);
    for (const y of [0.31, 0.85]) base.ball(edge, x, y, -0.956, 0.061);
  }
  // Rotate the curved lid about the rear edge, keeping the clasps attached.
  const cap = (x, w, r, color) =>
    lid.part(new THREE.CylinderGeometry(r, r, w, 12, 1, false, 0, Math.PI), color, x, 0, -0.85, 0, 0, Math.PI / 2);
  cap(0, 3.02, 0.85, timber);
  for (const x of [-1.45, -1.18, 1.18, 1.45]) cap(x, 0.15, 0.893, gold);
  lid.box(edge, 0, 0.04, -0.85, 3.13, 0.12, 1.82);
  lid.box(gold, 0, -0.02, -1.8, 0.61, 0.61, 0.13, Math.PI / 4);
  lid.box(0x622a29, 0, -0.02, -1.88, 0.4, 0.4, 0.07, Math.PI / 4);
  const bright = builder(lid.group, 0, 0, 0);
  bright.box(0xffefa3, 0, -0.02, -1.93, 0.23, 0.23, 0.07, Math.PI / 4);
  bright.finish(glow);
  base.finish(material);
  lid.finish(material);
  const coins = builder(base.group, 0, 1.12, 0);
  for (let i = 0; i < 26; i++)
    coins.cylinder(
      i % 3 ? 0xffbd37 : 0xffef80,
      1.14 * Math.sin(i * 3.36),
      0.04 + 0.094 * Math.sin(i),
      0.54 * Math.cos(i * 4.18),
      0.19,
      0.11,
      0.19,
      9,
      0.26 * Math.sin(i * 9),
    );
  coins.finish(glow);
  return { base: base.group, lid: lid.group, coins: coins.group };
}

export function createCave(world) {
  const stone = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const { rock, floor } = chamber(world, stone, glow);
  const { base, lid, coins } = treasure(world, glow);
  const lamp = new THREE.PointLight(0xffbc61, 32, 14, 1.6);
  lamp.position.set(-0.8, 3.32, 5.36);
  rock.add(lamp);
  const motes = [];
  const sparkGeom = new THREE.OctahedronGeometry(0.075);
  const sparks = new THREE.InstancedMesh(sparkGeom, new THREE.MeshBasicMaterial({ color: 0xffdf76 }), 42);
  const m = new THREE.Matrix4();
  for (let i = 0; i < sparks.count; i++)
    motes.push([Math.sin(i * 62) * 3.6, 0.9 + ((i * 113) % 59) * 0.1, 4 + Math.cos(7 * i) * 3.55]);
  rock.add(sparks);
  const fireworks = createFireworks(world);
  let start = -Infinity;
  function open(time) {
    if (time - start < 10) return false;
    start = time;
    return true;
  }
  function update(time) {
    const t = time - start;
    const reveal = THREE.MathUtils.smoothstep(t, 0, 0.69) * (1 - THREE.MathUtils.smoothstep(t, 9.1, 9.94));
    lid.rotation.x = reveal * 1.94;
    coins.visible = reveal > 0.04;
    lamp.intensity = 34 + Math.sin(time * 3) * 1.4 + reveal * 66;
    motes.forEach(([x, y, z], i) => {
      const scatter = i < 25 ? reveal : 0;
      const size = (0.63 + 0.31 * Math.sin(time * 3 + i * 7)) * (1 + scatter);
      m.makeScale(size, size * 1.7, size);
      m.setPosition(
        x * (1 - 0.65 * scatter) - 1.6 * scatter + 0.24 * Math.cos(i + time),
        y * (1 - scatter) + (1.3 + ((time * 2.3 + i * 0.83) % 4)) * scatter + 0.27 * Math.sin(time + i),
        z * (1 - scatter) + scatter * 7.35,
      );
      sparks.setMatrixAt(i, m);
    });
    sparks.instanceMatrix.needsUpdate = true;
    fireworks(t);
    return t;
  }
  return { rock, floor, chest: base, open, update };
}
