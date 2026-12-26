// Canvas compatibility renderer from Liquid DOM, MIT © 2026 Andras Prifer.
// See /liquid-glass-LICENSE.txt.
import { dispersionRatio, distance, glass, type GlassRenderer, type Lens } from "./optics";

function union(lenses: Lens[], x: number, y: number, spacing: number) {
  let d = distance(lenses[0], x, y);
  for (let i = 1; i < lenses.length; i++) {
    const other = distance(lenses[i], x, y);
    const overlap = Math.max(0, spacing - Math.abs(d - other));
    d = Math.min(d, other) - overlap * overlap / (4 * spacing);
  }
  return d;
}

export function createCanvasGlass(): GlassRenderer {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const backing = document.createElement("canvas");
  const ink = backing.getContext("2d", { willReadFrequently: true })!;
  let background: CanvasGradient;

  return {
    hardware: false,
    canvas,
    draw(source, lenses, scale) {
      const { width, height } = canvas;
      const dpr = width / source.clientWidth;
      const spacing = glass.fusion * scale;
      const displacement = glass.refraction * glass.thickness * scale * dpr * 0.85;
      const bezel = glass.bezel * scale;
      const channelSpread = dispersionRatio * 1.55;
      const pad = Math.ceil(displacement * (1 + channelSpread)) + 2;
      if (!background || backing.width !== width || backing.height !== height) {
        backing.width = width;
        backing.height = height;
        background = ink.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.46);
        background.addColorStop(0, "#1c212a");
        background.addColorStop(1, "#11151a");
      }
      ctx.clearRect(0, 0, width, height);
      ink.fillStyle = background;
      ink.fillRect(0, 0, width, height);
      ink.drawImage(source, 0, 0, width, height);

      // Only read back pixels around a lens. Include its neighbours so
      // overlapping boxes produce the same surface, without seams.
      for (const lens of lenses) {
        const margin = spacing / 4 + 2;
        const left = Math.max(0, Math.floor((lens.x - lens.halfWidth - margin) * dpr));
        const top = Math.max(0, Math.floor((lens.y - lens.halfHeight - margin) * dpr));
        const w = Math.min(width - left, Math.ceil((2 * lens.halfWidth + 2 * margin) * dpr));
        const h = Math.min(height - top, Math.ceil((2 * lens.halfHeight + 2 * margin) * dpr));
        if (w < 2 || h < 2) continue;
        const nearby = lenses.filter(other =>
          Math.abs(lens.x - other.x) <= lens.halfWidth + other.halfWidth + spacing &&
          Math.abs(lens.y - other.y) <= lens.halfHeight + other.halfHeight + spacing);
        const image = ctx.createImageData(w, h);
        const output = image.data;
        const sx = Math.max(0, left - pad);
        const sy = Math.max(0, top - pad);
        const sw = Math.min(width, left + w + pad) - sx;
        const sh = Math.min(height, top + h + pad) - sy;
        const pixels = ink.getImageData(sx, sy, sw, sh).data;
        let offset = 0;
        for (let row = top; row < top + h; row++) {
          const y = (row + 0.5) / dpr;
          for (let col = left; col < left + w; col++, offset += 4) {
            const x = (col + 0.5) / dpr;
            const depth = -union(nearby, x, y, spacing);
            if (depth * dpr < -0.5) continue;
            output[offset + 3] = 255 * Math.min(1, 0.5 + depth * dpr);
            if (depth >= bezel) {
              const index = ((row - sy) * sw + col - sx) * 4;
              for (let c = 0; c < 3; c++) output[offset + c] = pixels[index + c] * 0.95 + 13;
              continue;
            }

            const dx = union(nearby, x + 0.5, y, spacing) - union(nearby, x - 0.5, y, spacing);
            const dy = union(nearby, x, y + 0.5, spacing) - union(nearby, x, y - 0.5, spacing);
            const edge = 1 - Math.max(0, depth) / bezel;
            const bend = displacement * edge ** 3;
            const light = Math.abs(dx * 0.67 + dy * 0.74);
            const shine = 255 * Math.max(0, 1 - Math.abs(depth - 0.65) / 2.25) * (0.11 + 0.91 * light ** 2)
              + 23 * edge ** 3 * light;

            for (let c = 0; c < 3; c++) {
              const shift = bend * (1 + (1 - c) * channelSpread);
              const u = Math.max(0, Math.min(sw - 1.001, col - sx - dx * shift));
              const v = Math.max(0, Math.min(sh - 1.001, row - sy - dy * shift));
              const i = Math.floor(u);
              const j = Math.floor(v);
              const a = (j * sw + i) * 4 + c;
              const b = a + sw * 4;
              const upper = pixels[a] + (pixels[a + 4] - pixels[a]) * (u - i);
              const lower = pixels[b] + (pixels[b + 4] - pixels[b]) * (u - i);
              output[offset + c] = (upper + (lower - upper) * (v - j)) * (0.95 - 0.15 * edge ** 4) + 13 + shine;
            }
          }
        }
        ctx.putImageData(image, left, top);
      }
    },
    dispose() { canvas.width = backing.width = 0; },
  };
}
