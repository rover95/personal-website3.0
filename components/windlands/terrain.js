import * as THREE from 'three';

const { lerp, clamp } = THREE.MathUtils;
const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
export const roadHalfWidth = 1.04;

// Coordinates are [east, elevation, south]. Shared endpoints form junctions.
// The bridge runs level with both banks and arches independently of the riverbed.
const landing = [2, 1.1, 41],
  fork = [-4, 4, 29],
  post = [-18, 9, 12],
  ridge = [-6, 21, -10];
const west = [7, 4, 24],
  east = [19, 4, 24],
  wood = [34, 9, 8],
  hill = [20, 21, -17];
// The cliff continues over the chamber. Only the lower walking surface is flat.
export const caveMouth = { x: -18, y: 5.8, z: -31.5 };
export const chestSpot = { x: -19.65, z: -23.65 };
export const inCave = (x, z) => Math.abs(x - caveMouth.x) < 4.15 && z >= caveMouth.z && z < -21.55;
const routes = [
  [landing, [1, 2.5, 36], fork],
  [fork, [-13, 5, 26], [-23, 6, 21], [-20, 8, 16], post],
  [post, [-25, 9, 13], [-31, 9, 11]],
  [
    [-31, 9, 11],
    [-38, 9, 10],
    [-42, 9, 4],
    [-43, 9, -7],
    [-41, 10, -16],
    [-36, 7.5, -24],
    [-31, 5, -31],
    [-25, 5.6, -35],
    [-19, 5.8, -36],
    [-17, 5.8, -33],
    [-17, 5.8, caveMouth.z],
  ],
  [post, [-10, 11, 9], [-5, 12, 5], [-10, 14, 2.6], [-19, 15.5, 1.5], [-22, 16.7, -0.7], [-19, 18, -3.2], ridge],
  [
    ridge,
    [-5, 24, -16],
    [-10, 28, -20],
    [-15, 31, -18],
    [-15, 32, -14],
    [-16, 32, -11.6],
    [-18.35, 32, -13.05],
    [-20, 32, -14],
  ],
  [ridge, [1, 21, -15], [9, 21, -18], hill],
  [fork, [2, 4, 28], west],
  [west, east],
  [east, [26, 5, 17], wood],
  [wood, [41, 9, 6]],
  [wood, [33, 12, 0], [31, 15, -9], [28, 19, -16], hill],
  [east, [25, 5, 27], [34, 6, 31], [41, 7, 31], [44, 7, 29]],
];

export const paths = [];
const segments = [],
  cells = new Map(),
  nodes = new Map();
function node(point) {
  const key = point.toArray().join('/');
  if (!nodes.has(key)) nodes.set(key, { point, edges: [] });
  return nodes.get(key);
}
const cellId = (x, z) => Math.floor(x / 5) * 1000 + Math.floor(z / 5);
for (const route of routes) {
  const curve = new THREE.CatmullRomCurve3(route.map((p) => new THREE.Vector3(...p)));
  const path = curve.getSpacedPoints(Math.ceil(curve.getLength()));
  path[path.length - 1].set(...route.at(-1));
  if (route[0] !== west) paths.push(path);
  for (let i = 1; i < path.length; i++) {
    const a = node(path[i - 1]),
      b = node(path[i]),
      length = a.point.distanceTo(b.point);
    const dx = b.point.x - a.point.x,
      dz = b.point.z - a.point.z;
    const segment = { a, b, dx, dz, denom: dx * dx + dz * dz };
    segments.push(segment);
    a.edges.push({ to: b, length });
    b.edges.push({ to: a, length });
    for (let x = Math.floor((a.point.x - 6) / 5); x <= Math.floor((a.point.x + 6) / 5); x++) {
      for (let z = Math.floor((a.point.z - 6) / 5); z <= Math.floor((a.point.z + 6) / 5); z++) {
        const id = x * 1000 + z;
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(segment);
      }
    }
  }
}

function nearest(x, z, global = false) {
  let distance = Infinity,
    height = 0,
    junction;
  for (const s of global ? segments : cells.get(cellId(x, z)) || []) {
    const a = s.a.point,
      b = s.b.point;
    const t = clamp(((x - a.x) * s.dx + (z - a.z) * s.dz) / s.denom, 0, 1);
    const d = (x - a.x - t * s.dx) ** 2 + (z - a.z - t * s.dz) ** 2;
    if (d < distance) {
      distance = d;
      height = lerp(a.y, b.y, t);
      junction = t < 0.5 ? s.a : s.b;
    }
  }
  return { distance: Math.sqrt(distance), height, junction };
}
export function roadDistance(x, z) {
  return nearest(x, z).distance;
}

