/** A small, wandering companion built in island-local coordinates. */
export function createDog({ THREE, world, ground, canWalk, obstacles, random }) {
  const group = new THREE.Group();
  group.scale.setScalar(1.86);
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
  add(sphere, fur, [0, .34, -.02], [.31, .3, .47]);
  add(sphere, cream, [0, .33, .34], [.22, .235, .19]);
  add(sphere, furLight, [0, .5, .29], [.24, .245, .28]);
  const head = new THREE.Group();
  head.position.set(0, .54, .38);
  shape.add(head);
  add(sphere, furLight, [0, 0, 0], [.235, .225, .235], head);
  add(sphere, cream, [0, -.075, .145], [.16, .12, .15], head);
  add(sphere, noseMat, [0, -.015, .275], [.07, .052, .055], head);
  for (const side of [-1, 1]) {
    add(sphere, earFur, [side * .18, .035, -.045], [.075, .19, .105], head).rotation.z = side * -.28;
    add(sphere, eyeMat, [side * .105, .045, .196], [.025, .03, .018], head);
    add(sphere, glintMat, [side * .112, .057, .211], [.008, .009, .006], head);
  }

  const legs = [];
  for (const x of [-.19, .19]) {
    for (const z of [-.31, .29]) {
      const leg = new THREE.Group();
      leg.position.set(x, .22, z);
      shape.add(leg);
      add(sphere, fur, [0, -.095, 0], [.09, .17, .085], leg);
      add(sphere, cream, [0, -.19, .015], [.082, .055, .09], leg);
      legs.push(leg);
    }
  }

  const tail = new THREE.Group();
  tail.position.set(0, .49, -.43);
  shape.add(tail);
  const tailTip = add(sphere, furLight, [0, .005, -.19], [.095, .09, .24], tail);
  tailTip.rotation.x = -.35;
  add(sphere, cream, [0, .015, -.34], [.072, .068, .09], tail);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(.34, 16),
    new THREE.MeshBasicMaterial({ color: 0x385544, transparent: true, opacity: .14, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .035;
  shadow.castShadow = false;
  group.add(shadow);

  const rand = (a, b) => random(a, b);
  const preferredStart = { x: -.7, z: 28.5 };
  const startSlope = (x, z) => Math.hypot(ground(x + .3, z) - ground(x - .3, z), ground(x, z + .3) - ground(x, z - .3)) / .6;
  function clearStart(x, z) {
    if (!Number.isFinite(ground(x, z)) || ground(x, z) < .42 || startSlope(x, z) > .82) return false;
    return obstacles.every(obstacle => Math.hypot(x - obstacle.x, z - obstacle.z) >= (obstacle.r ?? obstacle.radius ?? .5) + .5);
  }
  // Prefer the intended player-side clearing, then look outward for a nearby
  // walkable patch if the terrain or a newly placed prop occupies that point.
  let start = preferredStart;
  if (!clearStart(start.x, start.z)) {
    let best = null;
    for (let ring = .5; ring <= 5; ring += .5) {
      for (let i = 0; i < 32; i++) {
        const angle = i * Math.PI * 2 / 32;
        const x = preferredStart.x + Math.cos(angle) * ring;
        const z = preferredStart.z + Math.sin(angle) * ring;
        if (!clearStart(x, z)) continue;
        const score = Math.hypot(x - preferredStart.x, z - preferredStart.z) + startSlope(x, z) * .18;
        if (!best || score < best.score) best = { x, z, score };
      }
      if (best) break;
    }
    if (best) start = best;
  }
  const state = { x: start.x, z: start.z, heading: rand(-Math.PI, Math.PI), targetX: start.x, targetZ: start.z, mode: 'wander', paused: 0 };
  group.position.set(state.x, ground(state.x, state.z), state.z);
  let targetTimer = rand(1.2, 3.2);
  let walkPhase = rand(0, Math.PI * 2);
  let wagPhase = rand(0, Math.PI * 2);
  let stuckFor = 0;
  const probeDistance = .62;
  const safeHeight = .75;
  const turnAngles = [0, .48, -.48, .92, -.92, 1.45, -1.45, Math.PI];

  function safePoint(x, z, fromX = state.x, fromZ = state.z, checkSlope = true) {
    const height = ground(x, z);
    if (!Number.isFinite(height) || height < .42) return false;
    const fromHeight = ground(fromX, fromZ);
    // Keep paws on walkable inclines and avoid sharp terrain edges.
    if (checkSlope && (Math.abs(height - fromHeight) > safeHeight || !canWalk(fromX,fromZ,x,z))) return false;
    for (const obstacle of obstacles) {
      const radius = obstacle.r ?? obstacle.radius ?? .5;
      if (Math.hypot(x - obstacle.x, z - obstacle.z) < radius + .42) return false;
    }
    return true;
  }

  function pickTarget(playerPosition) {
    const follow = playerPosition && rand(0, 1) < .8;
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
    state.paused = rand(.3, .8);
    targetTimer = state.paused;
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
      const score = progress + (forwardSafe ? 0 : .9) + Math.abs(offset) * .16 + rand(0, .12);
      if (!best || score < best.score) best = { heading, score };
    }
    if (best) return best.heading;
    // Escape a local pocket by testing directions around the current heading.
    for (let i = 0; i < 12; i++) {
      const heading = state.heading + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 6;
      if (safePoint(state.x + Math.sin(heading) * probeDistance, state.z + Math.cos(heading) * probeDistance)) return heading;
    }
    return null;
  }

  // Keep a short trail so turns and the bridge are followed in order.
  const trail=[];
  function update(dt, elapsed, playerPosition) {
    const step = Math.min(Math.max(dt, 0), .05);
    targetTimer -= step;
    if (targetTimer <= 0 || (state.mode !== 'rest' && Math.hypot(state.targetX - state.x, state.targetZ - state.z) < .9)) {
      pickTarget(playerPosition);
    }
    if(playerPosition){
      const last=trail.at(-1);
      if(!last||Math.hypot(last.x-playerPosition.x,last.z-playerPosition.z)>.8){
        trail.push({x:playerPosition.x,z:playerPosition.z});
        if(trail.length>80)trail.shift();
      }
      const distance=Math.hypot(playerPosition.x-state.x,playerPosition.z-state.z);
      if(distance>4){
        while(trail.length>1&&Math.hypot(trail[0].x-state.x,trail[0].z-state.z)<1.4)trail.shift();
        state.targetX=trail[0].x;state.targetZ=trail[0].z;
        state.mode='player';
      }else if(distance<2){
        trail.length=0;
      }
    }
    const previousX = state.x, previousZ = state.z;

    if (state.mode === 'rest') {
      state.paused -= step;
    } else {
      const heading = chooseHeading();
      if (heading === null) {
        state.mode = 'rest';
        state.paused = .45;
        targetTimer = .45;
      } else {
        const turn = Math.atan2(Math.sin(heading - state.heading), Math.cos(heading - state.heading));
        state.heading += turn * Math.min(1, step * 4.4);
        const speed = state.mode === 'player' ? (trail.length>7?7.8:5.4) : 2.3;
        const nx = state.x + Math.sin(state.heading) * speed * step;
        const nz = state.z + Math.cos(state.heading) * speed * step;
        if (safePoint(nx, nz)) {
          state.x = nx;
          state.z = nz;
          walkPhase += step * (state.mode === 'player' ? 11 : 8.5);
        }
      }
    }

    if (Math.hypot(state.x - previousX, state.z - previousZ) > .002) stuckFor = 0;
    else stuckFor += step;
    if (stuckFor >= 3) {
      // Re-route from the current paws after a sustained stall; never relocate.
      pickTarget(playerPosition);
      stuckFor = 0;
    }

    const floor = ground(state.x, state.z);
    group.position.set(state.x, floor, state.z);
    group.rotation.y += Math.atan2(Math.sin(state.heading - group.rotation.y), Math.cos(state.heading - group.rotation.y)) * Math.min(1, step * 7);
    const running = state.mode !== 'rest';
    shape.position.y = running ? .012 + Math.abs(Math.sin(walkPhase * 2)) * .055 : Math.sin(elapsed * 2.3) * .008;
    for (let i = 0; i < legs.length; i++) {
      legs[i].rotation.x = running ? Math.sin(walkPhase + (i === 0 || i === 3 ? 0 : Math.PI)) * .52 : 0;
    }
    tail.rotation.x = -.24 + Math.sin(elapsed * 8 + wagPhase) * .16;
    tail.rotation.y = Math.sin(elapsed * 10 + wagPhase) * .45;
    head.rotation.x = running ? Math.sin(walkPhase * 2) * .045 : Math.sin(elapsed * 1.7) * .018;
    shadow.position.set(0, .035, 0);
  }

  function getState() {
    return { x: state.x, z: state.z, heading: state.heading, targetX: state.targetX, targetZ: state.targetZ, mode: state.mode };
  }

  return { group, update, getState };
}
