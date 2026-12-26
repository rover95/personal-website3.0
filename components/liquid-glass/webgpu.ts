// Liquid DOM, MIT © 2026 Andras Prifer. See /liquid-glass-LICENSE.txt.
import { dispersionRatio, glass, type GlassRenderer } from "./optics";

// TypeScript's DOM types include WebGPU devices but omit the usage constants.
declare const GPUBufferUsage: { UNIFORM: number; COPY_DST: number };
declare const GPUTextureUsage: { COPY_DST: number; TEXTURE_BINDING: number; RENDER_ATTACHMENT: number };

// Two bubbles share the same optical surface until the menu takes over.
const shader = /* wgsl */ `
struct Scene {
  viewport: vec2f,
  scale: f32,
  radius: f32,
  lenses: array<vec4f, 2>,
}
@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var ink: texture_2d<f32>;

struct Vertex {
  @builtin(position) clip: vec4f,
  @location(0) point: vec2f,
}

@vertex
fn vertex(@builtin(vertex_index) i: u32, @builtin(instance_index) id: u32) -> Vertex {
  let corner = vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0;
  let lens = scene.lenses[id];
  let p = lens.xy + corner * (lens.zw + ${glass.fusion}.0 * scene.scale + 2.0);
  return Vertex(vec4f((p / scene.viewport * 2.0 - 1.0) * vec2f(1, -1), 0, 1), p);
}

fn unit(v: vec2f) -> vec2f {
  return v / max(length(v), 0.0001);
}

// Signed distance and analytic outward gradient of a rounded rectangle.
fn surface(p: vec2f, id: u32) -> vec3f {
  let lens = scene.lenses[id];
  let r = select(lens.z, scene.radius, id == 0u);
  let local = p - lens.xy;
  let q = abs(local) - lens.zw + r;
  let outside = max(q, vec2f(0));
  let d = length(outside) + min(max(q.x, q.y), 0.0) - r;
  let side = select(vec2f(0, 1), vec2f(1, 0), q.x > q.y);
  return vec3f(d, sign(local) * select(side, unit(outside), max(q.x, q.y) > 0.0));
}

fn smoothUnion(a: vec3f, b: vec3f) -> vec3f {
  let alignment = clamp(dot(a.yz, b.yz), -1.0, 1.0);
  let k = max(0.0001, ${glass.fusion}.0 * scene.scale * sqrt((1.0 - alignment) * 0.5));
  let h = clamp(0.5 + 0.5 * (b.x - a.x) / k, 0.0, 1.0);
  return vec3f(mix(b.x, a.x, h) - k * h * (1.0 - h), unit(mix(b.yz, a.yz, h)));
}

fn backdrop(p: vec2f) -> vec3f {
  let uv = p / scene.viewport;
  let color = textureSampleLevel(ink, linearSampler, uv, 0.0);
  let glow = 1.0 - smoothstep(0.0, 0.46, length(uv - vec2f(0.5, 0.51)));
  let paper = mix(vec3f(17, 21, 26), vec3f(28, 33, 42), glow) / 255.0;
  return color.rgb + paper * (1.0 - color.a);
}

fn ray(normal: vec3f, height: f32, ior: f32) -> vec2f {
  let v = refract(vec3f(0, 0, -1), normal, 1.0 / ior);
  return v.xy / max(-v.z, 0.0001) * height * ${glass.refraction};
}

@fragment
fn fragment(in: Vertex) -> @location(0) vec4f {
  let p = in.point;
  var sdf = surface(p, 0u);
  if (scene.lenses[1].z > 0.0) {
    sdf = smoothUnion(sdf, surface(p, 1u));
  }
  let d = sdf.x;
  let mask = 1.0 - smoothstep(0.0, max(fwidth(d), 0.75), d);
  if (mask <= 0.0) { discard; }
  let gradient = sdf.yz;
  let inward = max(-d, 0.0);
  let bezel = ${glass.bezel}.0 * scene.scale;
  let u = 1.0 - min(1.0, inward / bezel);
  let profile = sqrt(max(0.0001, 1.0 - u * u * u * u));
  let slope = min(2.0 * u * u * u / profile, 11.43);
  let normal = normalize(vec3f(gradient * slope, 1.0));
  let height = ${glass.thickness}.0 * scene.scale + profile * bezel;
  let refracted = vec3f(
    backdrop(p + ray(normal, height, ${glass.ior + dispersionRatio})).r,
    backdrop(p + ray(normal, height, ${glass.ior})).g,
    backdrop(p + ray(normal, height, ${glass.ior - dispersionRatio})).b,
  );

  let reflected = backdrop(p + gradient * 32.0);
  let luma = vec3f(0.2126, 0.7152, 0.0722);
  let reflection = smoothstep(0.2, 0.85, dot(reflected, luma))
    * (1.0 - smoothstep(0.35, 0.85, dot(refracted, luma)));
  let rimWidth = max(1.0, 1.65 * scene.scale);
  let rim = 1.0 - smoothstep(rimWidth, rimWidth + 1.0, inward);
  let light = dot(gradient, vec2f(sin(-0.73), -cos(-0.73)));
  let strength = select(1.28, 1.55, light > 0.0) - 1.1 * pow(min(inward / rimWidth, 1.0), 2.0);
  let specular = rim * min(1.0, pow(abs(light), 1.55) * strength);
  let tinted = mix(refracted, vec3f(0.88, 0.95, 1.0), 0.055);
  let sheen = 0.09 * u * u * u * abs(light);
  let color = mix(tinted, mix(refracted, reflected, reflection), specular) + 0.82 * specular + sheen;
  return vec4f(color * mask, mask);
}
`;

