import type { Lens } from "./optics";

type Point = { x: number; y: number };
type Bubble = Point & { radius: number; vx: number; vy: number };
export type Pair = [Bubble, Bubble];

const random = (min: number, max: number) => min + Math.random() * (max - min);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function smooth(t: number, start: number, end: number) {
  const x = clamp((t - start) / (end - start), 0, 1);
  return x * x * (3 - 2 * x);
}

function circle(centre: Point, radius: number): Lens {
  return { x: centre.x, y: centre.y, halfWidth: radius, halfHeight: radius, radius };
}

// A bubble tapped against a wall grows inward as the other one arrives.
export function keepInView(lens: Lens, width: number, height: number) {
  lens.x = clamp(lens.x, lens.halfWidth + 2, width - lens.halfWidth - 2);
  lens.y = clamp(lens.y, lens.halfHeight + 2, height - lens.halfHeight - 2);
}

// Launch along the longer axis so the two circles have room to separate,
// even on a short landscape phone. The first pass heads across the lettering.
export function launch(width: number, height: number, outward: boolean): Pair {
  const landscape = width >= height;
  const span = Math.max(width, height);
  const short = Math.min(width, height);
  const radius = Math.min(154, short * 0.165, span * 0.122);
  const angle = (landscape ? 0 : Math.PI / 2) + random(-0.36, 0.36);
  const gap = outward ? radius * 1.7 : Math.min(span * random(0.195, 0.23), short * 0.44);
  const speed = clamp(span * 0.028, 18, 48);

  function bubble(side: number, r: number): Bubble {
    const direction = angle + random(-0.85, 0.85);
    const velocity = speed * random(0.8, 1.18) * side * (outward ? 1 : -1);
    return {
      x: width / 2 + Math.cos(angle) * gap * side,
      y: height / 2 + Math.sin(angle) * gap * side,
      radius: r,
      vx: velocity * Math.cos(direction),
      vy: velocity * Math.sin(direction),
    };
  }
  return [bubble(-1, radius), bubble(1, radius * 0.79)];
}

export function advance(bubble: Bubble, width: number, height: number, seconds: number) {
  const inset = bubble.radius + 3;
  bubble.x += bubble.vx * seconds;
  bubble.y += bubble.vy * seconds;
  if (bubble.x < inset || bubble.x > width - inset) {
    const wall = clamp(bubble.x, inset, width - inset);
    bubble.x = 2 * wall - bubble.x;
    bubble.vx *= -1;
  }
  if (bubble.y < inset || bubble.y > height - inset) {
    const wall = clamp(bubble.y, inset, height - inset);
    bubble.y = 2 * wall - bubble.y;
    bubble.vy *= -1;
  }
}

export function touching([a, b]: Pair) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= a.radius + b.radius;
}

// Stop at first contact even if a fast swipe crosses the other bubble in one event.
export function dragTo(pair: Pair, index: number, x: number, y: number, width: number, height: number) {
  const bubble = pair[index], other = pair[1 - index];
  const inset = bubble.radius + 3;
  const dx = clamp(x, inset, width - inset) - bubble.x;
  const dy = clamp(y, inset, height - inset) - bubble.y;
  const length = Math.hypot(dx, dy);
  if (!length) return false;

  const tx = other.x - bubble.x, ty = other.y - bubble.y;
  const along = (tx * dx + ty * dy) / length;
  const across = (tx * dy - ty * dx) / length;
  const radius = bubble.radius + other.radius;
  if (along > 0 && Math.abs(across) <= radius) {
    const hit = along - Math.sqrt(radius ** 2 - across ** 2);
    if (hit <= length) {
      const fraction = Math.max(0, hit / length);
      bubble.x += dx * fraction;
      bubble.y += dy * fraction;
      return true;
    }
  }
  bubble.x += dx;
  bubble.y += dy;
  return false;
}

// The first part of the timeline covers the empty space between the two
// surfaces. A natural collision starts at contact. Splitting plays in reverse.
export const contact = 0.34;
export const duration = 880;

export function shapes(pair: Pair, anchor: Point, panel: Lens, progress: number): Lens[] {
  const [a, b] = pair;
  if (progress <= 0) return [circle(a, a.radius), circle(b, b.radius)];
  if (progress >= 1) return [panel];

  const separation = Math.hypot(a.x - b.x, a.y - b.y);
  const touching = Math.min(1, (a.radius + b.radius) / Math.max(1, separation));
  const approach = smooth(progress, 0, contact);
  const join = smooth(progress, contact, 0.7);
  const pull = 1 - mix(1, touching, approach) * (1 - join);
  const expand = smooth(progress, 0.55, 1);
  const combined = Math.hypot(a.radius, b.radius);
  const radius = mix(a.radius, combined, join);
  const move = smooth(progress, 0.48, 1);
  const centre = {
    x: mix(anchor.x, panel.x, move),
    y: mix(anchor.y, panel.y, move),
  };

  const body = {
    x: mix(a.x, centre.x, pull),
    y: mix(a.y, centre.y, pull),
    halfWidth: mix(radius, panel.halfWidth, expand),
    halfHeight: mix(radius, panel.halfHeight, expand),
    radius: mix(radius, panel.radius, expand),
  };
  // Keep the second surface until it is fully submerged in the first.
  if (join === 1) return [body];
  const other = circle({
    x: mix(b.x, centre.x, pull),
    y: mix(b.y, centre.y, pull),
  }, b.radius * (1 - join * 0.55));
  return [body, other];
}
