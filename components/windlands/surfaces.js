import * as THREE from 'three';

// A local, scene-linear, 2:1 radiance panorama. Keep the sun's extended aureole
// in the probe and its hard centre in the directional light to avoid double lighting.
export function islandSky(width = 256) {
  const h = width / 2,
    data = new Uint16Array(width * h * 4);
  const half = THREE.DataUtils.toHalfFloat;
  let k = 0;
  for (let j = 0; j < h; j++) {
    const lat = ((j + 0.5) / h - 0.5) * Math.PI;
    const y = Math.sin(lat),
      radius = Math.cos(lat);
    for (let i = 0; i < width; i++) {
      const a = ((i + 0.5) / width - 0.5) * 2 * Math.PI;
      const x = radius * Math.cos(a),
        z = radius * Math.sin(a);
      const cosine = Math.min(1, x * 0.8 + y * 0.6);
      const haze = Math.exp(-Math.abs(y) * 4.1);
      const sun = 19 * Math.exp(158 * (cosine - 1)) + 1.7 * Math.exp(10 * (cosine - 1));
      const ridge = 0.055 + 0.024 * Math.sin(7 * a) + 0.016 * Math.cos(17 * a);
      const bank = THREE.MathUtils.smoothstep(y, ridge - 0.025, ridge);
      const cloud =
        Math.max(0, Math.sin(7 * x + 3 * z) + 0.51 * Math.sin(19 * z + 10 * x) + 0.2 * Math.sin(x * 54 - z * 26)) *
        Math.exp(-Math.pow((y - 0.36) * 4.4, 2)) *
        0.62;
      const red = 0.14 + 0.27 * haze,
        green = 0.24 + 0.27 * haze,
        blue = 0.21 + 0.35 * haze;
      data[k++] = half(THREE.MathUtils.lerp(red, 0.32 + haze * 0.9 + sun + cloud, bank));
      data[k++] = half(THREE.MathUtils.lerp(green, 0.63 + haze * 0.65 + sun * 0.87 + cloud, bank));
      data[k++] = half(THREE.MathUtils.lerp(blue, 1.15 + haze * 0.19 + sun * 0.61 + cloud, bank));
      data[k++] = half(1);
    }
  }
  const sky = new THREE.DataTexture(data, width, h, THREE.RGBAFormat, THREE.HalfFloatType);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  sky.minFilter = sky.magFilter = THREE.LinearFilter;
  sky.needsUpdate = true;
  return sky;
}

// Periodic value noise. The normal and roughness maps are derived from the
// same height field, so gloss, flecks and the edges of the grain line up.
export function surfaceMaps(kind, n = 128) {
  const height = new Float32Array(n * n);
  const normal = new Uint8Array(n * n * 4),
    grain = new Uint8Array(n * n * 4);
  function random(x, y) {
    let hash = Math.imul(x, 14716313) ^ Math.imul(y, 15731);
    hash = Math.imul(hash ^ (hash >>> 16), 0x7feb352d);
    return ((hash ^ (hash >>> 15)) >>> 0) / 4294967295;
  }
  const ease = (t) => t * t * (3 - 2 * t);
  function sample(u, v, f) {
    const a = Math.floor(u * f),
      b = Math.floor(v * f),
      mask = f - 1;
    const x = ease(u * f - a),
      y = ease(v * f - b);
    return (
      (1 - y) * ((1 - x) * random(a & mask, b & mask) + x * random((a + 1) & mask, b & mask)) +
      y * ((1 - x) * random(a & mask, (b + 1) & mask) + x * random((a + 1) & mask, (b + 1) & mask))
    );
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n,
        p = y * n + x;
      const base =
        sample(u, v, 4) * 0.51 + sample(u, v, 8) * 0.28 + sample(u, v, 16) * 0.14 + sample(u, v, 32) * 0.07;
      const fine = sample(u, v, 64);
      const relief =
        kind === 'wood'
          ? 0.47 * base + 0.29 * Math.sin(113.09734 * v + base * 16) + 0.24 * fine
          : kind === 'water'
            ? sample(u, v * 2 + base * 0.38, 8) * 0.74 + sample(u, v * 2, 32) * 0.26
            : base * 0.8 + fine * 0.14 + random(x, y) * 0.06;
      height[p] = relief;
      grain[4 * p] = 255 * base;
      grain[4 * p + 1] = 255 * (0.62 + 0.37 * fine);
      grain[4 * p + 2] = 255 * fine;
      grain[4 * p + 3] = 255;
    }
  const at = (x, y) => height[((x + n) % n) + n * ((y + n) % n)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 3,
        dy = (at(x, y - 1) - at(x, y + 1)) * 3;
      const len = 127 / Math.hypot(dx, dy, 1),
        i = 4 * (x + n * y);
      normal[i] = 128 + len * dx;
      normal[i + 1] = 128 + len * dy;
      normal[i + 2] = 128 + len;
      normal[i + 3] = 255;
    }
  function tile(bytes) {
    const map = new THREE.DataTexture(bytes, n, n);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipMapLinearFilter;
    map.generateMipmaps = map.needsUpdate = true;
    return map;
  }
  return { normalMap: tile(normal), roughnessMap: tile(grain) };
}

