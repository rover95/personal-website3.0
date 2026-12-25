/**
 * Stonework and small magical landmarks for the Windlands island.
 * The terrain, construction helpers and palette are supplied by main.js so
 * this module can stay independent from the scene bootstrapping code.
 */
export function createLandmarks({ THREE, world, ground, mesh, mat, palette, obstacles, random, roadDistance = () => Infinity }) {
  const rand = (min = 0, max = 1) => random(min, max);
  const summit = new THREE.Vector3(-20, ground(-20, -14), -14);
  const stone = palette.stone;
  const paleStone = palette.stoneLight || mat(0xb8c6b4);
  const moss = mat(0x657e5a);
  const runeMaterial = mat(0x8ddbd3, {
    emissive: new THREE.Color(0x45bdb8),
    emissiveIntensity: 0.12,
  });
  const crystalMaterial = mat(0x82d7d3, {
    emissive: new THREE.Color(0x31b9bd),
    emissiveIntensity: 0.14,
  });
  const crystalLightMaterial = mat(0xb8eee3, {
    emissive: new THREE.Color(0x68d9cd),
    emissiveIntensity: 0.18,
  });
  const liveMaterials = [runeMaterial, crystalMaterial, crystalLightMaterial];
  const lights = [];
  const bobbing = [];

  function addMesh(geometry, material, x, y, z, parent = world) {
    const object = mesh(geometry, material, x, y, z, parent);
    return object;
  }

  function addRuneArc(parent, cx, cy, cz, radius, start, end, material = runeMaterial, segments = 28) {
    const points = [];
    for (let i = 0; i <= segments; i++) {
      const angle = start + (end - start) * i / segments;
      points.push(new THREE.Vector3(cx + Math.cos(angle) * radius, cy, cz + Math.sin(angle) * radius));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const line = addMesh(new THREE.TubeGeometry(curve, segments, 0.027, 5, false), material, 0, 0, 0, parent);
    line.castShadow = false;
    line.receiveShadow = false;
    return line;
  }

  // A low, broad altar anchors the crown of the mountain without obscuring
  // the island silhouette. The upper ring is etched with abstract, nonverbal marks.
  const altar = new THREE.Group();
  altar.position.set(summit.x, summit.y, summit.z);
  world.add(altar);
  const foot = addMesh(new THREE.CylinderGeometry(3.5, 3.8, 0.42, 12), stone, 0, 0.21, 0, altar);
  foot.rotation.y = 0.12;
  const lowerCourse = addMesh(new THREE.CylinderGeometry(3.15, 3.4, 0.32, 12), paleStone, 0, 0.55, 0, altar);
  lowerCourse.rotation.y = -0.08;
  addMesh(new THREE.CylinderGeometry(2.62, 2.78, 0.25, 12), stone, 0, 0.835, 0, altar);
  addMesh(new THREE.CylinderGeometry(1.35, 1.55, 0.18, 12), paleStone, 0, 1.05, 0, altar);
  addMesh(new THREE.CylinderGeometry(0.72, 0.88, 0.12, 12), moss, 0, 1.20, 0, altar);

  // Concentric broken arcs and short radial cuts suggest an old celestial dial.
  addRuneArc(altar, 0, 0.973, 0, 2.1, 0.12, Math.PI * 1.65);
  addRuneArc(altar, 0, 0.974, 0, 1.76, Math.PI * 0.92, Math.PI * 2.03);
  addRuneArc(altar, 0, 1.145, 0, 1.08, 0.32, Math.PI * 1.78, runeMaterial, 24);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + 0.17;
    const inner = 2.28, outer = i % 2 ? 2.48 : 2.72;
    const mark = addMesh(new THREE.BoxGeometry(0.045, 0.035, outer - inner), runeMaterial,
      Math.cos(angle) * (inner + outer) / 2, 0.982, Math.sin(angle) * (inner + outer) / 2, altar);
    mark.rotation.y = -angle;
    mark.castShadow = false;
  }

  // Twelve weathered standing stones, with paired lintels around the crown.
  const ringRadius = 4.0;
  const pillarCount = 12;
  const pillarY = 0.2;
  for (let i = 0; i < pillarCount; i++) {
    const angle = i * Math.PI * 2 / pillarCount + Math.PI / 12;
    const x = Math.cos(angle) * ringRadius;
    const z = Math.sin(angle) * ringRadius;
    const height = rand(2.75, 3.25);
    const width = rand(0.47, 0.61);
    const pillar = addMesh(new THREE.CylinderGeometry(width * 0.8, width, height, 7, 1), i % 3 ? stone : paleStone,
      x, pillarY + height / 2, z, altar);
    pillar.rotation.set(rand(-0.06, 0.06), rand(-0.2, 0.2), rand(-0.055, 0.055));
    const crown = addMesh(new THREE.DodecahedronGeometry(width * 0.87, 0), i % 3 ? paleStone : stone,
      x + rand(-0.08, 0.08), pillarY + height + 0.03, z + rand(-0.08, 0.08), altar);
    crown.scale.set(1.08, 0.42, 0.94);
    crown.rotation.y = angle;
    // A little moss on the sheltered foot of every few uprights.
    if (i % 3 === 1) {
      const patch = addMesh(new THREE.DodecahedronGeometry(width * 0.72, 0), moss,
        x + Math.cos(angle + 1.3) * 0.32, 0.37, z + Math.sin(angle + 1.3) * 0.32, altar);
      patch.scale.set(1.5, 0.24, 1.05);
      patch.rotation.y = angle;
    }
    // Keep the obstruction discs outside the altar's walkable center.
    obstacles.push({ x: summit.x + x, z: summit.z + z, r: width * 0.78 });
  }
  for (let i = 0; i < pillarCount; i++) {
    const angleA = i * Math.PI * 2 / pillarCount + Math.PI / 12;
    const angleB = (i + 1) * Math.PI * 2 / pillarCount + Math.PI / 12;
    const midpoint = (angleA + angleB) / 2;
    const length = 2 * ringRadius * Math.sin(Math.PI / pillarCount) + 0.18;
    const beam = addMesh(new THREE.BoxGeometry(length, 0.43, 0.78), i % 3 ? stone : paleStone,
      Math.cos(midpoint) * ringRadius, 3.38, Math.sin(midpoint) * ringRadius, altar);
    // BoxGeometry's long axis is local X; this yaw follows the ring tangent.
    beam.rotation.y = -midpoint - Math.PI / 2;
    beam.rotation.z = rand(-0.025, 0.025);
  }

  // Broken stones and an old, half-buried lintel add age at the outer edge.
  for (const [x, z, length, rotation] of [
    [-5.8, 0.5, 1.65, -0.85],
    [4.9, -1.7, 1.4, 0.52],
    [0.8, 5.5, 1.8, 1.2],
  ]) {
    const y = ground(summit.x + x, summit.z + z);
    if (y < 1 || roadDistance(summit.x+x,summit.z+z)<1.6) continue;
    const fallen = addMesh(new THREE.BoxGeometry(length, 0.52, 0.68), stone,
      summit.x + x, y + 0.22, summit.z + z);
    fallen.rotation.set(rand(-0.08, 0.08), rotation, rand(-0.08, 0.08));
    obstacles.push({ x: summit.x + x, z: summit.z + z, r: 0.72 });
  }

  // Three modest crystal clearings use the supplied height function so their
  // bases sit on the terrain and stay out of the surrounding water.
  const crystalSites = [
    { x: 4, z: -25, seed: 2 },
    { x: -38, z: 15, seed: 1 },
    { x: -36, z: -9, seed: 3 },
  ];
  crystalSites.forEach((site, siteIndex) => {
    const baseY = ground(site.x, site.z);
    if (baseY < 1.1) return;
    const clearing = new THREE.Group();
    clearing.position.set(site.x, baseY, site.z);
    world.add(clearing);
    const count = 3 + site.seed;
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count + rand(-0.2, 0.2);
      const distance = i === 0 ? 0 : rand(0.55, 1.2);
      const height = rand(0.8, 1.65) * (i === 0 ? 1.1 : 1);
      const shard = addMesh(new THREE.CylinderGeometry(0, rand(0.2, 0.34), height, 5, 1),
        i % 2 ? crystalMaterial : crystalLightMaterial,
        Math.cos(angle) * distance, height / 2 + 0.03, Math.sin(angle) * distance, clearing);
      shard.rotation.set(rand(-0.18, 0.18), angle, rand(-0.18, 0.18));
      bobbing.push({ object: shard, baseY: shard.position.y, phase: rand(0, Math.PI * 2), amplitude: rand(0.025, 0.06) });
      shard.castShadow = false;
    }
    // Small weathered stones form an incomplete ring around each crystal group.
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5 + siteIndex * 0.4;
      const distance = 1.6 + rand(-0.12, 0.2);
      const rockHeight = rand(0.36, 0.62);
      if(roadDistance(site.x+Math.cos(angle)*distance,site.z+Math.sin(angle)*distance)<1.6)continue;
      const marker = addMesh(new THREE.DodecahedronGeometry(rand(0.34, 0.47), 0),
        i % 2 ? stone : paleStone,
        Math.cos(angle) * distance, rockHeight * 0.42, Math.sin(angle) * distance, clearing);
      marker.scale.set(1.15, rockHeight, 0.9);
      marker.rotation.set(rand(0.1, 0.45), angle, rand(-0.2, 0.2));
      obstacles.push({ x: site.x + Math.cos(angle) * distance, z: site.z + Math.sin(angle) * distance, r: 0.38 });
    }
    // A few tiny, broken arcs make the clearing feel deliberately arranged.
    addRuneArc(clearing, 0, 0.018, 0, 2.05, 0.2 + siteIndex, 1.35 + siteIndex, runeMaterial, 14);
    if (siteIndex < 2) {
      const light = new THREE.PointLight(0x83e4dd, 0.18, 10, 2);
      light.position.set(0, 1.25, 0);
      light.castShadow = false;
      clearing.add(light);
      lights.push({ light, base: 0.12 + (siteIndex === 0 ? 0.06 : 0) });
    }
  });

  // A quiet light at the summit only becomes apparent after dusk.
  const summitLight = new THREE.PointLight(0x96ded6, 0.22, 15, 2);
  summitLight.position.set(summit.x, summit.y + 3.5, summit.z);
  summitLight.castShadow = false;
  world.add(summitLight);
  lights.push({ light: summitLight, base: 0.16 });

  // Sparse fireflies drift over the stone circle. Their transparency follows
  // the night cycle so they never read as bright daytime decoration.
  const fireflyCount = 18;
  const fireflyState = Array.from({ length: fireflyCount }, () => ({
    angle: rand(0, Math.PI * 2),
    radius: rand(1.1, 4.2),
    height: rand(2.2, 5.2),
    speed: rand(0.08, 0.2) * (rand() > 0.5 ? 1 : -1),
    phase: rand(0, Math.PI * 2),
  }));
  const fireflyPositions = new Float32Array(fireflyCount * 3);
  const fireflyGeometry = new THREE.BufferGeometry();
  fireflyGeometry.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3));
  const fireflyMaterial = new THREE.PointsMaterial({
    color: 0xa8eee0,
    size: 2.2,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const fireflies = new THREE.Points(fireflyGeometry, fireflyMaterial);
  fireflies.frustumCulled = false;
  world.add(fireflies);

  function update(elapsed, nightFactor = 0) {
    const night = THREE.MathUtils.clamp(nightFactor, 0, 1);
    liveMaterials.forEach((material, index) => {
      material.emissiveIntensity = (index === 0 ? 0.08 : 0.1) + night * (index === 0 ? 0.6 : 0.85);
    });
    lights.forEach(({ light, base }) => { light.intensity = base + night * 5.8; });
    fireflyMaterial.opacity = 0.035 + night * 0.78;

    bobbing.forEach(({ object, baseY, phase, amplitude }) => {
      object.position.y = baseY + Math.sin(elapsed * 0.9 + phase) * amplitude;
    });
    for (let i = 0; i < fireflyCount; i++) {
      const fly = fireflyState[i];
      const angle = fly.angle + elapsed * fly.speed;
      const offset = i * 3;
      fireflyPositions[offset] = summit.x + Math.cos(angle) * fly.radius;
      fireflyPositions[offset + 1] = summit.y + fly.height + Math.sin(elapsed * 0.7 + fly.phase) * 0.32;
      fireflyPositions[offset + 2] = summit.z + Math.sin(angle) * fly.radius;
    }
    fireflyGeometry.attributes.position.needsUpdate = true;
  }

  altar.userData.place='peak';
  return { update, altar, summitPosition: summit };
}