// Time-independent grading keeps the mesh, vegetation, dog and walking surface in sync.
export function creek(z) {
  const t = clamp(z / 24, 0, 1);
  const x = 10 + 3 * smooth(4, 22, z) - 2.2 * Math.sin(2 * Math.PI * t) - 3 * Math.sin(Math.max(0, z - 24) * 0.19);
  const width = 2.15 + 3.8 * (1 - smooth(0, 11, Math.abs(z - 5))) + 0.65 * Math.sin(z * 0.32);
  const y = 6.6 - 3.95 * smooth(4, 23, z) - 2.7 * smooth(23, 51, z);
  return { x, y, width };
}
export const bridgeHeight = (x) => 4 + 0.94 * Math.sin(Math.PI * clamp((x - 7) / 12, 0, 1));
export const onBridge = (x, z) => x > 7 && x < 19 && Math.abs(z - 24) < 1.45;
export const onPier = (x, z) => Math.abs(x - 2) < 1.7 && z >= 41 && z < 51.5;

const terraces = [
  // centre, radii, elevation, feather
  [-18, -8, 37, 25, 10, 0.36],
  [-36, 4, 19, 17, 9, 0.4],
  [-53, -15, 17, 13, 12, 0.36],
  [-13, -12, 22, 16, 16, 0.24],
  [-15, -17, 20, 13, 21, 0.29],
  [-20, -16, 15, 11.5, 32, 0.27],
  [10, -18, 24, 16, 20.5, 0.36],
  [20, -22, 12, 11, 21, 0.28],
  [48, -24, 13, 10, 13, 0.38],
  [40, -4, 23, 16, 9, 0.37],
  [46, 23, 16, 13, 7, 0.3],
  [-40, 27, 13, 9, 6, 0.34],
];
export const sites = [
  [-32, 6, 9, 7],
  [43, 1, 9, 7.5],
  [45, 24, 7, 7.6],
  [20, -23, 21, 6],
  [-20, -14, 32, 5.8],
];
export function ground(x, z) {
  const a = Math.atan2(z / 53, x / 76);
  const r =
    Math.hypot(x / 76, z / 53) /
    (1 + 0.061 * Math.sin(5 * a + 1) + 0.035 * Math.sin(9 * a - 0.2) + 0.02 * Math.cos(14 * a));
  const bay = 1 - smooth(0, 32, Math.abs(x + 12));
  const shore = (1 - r) * 52 - 18 * bay * smooth(10, 36, z);
  if (shore < -5) return Math.max(-14, shore * 0.58);
  const wave = Math.sin(x * 0.32 + z * 0.18) + Math.cos(x * 0.12 - z * 0.42) + 0.36 * Math.sin(x * 1.31 + z * 0.7);
  let y = 4.6 + wave * 0.6 + Math.sin(z * 0.23 - x * 0.19);
  for (const [cx, cz, rx, rz, h, edge] of terraces) {
    if (Math.abs(x - cx) > rx * 1.5 || Math.abs(z - cz) > rz * 1.5) continue;
    const d = Math.hypot((x - cx) / rx, (z - cz) / rz) + wave * 0.049;
    y = Math.max(y, (h + 0.32 * wave) * (1 - smooth(1 - edge, 1 + edge * 0.35, d)));
  }
  const cliff = smooth(0.02, 0.44, Math.cos(a * 6) + 0.45 * Math.sin(a * 3)) * smooth(15, 37, Math.abs(x));
  y = lerp(shore * 0.38, y, smooth(0, 12 - cliff * 9, shore));
  for (const [cx, cz, h, size] of sites) {
    if (Math.abs(x - cx) < size + 5 && Math.abs(z - cz) < size + 5)
      y = lerp(h, y, smooth(size, size + 4, Math.hypot(x - cx, z - cz)));
  }
  const road = nearest(x, z);
  if (road.distance < 4.5) y = lerp(road.height, y, smooth(1.35, road.height > 24 ? 3.5 : 4.5, road.distance));
  if (z > -4 && z < 60 && x > -5 && x < 28) {
    const stream = creek(z),
      offset = Math.abs(x - stream.x) - stream.width;
    const bank = stream.y - 1.4 + 1.4 * smooth(-1.5, 0.05, offset) + Math.max(0, offset) * 0.78;
    const weight = smooth(-3.4, -0.7, z) * (1 - smooth(54, 60, z));
    const eroded = lerp(bank, Math.max(y, stream.y + 0.3), smooth(0.5, 3.6, offset));
    y = lerp(y, eroded, weight * (1 - smooth(3.7, 5, offset)));
  }
  if (z > -37 && z < -30) {
    const porch =
      (1 - smooth(5, 7, Math.abs(x - caveMouth.x))) * smooth(-37, -33, z) * (1 - smooth(-31.5, -30, z));
    y = lerp(y, caveMouth.y, porch);
  }
  return y;
}
export function terrainSlope(x, z) {
  return Math.hypot(ground(x + 0.25, z) - ground(x - 0.25, z), ground(x, z + 0.25) - ground(x, z - 0.25)) / 0.5;
}
export function walkingHeight(x, z) {
  if (inCave(x, z)) return caveMouth.y;
  if (onPier(x, z)) return 1.1;
  if (onBridge(x, z)) return bridgeHeight(x);
  const h = ground(x, z),
    d = Math.hypot(x + 20, z + 14);
  return h + (d < 0.88 ? 1.26 : d < 1.55 ? 1.14 : d < 2.78 ? 0.96 : d < 3.4 ? 0.71 : d < 3.8 ? 0.42 : 0);
}
export function canWalk(fromX, fromZ, x, z, airborne = false, feetHeight = 0) {
  if (inCave(x, z) !== inCave(fromX, fromZ) && Math.min(z, fromZ) >= caveMouth.z) return false;
  if (Math.abs(x - caveMouth.x) >= 4.15 && Math.abs(x - caveMouth.x) < 6.5 && z >= -32.4 && z < -27) return false;
  if (Math.abs(x - chestSpot.x) < 1.77 && z > chestSpot.z - 1.21 && z < -21.55) return false;
  const target = walkingHeight(x, z);
  if (target < 0.32) return false;
  if (z > -0.7 && z < 56 && !onBridge(x, z)) {
    const s = creek(z);
    if (Math.abs(x - s.x) < s.width) return false;
  }
  const floor = walkingHeight(fromX, fromZ),
    distance = Math.hypot(x - fromX, z - fromZ);
  if (distance < 1e-6) return true;
  if (airborne) return target <= feetHeight + 0.16;
  if (Math.hypot(x + 20, z + 14) < 4.05 && Math.abs(target - floor) < 0.46) return true;
  if (roadDistance(x, z) < 1.12 && Math.abs(target - floor) < 0.4) return true;
  return Math.abs(target - floor) < distance * 0.92;
}

