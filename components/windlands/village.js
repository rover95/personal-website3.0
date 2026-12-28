import * as THREE from 'three';
import { ground, bridgeHeight } from './terrain.js';

export const places = {
  house: { roof: 9.9, label: '关于我', name: '山野小屋', x: -32, z: 6, action: '关于我', url: '/about' },
  gallery: {
    roof: 7.95,
    label: '摄影展',
    name: '海边影廊',
    x: 45,
    z: 24,
    action: '走进摄影展',
    url: '/photography',
  },
  observatory: { roof: 11.65, label: '观星台', name: '山顶观星台', x: 20, z: -23, action: '看星空' },
  studio: { roof: 10, label: '项目集', name: '松林工作室', x: 43, z: 1, action: '浏览项目', url: '/projects' },
  mail: {
    roof: 3.1,
    label: '去留言',
    name: '山路信箱',
    x: -15.6,
    z: 12.95,
    action: '在 GitHub 留言 ↗',
    url: 'https://github.com/rover95/personal-website3.0/issues/new',
  },
  peak: { roof: 6.35, label: '去专注', name: '风之石环', x: -20, z: -14, action: '开始专注' },
  pier: { roof: 10, label: '回首页', name: '帆船码头', x: 2, z: 48, action: '回到首页', url: '/' },
};

// Bake the little architectural details into one coloured mesh per building.
// Keep moving parts, glass and luminous windows in independent layers.
export function builder(parent, x, y, z, yaw = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  parent.add(group);
  const vertices = [],
    colors = [],
    matrix = new THREE.Matrix4(),
    tint = new THREE.Color();
  function part(geo, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    const pos = geo.attributes.position,
      indices = geo.index;
    matrix.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
    pos.applyMatrix4(matrix);
    tint.set(c);
    for (let i = 0; i < (indices?.count ?? pos.count); i++) {
      const j = indices ? indices.getX(i) : i;
      vertices.push(pos.getX(j), pos.getY(j), pos.getZ(j));
      colors.push(tint.r, tint.g, tint.b);
    }
    geo.dispose();
  }
  const box = (c, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0) =>
    part(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  const cylinder = (c, x, y, z, r, h, bottom = r, n = 12, rz = 0) =>
    part(new THREE.CylinderGeometry(r, bottom, h, n), c, x, y, z, 0, 0, rz);
  const ball = (c, x, y, z, w, h = w, d = w) =>
    part(new THREE.DodecahedronGeometry(1, 0).scale(w, h, d), c, x, y, z);
  function triangle(c, a, b, d) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...d], 3));
    part(geo, c, 0, 0, 0);
  }
  function finish(material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const model = new THREE.Mesh(geo, material);
    model.castShadow = model.receiveShadow = true;
    group.add(model);
    return group;
  }
  return { group, box, cylinder, ball, triangle, part, finish };
}

