import { builder } from './village.js';

// All three animals face +Z. A hind stifle folds forward, a foreleg folds back.
export function makeLegs(body, mat, species, fur, sock, paw, height, width, depth, radius) {
  const legs = [];
  const rabbit = species === 'rabbit';
  const deer = species === 'deer';
  const length = (height - radius * 0.75) * 0.51;
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const hind = end < 0,
        haunch = hind && rabbit;
      const r = radius * (haunch ? 1.29 : 1);
      const upper = builder(body, side * width, 0, end * depth);
      upper.ball(fur, 0, -length * 0.15, 0, r * 1.24, length * 1.03, r * (hind ? 1.65 : 1.19));
      upper.cylinder(fur, 0, -length * 0.56, 0, r * 1.12, length, r * 0.77, 8);
      const lower = builder(upper.finish(mat), 0, -length, 0);
      lower.cylinder(sock, 0, -length * 0.45, 0, r * 0.79, length * 1.05, r * 0.61, 8);
      lower.ball(
        paw,
        0,
        -length * 0.97,
        r * (haunch ? 0.62 : 0.26),
        r * 0.92,
        r * 0.83,
        r * (haunch ? 1.87 : 1.16),
      );
      lower.finish(mat);
      legs.push({ upper: upper.group, lower: lower.group, side, end });
    }
  }

  return (phase, stride, gallop = true) => {
    let stance = 0;
    for (const { upper, lower, side, end } of legs) {
      // Trotting alternates diagonals. In a bound the rear pair pushes off
      // together just before the front pair reaches out to catch the landing.
      const lead = gallop
        ? side * (rabbit ? 0.07 : 0.32) + (end < 0 ? Math.PI - 0.29 : 0)
        : side * end * Math.PI * 0.5;
      const p = phase + lead;
      const fold = Math.max(0, -Math.sin(p));
      const bent = end * (deer ? 0.106 : rabbit ? 0.39 : 0.21);
      const drive = -Math.cos(p) * (gallop ? 1.05 : 0.53);
      upper.rotation.x = bent + stride * (drive + end * 0.39 * fold - bent * 0.77);
      lower.rotation.x = -2 * bent + stride * (1.54 * bent - end * fold * (gallop ? 1.15 : 0.67));

      // Solve the height of the lowest paw in the pitched torso's frame.
      const pitch = body.rotation.x;
      const thigh = pitch + upper.rotation.x;
      const shin = thigh + lower.rotation.x;
      const reach = end * depth * Math.sin(pitch) + length * (Math.cos(thigh) + 0.97 * Math.cos(shin));
      stance = Math.max(stance, reach + radius * 0.78);
    }
    const stretch = Math.cos(phase);
    const lift = gallop
      ? Math.max(0, stretch) ** 2 * (rabbit ? 0.44 : height * 0.15)
      : 0.032 * Math.sin(phase) ** 2;
    body.position.y = Math.max(stance, height * (1 - 0.11 * stride) + stride * lift);
  };
}