// Dijkstra on the actual path samples, including the bridge and both mountain approaches.
export function routeTo(start, end) {
  if (inCave(end.x, end.z)) {
    if (inCave(start.x, start.z)) return [end];
    return [...routeTo(start, { x: -17, z: -31.75 }), end];
  }
  if (inCave(start.x, start.z)) {
    const exit = { x: -17, z: -31.75 };
    const detour = start.z > -25.25 ? [{ x: start.x, z: -25.5 }] : [];
    return [...detour, exit, ...routeTo(exit, end)];
  }
  if (Math.hypot(start.x - end.x, start.z - end.z) < 5) return [end];
  const first = nearest(start.x, start.z, true).junction,
    last = nearest(end.x, end.z, true).junction;
  const open = new Set([first]),
    cost = new Map([[first, 0]]),
    prev = new Map();
  while (open.size) {
    let best;
    for (const n of open) if (!best || cost.get(n) < cost.get(best)) best = n;
    if (best === last) break;
    open.delete(best);
    for (const { to, length } of best.edges) {
      const sum = cost.get(best) + length;
      if (sum >= (cost.get(to) ?? Infinity)) continue;
      cost.set(to, sum);
      prev.set(to, best);
      open.add(to);
    }
  }
  const path = [end];
  for (let n = last; n; n = prev.get(n)) path.push(n.point);
  return path.reverse();
}