export async function createWebGPU(onLost: () => void): Promise<GlassRenderer | null> {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter || adapter.info?.isFallbackAdapter) return null;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
  if (!context) return null;
  const device = await adapter.requestDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();
  let texture: GPUTexture | undefined;
  let bindings: GPUBindGroup;
  let disposed = false;
  const dispose = () => {
    disposed = true;
    context.unconfigure();
    texture?.destroy();
    device.destroy();
  };

  try {
    context.configure({ device, format, alphaMode: "premultiplied" });
    const program = device.createShaderModule({ code: shader });
    const pipeline = await device.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: program, entryPoint: "vertex" },
      fragment: { module: program, entryPoint: "fragment", targets: [{ format }] },
      primitive: { topology: "triangle-strip" },
    });
    const data = new Float32Array(4 + 2 * 4);
    const uniforms = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    device.lost.then(() => { if (!disposed) onLost(); });
    device.onuncapturederror = () => { if (!disposed) onLost(); };

    return {
      hardware: true,
      canvas, dispose,
      draw(source, lenses, scale) {
        const { width, height } = source;
        if (!texture || texture.width !== width || texture.height !== height) {
          texture?.destroy();
          texture = device.createTexture({
            size: [width, height], format: "rgba8unorm",
            usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
          });
          bindings = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: uniforms } },
              { binding: 1, resource: sampler },
              { binding: 2, resource: texture.createView() },
            ],
          });
        }
        device.queue.copyExternalImageToTexture({ source }, { texture, premultipliedAlpha: true }, [width, height]);
        data.set([source.clientWidth, source.clientHeight, scale, lenses[0].radius]);
        if (lenses.length === 1) data.fill(0, 8);
        lenses.forEach(({ x, y, halfWidth, halfHeight }, i) => data.set([x, y, halfWidth, halfHeight], 4 + i * 4));
        device.queue.writeBuffer(uniforms, 0, data);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
          colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store" }],
        });
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindings);
        pass.draw(4, lenses.length);
        pass.end();
        device.queue.submit([encoder.finish()]);
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
