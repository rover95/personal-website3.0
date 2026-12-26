import { createDash, turnTowards } from './dash.js';
import { makeLegs } from './paws.js';

/** A small, wandering companion built in island-local coordinates. */
export function createDog({ THREE, world, ground, canWalk, obstacles, runners, random }) {
  const group = new THREE.Group();
  group.scale.setScalar(2.15);
  world.add(group);

  const fur = new THREE.MeshToonMaterial({ color: 0xc98a55 });
  const furLight = new THREE.MeshToonMaterial({ color: 0xe9bd86 });
  const cream = new THREE.MeshToonMaterial({ color: 0xf3e6cd });
  const earFur = new THREE.MeshToonMaterial({ color: 0x875638 });
  const noseMat = new THREE.MeshToonMaterial({ color: 0x252321 });
  const eyeMat = new THREE.MeshToonMaterial({ color: 0x211b17 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const shape = new THREE.Group();
  group.add(shape);
  const hipHeight = 0.422;
  shape.position.y = hipHeight;

  function add(geometry, material, position, scale, parent = shape) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  const sphere = new THREE.SphereGeometry(1, 12, 9);
  // The dog faces +Z. Cream chest and muzzle break up the warm coat.
  add(sphere, fur, [0, 0.058, -0.02], [0.292, 0.25, 0.47]);
  add(sphere, cream, [0, 0.046, 0.34], [0.22, 0.235, 0.19]);
  add(sphere, furLight, [0, 0.206, 0.29], [0.24, 0.245, 0.28]);
  const head = new THREE.Group();
  head.position.set(0, 0.31, 0.406);
  shape.add(head);
  add(sphere, furLight, [0, 0, 0], [0.235, 0.225, 0.235], head);
  add(sphere, cream, [0, -0.075, 0.145], [0.16, 0.12, 0.15], head);
  add(sphere, noseMat, [0, -0.015, 0.275], [0.07, 0.052, 0.055], head);
  const ears = [];
  for (const side of [-1, 1]) {
    const ear = add(sphere, earFur, [side * 0.202, 0.019, -0.028], [0.086, 0.186, 0.12], head);
    ear.rotation.z = side * -0.28;
    ears.push(ear);
    add(sphere, eyeMat, [side * 0.105, 0.045, 0.196], [0.025, 0.03, 0.018], head);
    add(sphere, glintMat, [side * 0.112, 0.057, 0.211], [0.008, 0.009, 0.006], head);
  }

  const legMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const poseLegs = makeLegs(shape, legMat, 'dog', 0xc98a55, 0xe9bd86, 0xffebc8, hipHeight, 0.169, 0.314, 0.092);
  const collar = add(
    new THREE.CylinderGeometry(0.244, 0.248, 0.066, 14),
    new THREE.MeshToonMaterial({ color: 0xc93728 }),
    [0, 0.215, 0.33],
    [1, 1, 1],
    shape,
  );
  collar.rotation.x = 0.55;
  add(sphere, new THREE.MeshToonMaterial({ color: 0xffbb3c }), [0, 0.081, 0.548], [0.052, 0.052, 0.023], shape);

  const tail = new THREE.Group();
  tail.position.set(0, 0.119, -0.358);
  shape.add(tail);
  add(sphere, furLight, [0, 0, -0.153], [0.083, 0.086, 0.216], tail);
  add(sphere, cream, [0, 0.009, -0.32], [0.072, 0.076, 0.119], tail);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 16),
    new THREE.MeshBasicMaterial({ color: 0x385544, transparent: true, opacity: 0.14, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  shadow.castShadow = false;
  group.add(shadow);

  const rand = (a, b) => random(a, b);
  const preferredStart = { x: -0.7, z: 28.5 };
  const startSlope = (x, z) =>
    Math.hypot(ground(x + 0.3, z) - ground(x - 0.3, z), ground(x, z + 0.3) - ground(x, z - 0.3)) / 0.6;
  function clearStart(x, z) {
    if (!Number.isFinite(ground(x, z)) || ground(x, z) < 0.42 || startSlope(x, z) > 0.82) return false;
    return obstacles.every(
      (obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) >= (obstacle.r ?? obstacle.radius ?? 0.5) + 0.5,
    );
  }
  // Prefer the intended player-side clearing, then look outward for a nearby
  // walkable patch if the terrain or a newly placed prop occupies that point.
  let start = preferredStart;
  if (!clearStart(start.x, start.z)) {
    let best = null;
    for (let ring = 0.5; ring <= 5; ring += 0.5) {
      for (let i = 0; i < 32; i++) {
        const angle = (i * Math.PI * 2) / 32;
        const x = preferredStart.x + Math.cos(angle) * ring;
        const z = preferredStart.z + Math.sin(angle) * ring;
        if (!clearStart(x, z)) continue;
        const score = Math.hypot(x - preferredStart.x, z - preferredStart.z) + startSlope(x, z) * 0.18;
        if (!best || score < best.score) best = { x, z, score };
      }
      if (best) break;
    }
    if (best) start = best;
  }
  const state = {
    x: start.x,
    z: start.z,
    heading: rand(-0.57, -0.28),
    targetX: start.x,
    targetZ: start.z,
    mode: 'rest',
  };
  group.position.set(state.x, ground(state.x, state.z), state.z);
  group.rotation.y = state.heading;
  let targetTimer = rand(3.6, 4.6);
  const dash = createDash(state, obstacles, 8.8, 8.6, 0.42, runners);
  let restAfterRun = 0,
    stride = 0;
  let walkPhase = rand(0, Math.PI * 2);
  let wagPhase = rand(0, Math.PI * 2);
  let stuckFor = 0;
  const probeDistance = 0.62;
  const safeHeight = 0.75;
  const turnAngles = [0, 0.48, -0.48, 0.92, -0.92, 1.45, -1.45, Math.PI];

  function safePoint(x, z, fromX = state.x, fromZ = state.z, checkSlope = true) {
    const height = ground(x, z);
    if (!Number.isFinite(height) || height < 0.42) return false;
    const fromHeight = ground(fromX, fromZ);
    // Keep paws on walkable inclines and avoid sharp terrain edges.
    if (checkSlope && (Math.abs(height - fromHeight) > safeHeight || !canWalk(fromX, fromZ, x, z))) return false;
    for (const obstacle of obstacles) {
      const radius = obstacle.r ?? obstacle.radius ?? 0.5;
      if (Math.hypot(x - obstacle.x, z - obstacle.z) < radius + 0.42) return false;
    }
    return true;
  }

  function pickTarget(playerPosition) {
    const follow = playerPosition && rand(0, 1) < 0.8;
    if (follow) {
      for (let i = 0; i < 12; i++) {
        const angle = rand(0, Math.PI * 2);
        const distance = rand(1.8, 4.5);
        const x = playerPosition.x + Math.cos(angle) * distance;
        const z = playerPosition.z + Math.sin(angle) * distance;
        if (safePoint(x, z, state.x, state.z, false)) {
          state.targetX = x;
          state.targetZ = z;
          state.mode = 'player';
          targetTimer = rand(3.5, 6.5);
          return;
        }
      }
    }
    for (let i = 0; i < 28; i++) {
      const angle = rand(-Math.PI, Math.PI);
      const distance = rand(1.5, 3.5);
      const x = state.x + Math.cos(angle) * distance;
      const z = state.z + Math.sin(angle) * distance;
      if (safePoint(x, z, state.x, state.z, false)) {
        state.targetX = x;
        state.targetZ = z;
        state.mode = 'wander';
        targetTimer = rand(3.5, 8);
        return;
      }
    }
    // A nearby known point is preferable to repeatedly pushing into shore.
    state.targetX = state.x;
    state.targetZ = state.z;
    state.mode = 'rest';
    targetTimer = rand(0.3, 0.8);
  }

  function chooseHeading() {
    const desired = Math.atan2(state.targetX - state.x, state.targetZ - state.z);
    let best = null;
    for (const offset of turnAngles) {
      const heading = desired + offset;
      const x = state.x + Math.sin(heading) * probeDistance;
      const z = state.z + Math.cos(heading) * probeDistance;
      if (!safePoint(x, z)) continue;
      const forwardX = state.x + Math.sin(heading) * 1.3;
      const forwardZ = state.z + Math.cos(heading) * 1.3;
      const forwardSafe = safePoint(forwardX, forwardZ);
      const progress = Math.hypot(state.targetX - x, state.targetZ - z);
      const score = progress + (forwardSafe ? 0 : 0.9) + Math.abs(offset) * 0.16 + rand(0, 0.12);
      if (!best || score < best.score) best = { heading, score };
    }
    if (best) return best.heading;
    // Escape a local pocket by testing directions around the current heading.
    for (let i = 0; i < 12; i++) {
      const heading = state.heading + ((i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI) / 6;
      if (safePoint(state.x + Math.sin(heading) * probeDistance, state.z + Math.cos(heading) * probeDistance))
        return heading;
    }
    return null;
  }

  // Keep a short trail so turns and the bridge are followed in order.
  const trail = [];
  function follow(step, playerPosition) {
    targetTimer -= step;
    if (
      targetTimer <= 0 ||
      (state.mode !== 'rest' && Math.hypot(state.targetX - state.x, state.targetZ - state.z) < 0.9)
    ) {
      pickTarget(playerPosition);
    }
    if (playerPosition) {
      const last = trail.at(-1);
      if (!last || Math.hypot(last.x - playerPosition.x, last.z - playerPosition.z) > 0.8) {
        trail.push({ x: playerPosition.x, z: playerPosition.z });
        if (trail.length > 80) trail.shift();
      }
      const distance = Math.hypot(playerPosition.x - state.x, playerPosition.z - state.z);
      if (distance > 4) {
        while (trail.length > 1 && Math.hypot(trail[0].x - state.x, trail[0].z - state.z) < 1.4) trail.shift();
        state.targetX = trail[0].x;
        state.targetZ = trail[0].z;
        state.mode = 'player';
      } else if (distance < 2) {
        trail.length = 0;
      }
    }
    const previousX = state.x,
      previousZ = state.z;

    if (state.mode !== 'rest') {
      const heading = chooseHeading();
      if (heading === null) {
        state.mode = 'rest';
        targetTimer = 0.45;
      } else {
        const turn = Math.atan2(Math.sin(heading - state.heading), Math.cos(heading - state.heading));
        state.heading += turn * Math.min(1, step * 4.4);
        const speed = state.mode === 'player' ? (trail.length > 7 ? 7.8 : 5.4) : 2.3;
        const nx = state.x + Math.sin(state.heading) * speed * step;
        const nz = state.z + Math.cos(state.heading) * speed * step;
        const clear =
          !playerPosition ||
          Math.hypot(nx - playerPosition.x, nz - playerPosition.z) >=
            Math.min(1.66, Math.hypot(state.x - playerPosition.x, state.z - playerPosition.z));
        if (clear && safePoint(nx, nz)) {
          state.x = nx;
          state.z = nz;
        }
      }
    }

    if (Math.hypot(state.x - previousX, state.z - previousZ) > 0.002) stuckFor = 0;
    else stuckFor += step;
    if (stuckFor >= 3 && state.mode !== 'rest') {
      // Re-route from the current paws after a sustained stall; never relocate.
      pickTarget(playerPosition);
      stuckFor = 0;
    }
  }

  function flee(away) {
    dash.start(away);
    trail.length = 0;
    restAfterRun = 1.55;
    stuckFor = 0;
    state.mode = 'flee';
  }

  function update(dt, elapsed, playerPosition) {
    const step = Math.min(Math.max(dt, 0), 0.05);
    const fleeing = dash.active;
    if (fleeing) {
      dash.step(step);
      state.heading = dash.heading;
    } else if (restAfterRun > 0) {
      restAfterRun -= step;
      state.mode = 'rest';
      targetTimer = 0;
    } else follow(step, playerPosition);

    const speed = step ? Math.hypot(state.x - group.position.x, state.z - group.position.z) / step : 0;
    const running = fleeing || speed > 4;
    stride += ((speed > 0.01 ? 1 : 0) - stride) * (1 - Math.exp(-step * 17));
    walkPhase += step * speed * (running ? 2.13 : 4.6);
    group.position.set(state.x, ground(state.x, state.z), state.z);
    turnTowards(group, state.heading, step, fleeing ? 20 : 8);
    shape.rotation.x = stride * Math.sin(walkPhase) * (running ? 0.118 : 0.031);
    poseLegs(walkPhase, stride, running);
    for (const ear of ears) ear.rotation.x = stride * (0.41 + 0.38 * Math.sin(walkPhase - 0.45));
    tail.rotation.x = 0.78 + Math.sin(elapsed * 8 + wagPhase) * 0.16;
    tail.rotation.y = Math.sin(elapsed * 10 + wagPhase) * 0.45;
    head.rotation.x = -0.1 - shape.rotation.x * 0.52 + Math.sin(elapsed * 1.7) * 0.04;
    head.rotation.y = Math.sin(elapsed * 2) * 0.22 * (1 - stride);
  }

  function getState() {
    return {
      x: state.x,
      z: state.z,
      heading: state.heading,
      targetX: state.targetX,
      targetZ: state.targetZ,
      mode: state.mode,
    };
  }

  return { group, update, getState, flee, height: 2.08, radius: 1.15 };
}
