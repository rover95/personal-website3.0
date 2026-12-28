import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Group, Matrix4, Mesh, Vector3 } from 'three';
import { createSurfaces, groundShade, islandSky, surfaceMaps } from './surfaces.js';
import { createLens } from './lens.js';
import { createCave } from './cave.js';
import { createDash } from './dash.js';
import { createDog } from './dog.js';
import { pickActor } from './picking.js';
import { createTraveler } from './traveler.js';
import { createWildlife } from './wildlife.js';
import {
  caveMouth,
  chestSpot,
  inCave,
  creek,
  walkingHeight,
  bridgeHeight,
  canWalk,
  routeTo,
  paths,
  ground,
} from './terrain.js';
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
  ends.push(new Vector3(-16.65, caveMouth.y, -25.85));
  for (const end of ends) {
    for (const stride of [0.07, 0.168, 0.288, 0.384]) {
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

test('the boy has child proportions, stands well above his dog and has a loose shirt hem', () => {
  const world = new Group();
  world.scale.set(1.5, 1.33, 1.5);
  const { group, update, height } = createTraveler(world);
  world.updateMatrixWorld();
  const head = group.getObjectByName('traveler-head');
  const shirt = group.getObjectByName('traveler-shirt');
  const full = new THREE.Box3().setFromObject(group, true);
  const face = new THREE.Box3().setFromObject(head, true);
  const headCount = (full.max.y - full.min.y) / (face.max.y - face.min.y);
  assert.ok(headCount > 4.9 && headCount < 5.55);
  const dog = createDog({
    THREE,
    world,
    ground: walkingHeight,
    canWalk,
    obstacles: [],
    runners: [],
    random: (a, b) => (a + b) / 2,
  });
  const dogBounds = new THREE.Box3().setFromObject(dog.group, true);
  const rabbit = createWildlife(world, [], []).at(-1);
  rabbit.update(1 / 60, 0);
  const bunnyBounds = new THREE.Box3().setFromObject(rabbit.group, true);
  assert.ok(bunnyBounds.max.y - bunnyBounds.min.y < dogBounds.max.y - dogBounds.min.y);
  assert.ok(height > 4.55 && height < 4.9);
  assert.ok(full.max.y - full.min.y > 2.5 * (dogBounds.max.y - dogBounds.min.y));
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

test('walking into the chamber keeps the summit in place and the back wall solid', () => {
  assert.ok(ground(-18, -24) > 28);
  assert.equal(walkingHeight(-18, -24), caveMouth.y);
  assert.ok(canWalk(-17, -31.52, -17, -31.42));
  assert.ok(canWalk(-17, -31.42, -17, -31.52));
  assert.equal(canWalk(-17, -21.6, -17, -21.44, true, 9), false);
  assert.equal(canWalk(-13.79, -26, -13.93, -26, true, 24), false);
  assert.equal(canWalk(chestSpot.x, -24.94, chestSpot.x, -24.7), false);
  const outside = { x: -18.2, z: -35.65 };
  for (const start of [
    { x: -16.65, z: -25.85 },
    { x: -22, z: -22 },
    { x: -15.5, z: -23 },
  ]) {
    let { x, z } = start;
    for (const p of routeTo(start, outside)) {
      while (Math.hypot(p.x - x, p.z - z) > 0.3) {
        const angle = Math.atan2(p.x - x, p.z - z);
        const nx = x + 0.2 * Math.sin(angle),
          nz = z + 0.2 * Math.cos(angle);
        assert.ok(canWalk(x, z, nx, nz));
        x = nx;
        z = nz;
      }
    }
    assert.ok(!inCave(x, z) && z < -35);
  }
});

test('the lid opens before launch, the show cannot stack and can be replayed', () => {
  const world = new Group();
  const cave = createCave(world);
  const fireworks = world.children.find((o) => o.isPoints);
  const lid = cave.chest.children.find((o) => o.isGroup);
  cave.update(1);
  assert.equal(lid.rotation.x, 0);
  assert.equal(cave.open(2), true);
  cave.update(2.8);
  assert.ok(lid.rotation.x > 1.5);
  assert.ok(!fireworks.visible);
  assert.equal(cave.open(3), false);
  cave.update(6);
  assert.ok(fireworks.visible);
  cave.update(12);
  assert.equal(lid.rotation.x, 0);
  assert.ok(!fireworks.visible);
  assert.equal(cave.open(13), true);
});

test('the radiance panorama contains linear HDR values and the surface maps are tileable', () => {
  const sky = islandSky(64);
  assert.equal(sky.image.width, 2 * sky.image.height);
  assert.equal(sky.mapping, THREE.EquirectangularReflectionMapping);
  const radiance = Array.from(sky.image.data, (v) => THREE.DataUtils.fromHalfFloat(v));
  assert.ok(radiance.every((v) => Number.isFinite(v) && v >= 0));
  assert.ok(Math.max(...radiance) > 8);
  for (const kind of ['stone', 'wood', 'water']) {
    const { normalMap, roughnessMap } = surfaceMaps(kind);
    assert.equal(normalMap.wrapS, THREE.RepeatWrapping);
    assert.equal(roughnessMap.wrapT, THREE.RepeatWrapping);
    const roughness = new Set();
    for (let i = 0; i < normalMap.image.data.length; i += 4) {
      const [x, y, z] = normalMap.image.data.subarray(i, i + 3);
      assert.ok(Math.abs(Math.hypot(x - 128, y - 128, z - 128) - 127) < 2);
      roughness.add(roughnessMap.image.data[i + 1]);
    }
    assert.ok(roughness.size > 50);
  }
});

test('terrain occlusion and amber light pools use independent channels', () => {
  const world = new THREE.Group();
  const { image } = groundShade(world, [{ x: 0, z: 0, r: 5 }], [[25, 0, 6]], 128);
  function pixel(col) {
    const i = (64 * 128 + col) * 2;
    return Array.from(image.data.slice(i, i + 2));
  }
  assert.deepEqual(pixel(1), [255, 0]);
  assert.ok(pixel(64)[0] < 160 && pixel(64)[1] === 0);
  assert.ok(pixel(80)[0] === 255 && pixel(80)[1] > 200);
});

test('material conversion preserves shared materials, vertex colours and emissive sprites', () => {
  const scene = new THREE.Scene(),
    world = new Group();
  const terrain = new Mesh(new THREE.PlaneGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const prop = new Mesh(new THREE.BoxGeometry(), new THREE.MeshToonMaterial({ color: 0xff5566 }));
  const copy = prop.clone(),
    glow = new Mesh(new THREE.SphereGeometry(), new THREE.MeshBasicMaterial());
  world.add(terrain, prop, copy, glow);
  const renderer = { extensions: { has: () => true } };
  const surfaces = createSurfaces({ world, scene, terrain, renderer, obstacles: [], lights: [] });
  assert.equal(scene.environment, surfaces.sky);
  assert.ok(terrain.material.vertexColors && terrain.material.normalMap && terrain.material.roughnessMap);
  assert.ok(prop.material.isMeshStandardMaterial);
  assert.equal(copy.material, prop.material);
  assert.ok(glow.material.isMeshBasicMaterial);
  surfaces.dispose();
  assert.equal(scene.environment, null);
});

test('temporal sampling restores the picking camera and resets on cuts, resize and export', () => {
  const camera = new THREE.OrthographicCamera(-2, 2, 1, -1, 0.1, 9000);
  camera.position.z = 1000;
  const projection = camera.projectionMatrix.clone();
  const controls = { target: new Vector3() },
    actors = Array.from({ length: 7 }, () => ({ group: new Group(), height: 2, radius: 1 }));
  const ocean = {
    daylight: { value: 1 },
    twilight: { value: 0 },
    sky: { value: new THREE.Color() },
    waves: { value: null },
  };
  let width = 300;
  const renderer = {
    extensions: { has: () => true },
    getDrawingBufferSize: (s) => s.set(width, 200),
    setRenderTarget() {},
    render(scene) {
      const uniforms = scene.children[0].material.uniforms;
      assert.equal(uniforms.shutter.value, 0);
      assert.ok(uniforms.travel.value.every((d) => Number.isFinite(d.length())));
      history.push(uniforms.history.value);
    },
  };
  const history = [];
  const lens = createLens(renderer, camera, () => {}, {
    actors,
    controls,
    ocean,
    time: { value: 0 },
    reduceMotion: true,
  });
  const draw = (want, still = false) => {
    lens.render(0, still);
    assert.deepEqual(history.splice(0), Array(4).fill(want));
    assert.ok(camera.projectionMatrix.equals(projection));
  };
  draw(0);
  draw(1);
  width = 600;
  draw(0);
  draw(1);
  ocean.daylight.value = 0.2;
  draw(0);
  draw(1);
  draw(0, true);
  draw(0);
  lens.dispose();
});
