import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Group, Matrix4, Mesh, Vector3 } from 'three';
import { createDash } from './dash.js';
import { createDog } from './dog.js';
import { pickActor } from './picking.js';
import { createTraveler } from './traveler.js';
import { createWildlife } from './wildlife.js';
import { creek, walkingHeight, bridgeHeight, canWalk, routeTo, paths, ground } from './terrain.js';
import { createValley } from './valley.js';
import { islandTime, hhmm } from './weather.js';

test('the clock uses local time, with a longer northern summer day', () => {
  const winter = islandTime(new Date(2026, 11, 21, 16, 25), null, -1);
  const summer = islandTime(new Date(2026, 5, 21, 9, 35), null, -1);
  assert.equal(hhmm(winter.minutes), '16:25');
  assert.equal(winter.season, 3);
  assert.equal(summer.season, 1);
  assert.ok(summer.set > winter.set && summer.rise < winter.rise);
  for (const [minutes, phase] of [
    [0, 0.75],
    [winter.rise, 0],
    [720, 0.25],
    [winter.set, 0.5],
  ]) {
    const preview = islandTime(new Date(2026, 11, 21), minutes, 1);
    assert.equal(preview.phase, phase);
    assert.equal(preview.season, 1);
  }
});

test('the creek runs downhill to the sea and the bridge spans the channel', () => {
  let last = Infinity;
  for (let z = 0; z <= 52; z += 0.5) {
    const s = creek(z);
    assert.ok(s.y <= last);
    assert.ok(ground(s.x, z) < s.y);
    last = s.y;
  }
  assert.equal(walkingHeight(13, 24), bridgeHeight(13));
  assert.ok(walkingHeight(13, 24) > creek(24).y);
  assert.equal(canWalk(13, 22.7, 13, 22.5), false);
});

test('waterfall streaks accelerate under gravity through a roughly two-second drop', () => {
  const world = new Group();
  world.scale.set(1.5, 1.33, 1.5);
  let seed = 1;
  const valley = createValley({
    world,
    obstacles: [],
    time: { value: 0 },
    mesh: (geometry, material) => new Mesh(geometry, material),
    rand: (a = 0, b = 1) => a + ((b - a) * (seed = (seed * 16807) % 2147483647)) / 2147483647,
  });
  const foam = world.getObjectByName('waterfall-foam');
  const matrix = new Matrix4();
  function height(t) {
    valley.update(t);
    foam.getMatrixAt(0, matrix);
    return matrix.elements[13] * world.scale.y;
  }
  const start = height(0);
  const half = height(0.5);
  const one = height(1);
  assert.ok(Math.abs((start - 2 * half + one) / 0.5 ** 2 + 9.81) < 0.001);
  assert.ok(start - height(2) > 19);
  assert.ok(start - height(2.1) < 0.1);
});

test('walking or running from the fork reaches each trail end and the pier', () => {
  const start = new Vector3(-4, 4, 29);
  const ends = paths.map((path) => path.at(-1)).concat(new Vector3(2, 1.1, 51));
  for (const end of ends) {
    for (const stride of [0.07, 0.168, 0.288]) {
      let { x, z } = start;
      for (const p of routeTo(start, end)) {
        while (Math.hypot(p.x - x, p.z - z) >= 0.3) {
          const heading = Math.atan2(p.x - x, p.z - z);
          const nx = x + Math.sin(heading) * stride,
            nz = z + Math.cos(heading) * stride;
          assert.ok(canWalk(x, z, nx, nz), 'Blocked at ' + [nx, nz].join(', '));
          x = nx;
          z = nz;
        }
      }
      assert.ok(Math.hypot(end.x - x, end.z - z) < 0.3);
    }
  }
});

test('a tap sends the traveler along a safe path, and manual input can stop it', () => {
  const obstacles = [{ x: -4, z: 26, r: 1.4 }];
  for (const [x, z] of [
    [-4, 29],
    [13, 24],
    [2, 46],
    [-20, -14],
  ]) {
    const position = { x, z };
    const dash = createDash(position, obstacles, 11.5, 8.3, 0.25);
    dash.start(Math.PI);
    for (let frame = 0; frame < 120 && dash.active; frame++) {
      const old = { ...position };
      dash.step(1 / 60);
      assert.ok(canWalk(old.x, old.z, position.x, position.z));
      assert.ok(Math.hypot(position.x + 4, position.z - 26) >= 1.65);
    }
    assert.ok(Math.hypot(position.x - x, position.z - z) > 4);
    assert.equal(dash.active, false);
    dash.start(0);
    dash.stop();
    assert.equal(dash.step(0.04), 0);
  }
});