export function createVillage({ world, mesh, obstacles }) {
  const timber = 0x74432e,
    oak = 0xbc7846,
    birch = 0xf2ba76,
    chalk = 0xffefd2,
    trim = 0x49353a;
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.88,
    name: 'wood',
  });
  const windowMat = new THREE.MeshStandardMaterial({ color: 0xffcb70, emissive: 0xff9a36 });
  const glass = new THREE.MeshStandardMaterial({
    name: 'glass',
    color: 0xb4f7ff,
    transparent: true,
    opacity: 0.18,
    roughness: 0.1,
    depthWrite: false,
  });
  const lights = [];
  const lightPools = [];
  const targets = [];
  function site(id, yaw = 0) {
    const { x, z } = places[id];
    const b = builder(world, x, id === 'pier' ? 1.1 : ground(x, z), z, yaw);
    b.group.userData.place = id;
    targets.push(b.group);
    if (id !== 'pier') obstacles.push({ x, z, r: id === 'mail' ? 0.62 : id === 'observatory' ? 3.55 : 4.45 });
    return b;
  }
  const pane = (parent, x, y, z, w, h, d, mat = windowMat) => {
    const p = mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
    p.castShadow = false;
    return p;
  };
  const glow = (parent, x, y, z, size) => {
    const light = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: halo,
        depthWrite: false,
        transparent: true,
        color: 0xffaa42,
        blending: THREE.AdditiveBlending,
      }),
    );
    light.position.set(x, y, z);
    light.scale.setScalar(size);
    parent.add(light);
    lights.push(light);
  };
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 64;
  const context = sheet.getContext('2d'),
    gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.35, '#fff5');
  gradient.addColorStop(1, '#fff0');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  const halo = new THREE.CanvasTexture(sheet);
  function steps(b, width, front) {
    for (let i = 0; i < 4; i++)
      b.box(i % 2 ? birch : oak, 0, 0.64 - i * 0.19, front + 0.34 * i, width, 0.22, 0.46);
  }
  function deck(b, w, d) {
    b.box(0x897365, 0, -0.22, 0, w - 1, 1.5, d - 1);
    b.box(timber, 0, 0.55, 0, w, 0.25, d);
    for (let i = 0; i < 24; i++)
      b.box(i % 3 ? oak : birch, w * ((i + 0.5) / 24 - 0.5), 0.71, 0, w / 24 - 0.025, 0.13, d);
    steps(b, 2.8, d / 2 + 0.1);
  }
  function gable(b, w, d, eaves, rise, roof, front) {
    const half = w / 2,
      length = Math.hypot(half, rise),
      angle = Math.atan2(rise, half);
    for (const side of [-1, 1]) {
      b.triangle(
        front,
        [-half, eaves, side * (d / 2 - 0.5)],
        [half, eaves, side * (d / 2 - 0.5)],
        [0, eaves + rise, side * (d / 2 - 0.5)],
      );
      b.box(roof, (side * w) / 4, eaves + rise / 2, 0, length + 0.4, 0.36, d, -side * angle);
      b.box(trim, (side * w) / 4, eaves + rise / 2, d / 2, length + 0.48, 0.43, 0.28, -side * angle);
      for (let j = 1; j < 13; j++)
        b.box(
          roof,
          (side * w) / 4,
          eaves + rise / 2 + 0.2,
          d * (j / 13 - 0.5),
          length + 0.34,
          0.08,
          0.08,
          -side * angle,
        );
    }
    b.box(roof, 0, eaves + rise + 0.11, 0, 0.36, 0.35, d + 0.15);
  }
  const home = site('house', 0.36);
  {
    const b = home;
    deck(b, 11.4, 8.4);
    b.box(0xf2c286, 0, 2.65, 0, 8.2, 3.8, 6.4);
    gable(b, 9.8, 7.45, 4.43, 3.3, 0xc83720, 0xedac65);
    for (const side of [-1, 1]) {
      for (const x of [1.04, 4.06]) b.box(timber, side * x, 2.66, 3.24, 0.24, 3.86, 0.24);
      for (const z of [-2, 0, 2]) {
        b.box(trim, side * 4.13, 2.8, z, 0.12, 1.96, 1.35);
        pane(b.group, side * 4.22, 2.8, z, 0.08, 1.6, 1.1);
        b.box(timber, side * 4.29, 2.8, z, 0.11, 1.7, 0.09);
      }
      const x = side * 2.55;
      b.box(timber, x, 2.72, 3.28, 1.94, 2.03, 0.24);
      pane(b.group, x, 2.72, 3.43, 1.58, 1.69, 0.1);
      b.box(timber, x, 2.72, 3.51, 0.11, 1.85, 0.12);
      b.box(timber, x, 2.72, 3.51, 1.82, 0.11, 0.12);
      b.box(oak, x, 1.53, 3.59, 2.15, 0.46, 0.55);
      for (let i = -2; i <= 2; i++) b.ball(i % 2 ? 0xdb4a47 : 0x629738, x + i * 0.39, 1.86, 3.58, 0.24);
      glow(b.group, x, 2.7, 3.72, 5);
      for (let j = 0; j < 5; j++) b.box(timber, side * 5.5, 1.38, j * 2 - 4, 0.15, 1.3, 0.15);
      b.box(oak, side * 5.5, 2, 0, 0.25, 0.2, 8.28);
    }
    b.box(timber, 0, 2.13, 3.25, 1.64, 2.8, 0.26);
    b.ball(0xffc049, 0.56, 2.14, 3.42, 0.11);
    b.box(trim, 0, 4.51, 3.26, 8.67, 0.26, 0.28);
    b.box(trim, 0, 5.65, 3.29, 1.55, 1.68, 0.2);
    pane(b.group, 0, 5.65, 3.42, 1.22, 1.37, 0.09);
    b.box(timber, 0, 5.65, 3.5, 0.12, 1.44, 0.16);
    b.box(0xa15f48, -2.66, 6.53, -1, 1.07, 4.1, 1.05);
    b.box(chalk, -2.66, 8.51, -1, 1.26, 0.43, 1.28);
    b.finish(material);
  }

  // The studio and gallery share joinery, with a timber gable and a white cantilever.
  for (const id of ['studio', 'gallery']) {
    const studio = id === 'studio',
      b = site(id, studio ? -0.45 : -0.55);
    const shell = studio ? 0x593e32 : chalk;
    deck(b, 12, 8.6);
    b.box(shell, 0, 2.9, -3.1, 10, 4.28, 0.32);
    b.box(shell, 4.86, 2.9, 0, 0.3, 4.28, 6.4);
    b.box(shell, -4.86, 2.9, -1, 0.29, 4.28, 4.3);
    if (studio) gable(b, 11.5, 7.4, 4.96, 2.86, 0x324151, timber);
    else {
      b.box(chalk, 0, 5.12, 0, 11.7, 0.54, 7.7);
      b.box(0xe4d2b4, -1, 5.49, -0.6, 8.9, 0.25, 6.2);
      b.box(chalk, -1, 5.76, -3.45, 9.3, 0.44, 0.3);
      b.box(chalk, 3.45, 5.76, -0.4, 0.3, 0.44, 6.2);
      b.box(chalk, 2.74, 2.86, 3.02, 4.54, 4.26, 0.46);
    }
    pane(b.group, -4.85, 2.88, 2.1, 0.06, 4, 2.2, glass);
    pane(b.group, 0, 2.88, 3.13, 9.7, 4, 0.08, glass);
    pane(b.group, 0, 4.86, 0, 9, 0.11, 5);
    for (const x of [-4.83, -2.42, 0, 2.42, 4.83]) b.box(trim, x, 2.9, 3.2, 0.16, 4.3, 0.19);
    for (let j = -1; j <= 1; j++) {
      const x = j * 2.84;
      b.box(trim, x, 3.05, -2.85, 2.41, 1.85, 0.2);
      b.box([0x659db3, 0x56658d, 0xe57e54][j + 1], x, 3.05, -2.7, 2.15, 1.6, 0.15);
      b.ball(birch, x + 0.35, 3.38, -2.58, 0.28, 0.28, 0.05);
      b.triangle(0x345b58, [x - 1, 2.3, -2.54], [x + 0.18, 3.4, -2.54], [x + 1, 2.3, -2.54]);
      pane(b.group, x, 4.38, 0.3, 0.67, 0.36, 0.67);
      b.box(trim, x, 4.73, 0.3, 0.06, 0.52, 0.06);
      glow(b.group, x, 3, 2.98, 6);
    }
    b.box(oak, -1, 1.61, 0.25, 4.7, 0.26, 1.42);
    for (const x of [-3, 1]) b.box(timber, x, 1.12, 0.25, 0.26, 1.23, 1.2);
    if (studio) {
      b.box(trim, -1.5, 2.52, -0.12, 2.06, 1.32, 0.22);
      b.box(0x8dd8e7, -1.5, 2.52, 0.03, 1.88, 1.16, 0.08);
      for (let j = 0; j < 8; j++) b.box(j % 2 ? oak : timber, 4.15, 1.14 + j * 0.46, 0, 0.98, 0.15, 5);
    }
    b.cylinder(timber, -4, 1.29, 2, 0.59, 1, 0.39);
    b.ball(0x48924f, -4, 2.28, 2, 0.74, 1.1, 0.74);
    b.finish(material);
  }
  {
    const b = site('observatory', -0.28);
    b.cylinder(chalk, 0, 0.32, 0, 4.85, 0.84, 5, 32);
    b.cylinder(0xffddaa, 0, 3, 0, 3.43, 5, 3.62, 24);
    b.cylinder(chalk, 0, 5.33, 0, 3.88, 0.54, 3.77, 32);
    b.cylinder(0x315567, 0, 5.78, 0, 3.57, 0.4, 3.63, 32);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        x = Math.sin(a),
        z = Math.cos(a);
      b.box(i === 0 ? timber : trim, x * 3.54, 2.88, z * 3.54, 1, i === 0 ? 3.9 : 2.17, 0.26, 0, a);
      if (i !== 0) pane(b.group, x * 3.68, 2.9, z * 3.68, 0.66, 1.65, 0.12).rotation.y = a;
    }
    for (let i = 0; i < 16; i++) {
      const geo = new THREE.SphereGeometry(3.52, 3, 9, (i * Math.PI) / 8, Math.PI / 8 - 0.016, 0, Math.PI / 2);
      b.part(geo, i % 2 ? 0x5ca5b6 : 0x76bbcc, 0, 5.86, 0);
    }
    b.cylinder(0x425a68, 3, 8.87, 0.91, 0.62, 5.23, 0.85, 16, -0.91);
    b.cylinder(chalk, 4.99, 10.41, 0.91, 0.81, 0.63, 0.82, 16, -0.91);
    b.cylinder(0x193958, 5.27, 10.63, 0.91, 0.61, 0.08, 0.61, 16, -0.91);
    steps(b, 2.65, 4.7);
    b.finish(material);
    glow(b.group, 0, 2.7, 3.74, 5);
  }
  {
    const b = site('mail', -0.36);
    b.box(timber, 0, 1, 0, 0.27, 2.2, 0.29);
    b.box(0xd3251c, 0, 2.32, 0, 1.47, 1.03, 1.2);
    b.box(0xfa4b28, 0, 2.92, 0, 1.75, 0.19, 1.41);
    b.box(trim, 0, 2.48, 0.62, 0.86, 0.15, 0.06);
    b.box(chalk, 0, 2.17, 0.62, 0.64, 0.25, 0.07);
    b.finish(material);
  }

  const bridge = builder(world, 13, 0, 24);
  for (let j = 0; j < 24; j++) {
    const x = j * 0.5 - 5.75,
      y = bridgeHeight(13 + x);
    const angle = Math.atan2(bridgeHeight(13 + x + 0.25) - bridgeHeight(13 + x - 0.25), 0.5);
    bridge.box(j % 3 ? oak : birch, x, y - 0.14, 0, 0.49, 0.29, 3.35, angle);
    for (const s of [-1, 1]) {
      bridge.box(timber, x, y - 0.46, s * 1.29, 0.56, 0.42, 0.37, angle);
      bridge.box(oak, x, y + 1.1, s * 1.48, 0.58, 0.16, 0.19, angle);
      if (j % 4 === 0 || j === 23) bridge.box(timber, x, y + 0.32, s * 1.48, 0.19, 1.86, 0.19);
    }
  }
  bridge.finish(material);
  const pier = site('pier');
  for (let i = 0; i < 21; i++) {
    pier.box(i % 2 ? birch : oak, 0, -0.13, i * 0.5 - 6.75, 3.6, 0.26, 0.48);
    if (i % 5 === 0)
      for (const side of [-1, 1]) {
        pier.cylinder(timber, side * 1.64, -1.6, i * 0.5 - 6.75, 0.2, 4);
        pier.cylinder(chalk, side * 1.64, 0.18, i * 0.5 - 6.75, 0.23, 0.28);
      }
  }
  pier.finish(material);
  const skiff = builder(world, -4, 0, 53, 0.29);
  skiff.group.userData.place = 'pier';
  targets.push(skiff.group);
  skiff.part(new THREE.CylinderGeometry(1, 0.68, 1.34, 12).scale(4.52, 1, 1.43), chalk, 0, 0.34, 0);
  skiff.part(new THREE.CylinderGeometry(1, 1, 0.12, 12).scale(4.53, 1, 1.43), timber, 0, 1, 0);
  skiff.part(new THREE.CylinderGeometry(1, 1, 0.12, 12).scale(4.19, 1, 1.24), birch, 0, 1.08, 0);
  skiff.cylinder(timber, 0, 5.63, 0, 0.09, 9.3, 0.16);
  skiff.box(oak, 0, 2, 0, 7.2, 0.14, 0.14);
  skiff.triangle(0xfff6d6, [-3.56, 2.1, 0], [-0.21, 2.1, 0], [-0.21, 9.89, 0]);
  skiff.triangle(chalk, [0.18, 2.1, 0], [3.4, 2.1, 0], [0.18, 8.46, 0]);
  skiff.triangle(0xe3532b, [0, 10.3, 0], [1.65, 9.91, 0], [0, 9.53, 0]);
  const boat = skiff.finish(material);

  const smoke = [];
  const vapor = new THREE.MeshBasicMaterial({
    color: 0xfff4db,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  for (let j = 0; j < 7; j++) {
    const puff = mesh(new THREE.IcosahedronGeometry(1, 0), vapor, 0, 0, 0, home.group);
    puff.castShadow = false;
    smoke.push(puff);
  }
  const fence = builder(world, 0, 0, 0);
  for (const [cx, cz] of [
    [-43, 17],
    [-49, -6],
    [48, 30],
    [24, -27],
  ]) {
    for (let i = 0; i < 6; i++) {
      const x = cx + i * 1.62,
        z = cz - 0.55 * i,
        y = ground(x, z);
      fence.box(timber, x, y + 0.55, z, 0.16, 1.56, 0.16);
      if (i < 5) {
        const dy = ground(x + 1.62, z - 0.55) - y;
        for (const h of [0.42, 1.07])
          fence.box(
            oak,
            x + 0.81,
            y + h + dy / 2,
            z - 0.275,
            Math.hypot(1.71, dy),
            0.14,
            0.13,
            Math.atan2(dy, 1.71),
            0.33,
          );
      }
    }
  }
  // Small amber path lights mark the forks after sunset.
  for (const [x, z] of [
    [-26, 11],
    [-19, 15],
    [-11, 6],
    [-16, 0],
    [-10, -6],
    [5, -14],
    [26, -15],
    [35, 4],
    [20, 26],
    [40, 29],
    [6, 26],
    [-6, 30],
    [3.6, 37],
  ]) {
    const y = ground(x, z);
    lightPools.push([x, z, 3.85]);
    fence.cylinder(timber, x, y + 0.59, z, 0.078, 1.46, 0.13, 6);
    fence.cylinder(trim, x, y + 1.82, z, 0.037, 0.34, 0.36, 6);
    pane(world, x, y + 1.46, z, 0.37, 0.49, 0.37);
    glow(world, x, y + 1.56, z + 0.28, 3.7);
    glow(world, x, y + 0.39, z + 0.24, 5);
  }
  fence.finish(material);
  return {
    targets,
    lightPools,
    bridge: bridge.group,
    pier: pier.group,
    update(time, night) {
      windowMat.emissiveIntensity = 0.22 + night * 4.8;
      lights.forEach((l) => {
        l.material.opacity = 0.035 + night * 0.91;
      });
      boat.position.y = 0.25 + Math.sin(time * 0.9) * 0.085;
      boat.rotation.z = Math.sin(time * 0.65) * 0.035;
      smoke.forEach((p, i) => {
        const t = (time * 0.21 + i / 7) % 1;
        p.position.set(-2.66 - t * 2 + 0.26 * Math.sin(9 * t), 8.7 + t * 6, -1);
        p.scale.setScalar(0.17 + 0.52 * Math.sin(t * Math.PI));
      });
    },
  };
}
