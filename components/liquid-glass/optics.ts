// Adapted from Liquid DOM, MIT © 2026 Andras Prifer. See /liquid-glass-LICENSE.txt.
export type Lens = {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
  radius: number;
};

export type GlassRenderer = {
  hardware: boolean;
  canvas: HTMLCanvasElement;
  draw: (source: HTMLCanvasElement, lenses: Lens[], scale: number) => void;
  dispose: () => void;
};

// The reference scales distances relative to a 346 CSS pixel lens.
export const glass = {
  thickness: 92,
  bezel: 30,
  fusion: 30,
  refraction: 0.78,
  ior: 1.5,
  dispersion: 10,
};

// Dispersion is expressed in hundredths of a refractive-index unit.
export const dispersionRatio = glass.dispersion / 100;

export function distance(lens: Lens, x: number, y: number) {
  const dx = Math.abs(x - lens.x) - lens.halfWidth + lens.radius;
  const dy = Math.abs(y - lens.y) - lens.halfHeight + lens.radius;
  return Math.sqrt(Math.max(0, dx) ** 2 + Math.max(0, dy) ** 2)
    + Math.min(0, Math.max(dx, dy)) - lens.radius;
}