test('a dog, both deer and all rabbits flee independently and settle on the terrain', () => {
  const world = new Group();
  const player = new Vector3(-4, 4, 29);
  const dog = createDog({
    THREE,
    world,
    obstacles: [],
    ground: walkingHeight,
    canWalk,
    random: (a, b) => (a + b) / 2,
  });
  const actors = [dog, ...createWildlife(world, [])];
  for (const actor of actors) {
    const { position } = actor.group;
    const start = position.clone();
    actor.flee(Math.PI);
    for (let frame = 1; frame <= 100; frame++) {
      const { x, z } = position;
      actor.update(1 / 60, frame / 60, player);
      assert.ok(canWalk(x, z, position.x, position.z));
      assert.equal(position.y, walkingHeight(position.x, position.z));
    }
    assert.ok(start.distanceTo(position) > 5);
    const end = position.clone();
    actor.update(0.04, 1.71, player);
    assert.ok(end.equals(position));
    actor.flee(0);
    actor.update(0.04, 1.75, player);
    assert.ok(end.distanceTo(position) > 0.1);
  }
});

test('picking follows the scaled island, ignores hidden models and respects occlusion', () => {
  const world = new Group();
  world.scale.set(1.5, 1.33, 1.5);
  const traveler = createTraveler(world);
  const actor = traveler;
  const camera = new THREE.OrthographicCamera(-128, 128, 76, -76, 0.1, 9000);
  const ray = new THREE.Raycaster();
  camera.position.set(0, 550, 900);
  camera.lookAt(0, 10, 0);
  camera.updateMatrixWorld();
  traveler.group.position.set(-4, 4, 29);
  world.updateMatrixWorld();
  const pick = (x, y, occluder = Infinity) => {
    ray.setFromCamera({ x: x / 720 - 1, y: 1 - y / 430 }, camera);
    return pickActor([actor], camera, ray, { clientX: x, clientY: y, pointerType: 'touch' }, occluder, 1440, 860);
  };
  assert.equal(pick(686, 565).actor, actor);
  assert.equal(pick(672, 565).actor, actor);
  assert.equal(pick(714, 570), null);
  assert.equal(pick(686, 565, 100), null);
  actor.group.visible = false;
  assert.equal(pick(686, 565), null);
});

test('a second tap avoids the first runner’s destination near the bridge', () => {
  const runners = [];
  const player = { x: -4, z: 29 },
    dog = { x: -0.7, z: 28.5 };
  const first = createDash(dog, [], 8.8, 8.6, 0.42, runners);
  const second = createDash(player, [], 11.5, 8.3, 0.25, runners);
  first.start(2.21);
  for (let i = 0; i < 72; i++) {
    if (i === 8) second.start(2.11);
    first.step(1 / 30);
    second.step(1 / 30);
    assert.ok(Math.hypot(player.x - dog.x, player.z - dog.z) >= 2);
  }
  assert.ok(player.x > 0 && dog.x > 5);
});

test('the traveler keeps a slim silhouette and only the loose shirt hem follows the run', () => {
  const world = new Group();
  world.scale.set(1.5, 1.33, 1.5);
  const { group, update, height } = createTraveler(world);
  world.updateMatrixWorld();
  const head = group.getObjectByName('traveler-head');
  const shirt = group.getObjectByName('traveler-shirt');
  const full = new THREE.Box3().setFromObject(group, true);
  const face = new THREE.Box3().setFromObject(head, true);
  const headCount = (full.max.y - full.min.y) / (face.max.y - face.min.y);
  assert.ok(headCount > 5.9 && headCount < 7.2);
  assert.ok(Math.abs(full.max.y / world.scale.y - height) < 0.12);
  assert.ok(Math.abs(full.min.y) < 0.05);

  const pos = shirt.geometry.attributes.position;
  const backHem = new THREE.Box3();
  const rest = backHem.setFromBufferAttribute(pos).min.z;
  const seam = new Vector3().fromBufferAttribute(pos, pos.count - 1);
  for (let i = 0; i < 30; i++) update(1 / 60, i / 60, 8.3, false);
  assert.ok(backHem.setFromBufferAttribute(pos).min.z < rest - 0.07);
  assert.ok(seam.equals(new Vector3().fromBufferAttribute(pos, pos.count - 1)));
  for (let i = 30; i < 90; i++) update(1 / 60, i / 60, 0, false);
  assert.ok(Math.abs(backHem.setFromBufferAttribute(pos).min.z - rest) < 0.05);
});
