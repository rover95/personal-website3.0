import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, Mesh, Vector3 } from 'three';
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
