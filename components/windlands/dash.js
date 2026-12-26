import { canWalk } from './terrain.js';

export function turnTowards(group, heading, dt, rate = 15) {
  const delta = heading - group.rotation.y;
  group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * rate));
}

// Choose a clear stretch away from the tap. Probe the whole run, not just the end:
// a bank on the other side of the creek can also be a perfectly valid endpoint.
export function createDash(position, obstacles, distance, speed, clearance) {
  let remaining = 0,
    heading = 0;

  function safe(x, z, nx, nz) {
    return (
      canWalk(x, z, nx, nz) && obstacles.every((o) => (nx - o.x) ** 2 + (nz - o.z) ** 2 >= (o.r + clearance) ** 2)
    );
  }

  function start(away, limit = distance) {
    let best = 0;
    remaining = 0;
    for (let i = 0; i < 24; i++) {
      const offset = (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI) / 12;
      const weight = 0.66 + 0.34 * Math.cos(offset);
      if (limit * weight <= best) break;
      const angle = away + offset;
      const dx = Math.sin(angle),
        dz = Math.cos(angle);
      let { x, z } = position,
        length = 0;
      while (length < limit) {
        const step = Math.min(0.22, limit - length);
        const nx = x + dx * step,
          nz = z + dz * step;
        if (!safe(x, z, nx, nz)) break;
        x = nx;
        z = nz;
        length += step;
      }
      if (length * weight > best) {
        best = length * weight;
        remaining = length;
        heading = angle;
      }
    }
  }

  function step(dt) {
    if (!remaining || dt <= 0) return 0;
    const length = Math.min(remaining, dt * speed * Math.min(1, 0.32 + remaining * 0.62));
    const nx = position.x + Math.sin(heading) * length,
      nz = position.z + Math.cos(heading) * length;
    if (!safe(position.x, position.z, nx, nz)) {
      remaining = 0;
      return 0;
    }
    position.x = nx;
    position.z = nz;
    remaining -= length;
    return length / dt;
  }

  return {
    start,
    step,
    stop() {
      remaining = 0;
    },
    get active() {
      return remaining > 0;
    },
    get heading() {
      return heading;
    },
  };
}