// Bake soft, view-independent contact under trees, cabins and shoreline rocks.
// A second depth-based pass covers the moving characters and fine edges.
export function groundShade(world, obstacles, lights = [], n = 512) {
  const data = new Uint8Array(n * n * 2);
  for (let i = 0; i < n * n; i++) data[i * 2] = 255;
  function stamp(x, z, r, opacity, light = false) {
    const cx = (x / 200 + 0.5) * n,
      cy = (z / 156 + 0.5) * n;
    const rx = (r * n) / 200,
      ry = (r * n) / 156;
    for (let j = Math.max(0, Math.floor(cy - ry)); j <= Math.min(n - 1, cy + ry); j++)
      for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(n - 1, cx + rx); i++) {
        const d = ((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cy) / ry) ** 2;
        if (d >= 1) continue;
        const id = (j * n + i) * 2;
        if (light) data[id + 1] = Math.min(255, data[id + 1] + 255 * opacity * (1 - d) ** 3);
        else data[id] *= 1 - opacity * (1 - d) ** 2;
      }
  }
  for (const { x, z, r } of obstacles) stamp(x, z, r < 1 ? r * 7 : r * 1.65, 0.56);
  const m = new THREE.Matrix4(),
    v = new THREE.Vector3();
  world.traverse((o) => {
    if (o.name !== 'rock' && o.name !== 'leaf') return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      v.setFromMatrixScale(m);
      stamp(m.elements[12], m.elements[14], Math.max(0.5, v.x) * 1.65, 0.34);
    }
  });
  for (const [x, z, r] of lights) stamp(x, z, r, 1, true);
  for (const [x, z, r] of [
    [-32, 9, 6.3],
    [44, 26.5, 5.85],
    [43, 3.3, 5.9],
    [20, -20, 5.45],
    [-15, 13.4, 3],
    [-18, -31, 4.4],
  ])
    stamp(x, z, r, 0.72, true);
  const map = new THREE.DataTexture(data, n, n, THREE.RGFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

function projectSurface(geometry, scale) {
  const { position: p, normal: n } = geometry.attributes;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i));
    uv[2 * i] = (x > z && x > y ? p.getZ(i) : p.getX(i)) * scale;
    uv[2 * i + 1] = (y > x && y > z ? p.getZ(i) : p.getY(i)) * scale;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function createSurfaces({ world, scene, terrain, obstacles, renderer, lights }) {
  const sky = islandSky();
  const filtered = renderer.extensions.has('EXT_color_buffer_float');
  // Three prefilters this HDRI once into a GGX PMREM shared by the PBR materials.
  if (filtered) scene.environment = sky;
  const shade = groundShade(world, obstacles, lights),
    lampPower = { value: 0 };
  const maps = { stone: surfaceMaps('stone'), wood: surfaceMaps('wood'), water: surfaceMaps('water') };
  const cache = new Map(),
    projected = new Set();
  world.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.normal) return;
    const old = o.material;
    if (
      !old.isMeshStandardMaterial &&
      !old.isMeshLambertMaterial &&
      !old.isMeshPhongMaterial &&
      !old.isMeshToonMaterial
    )
      return;
    const kind = o === terrain ? 'ground' : old.name || 'matte';
    const water = kind === 'water' || kind === 'cascade',
      ground = o === terrain;
    const category = kind === 'wood' ? 'wood' : water ? 'water' : 'stone';
    if (!projected.has(o.geometry)) {
      // Flow shaders and the terrain use their continuous original coordinates.
      if (!water && !ground && (!o.geometry.index || !o.geometry.attributes.uv))
        projectSurface(o.geometry, kind === 'wood' ? 0.42 : kind === 'path' ? 0.24 : 1.12);
      projected.add(o.geometry);
    }
    if (cache.has(old)) {
      o.material = cache.get(old);
      return;
    }
    const m = old.isMeshStandardMaterial ? old : new THREE.MeshStandardMaterial();
    if (old !== m) {
      for (const key of [
        'name',
        'color',
        'emissive',
        'emissiveIntensity',
        'side',
        'transparent',
        'opacity',
        'depthWrite',
        'vertexColors',
        'polygonOffset',
        'polygonOffsetUnits',
        'polygonOffsetFactor',
        'onBeforeCompile',
      ])
        m[key] = old[key];
      old.dispose();
    }
    cache.set(old, m);
    o.material = m;
    m.roughness = water ? 0.23 : m.transparent ? 0.14 : kind === 'wood' ? 0.83 : 0.97;
    Object.assign(m, maps[category]);
    const detail = ground
      ? 0.29
      : water
        ? 0.32
        : kind === 'wood'
          ? 0.14
          : kind === 'rock'
            ? 0.52
            : kind === 'path'
              ? 0.34
              : 0.085;
    m.normalScale.setScalar(detail);
    const original = m.onBeforeCompile;
    // Group by actual shader source: grass and flowing water inject their own deformation.
    m.customProgramCacheKey = () => kind + original.toString();
    m.onBeforeCompile = (shader, renderer) => {
      original.call(m, shader, renderer);
      if (ground || kind === 'path' || kind === 'rock' || kind === 'wood' || kind === 'grass') {
        shader.uniforms.lampPower = lampPower;
        shader.uniforms.groundAO = { value: shade };
        shader.fragmentShader = 'uniform float lampPower;uniform sampler2D groundAO;\n' + shader.fragmentShader;
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec3 lightPoint=(vec4(-vViewPosition,1.)*viewMatrix).xyz+cameraPosition;
          float pool=texture2D(groundAO,lightPoint.xz/vec2(300.,234.)+.5).g;
          totalEmissiveRadiance+=vec3(1.6,.536,.081)*diffuseColor.rgb*pool*lampPower;`,
        );
      }
      if (ground) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
        vNormalMapUv=position.xz*.166+position.y*vec2(.07,.082);
        vRoughnessMapUv=vNormalMapUv;`,
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 posWS=(vec4(-vViewPosition,1.)*viewMatrix).xyz+cameraPosition;
        vec2 land=posWS.xz/vec2(300.,234.)+.5;
        float contact=texture2D(groundAO,land).r;
        vec3 grains=texture2D(roughnessMap,vRoughnessMapUv).rgb;
        float patchwork=texture2D(roughnessMap,land*vec2(5.,4.)).r;
        float turf=smoothstep(.018,.16,diffuseColor.g-diffuseColor.r);
        float cliff=1.-smoothstep(.45,.87,abs((vec4(vNormal,0.)*viewMatrix).y));
        float deposit=smoothstep(.37,.59,grains.r+.1*sin(posWS.y*2.5+patchwork*7.));
        diffuseColor.rgb*=mix(vec3(.91,.91,.98),vec3(1.12,1.07,1.01),deposit*cliff+(.5*(1.-cliff)));
        diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.28,.69,1.12),vec3(1.10,1.11,.80),smoothstep(.19,.85,patchwork)),turf);
        diffuseColor.rgb*=mix(.74,1.24,grains.r)*mix(vec3(.08,.18,.36),vec3(1.),contact);
        `,
        );
      } else if (kind === 'grass') {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*max(.014,hemisphereLights[0].skyColor.g*.26);`,
        );
      } else if (kind === 'water') {
        shader.vertexShader =
          'uniform float flow;\n' +
          shader.vertexShader.replace(
            '#include <uv_vertex>',
            `#include <uv_vertex>
          vNormalMapUv=uv*vec2(1.4,7.)-vec2(.014,.19)*flow;
          vRoughnessMapUv=vNormalMapUv;`,
          );
      } else if (kind === 'wood' || kind === 'rock' || kind === 'path') {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 fleck=texture2D(roughnessMap,vRoughnessMapUv).rgb;
          diffuseColor.rgb*=.65+.49*fleck.r+.18*fleck.b;
        `,
        );
      }
    };
  });
  return {
    sky,
    waves: maps.water.normalMap,
    grain: maps.stone.roughnessMap,
    update(day, twilight, light) {
      lampPower.value = (1 - day) ** 2 + twilight * 0.23;
      scene.environmentIntensity = 0.06 + 0.35 * day + 0.1 * twilight;
      scene.environmentRotation.y = -Math.atan2(light.z, light.x);
    },
    dispose() {
      scene.environment = null;
      sky.dispose();
      shade.dispose();
    },
  };
}
