import * as THREE from 'three';
import { resolve, highlights, glow, finish } from './post.js';

// A subpixel Halton sequence centred on the unjittered camera.
const offsets = [
  [0, -1 / 6],
  [-0.25, 1 / 6],
  [0.25, -7 / 18],
  [-0.375, -1 / 18],
  [0.125, 5 / 18],
  [-0.125, -5 / 18],
  [0.375, 1 / 18],
  [-0.4375, 7 / 18],
];

export function createLens(renderer, camera, drawScene, { actors, controls, ocean, time, reduceMotion }) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const target = (depth = false) =>
    new THREE.WebGLRenderTarget(1, 1, {
      type,
      depthBuffer: depth,
      depthTexture: depth ? new THREE.DepthTexture(1, 1) : null,
    });
  const photo = target(true),
    bright = target(),
    halo = target();
  let a = target(),
    b = target(),
    step = 0,
    valid = false,
    lastDay = -1,
    lastTwilight = -1;
  const camera2D = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scene = new THREE.Scene(),
    size = new THREE.Vector2(),
    vp = new THREE.Matrix4();
  const movers = actors.slice(0, 7);
  const lastOffset = new THREE.Vector2();
  const previousPos = movers.map(() => new THREE.Vector3());
  const input = {
    source: photo.texture,
    depthMap: photo.depthTexture,
    previous: a.texture,
    frame: b.texture,
    brightMap: bright.texture,
    glowMap: halo.texture,
    inverseVP: new THREE.Matrix4(),
    lastVP: new THREE.Matrix4(),
    worldToEye: camera.matrixWorldInverse,
    texel: new THREE.Vector2(),
    jitterDelta: new THREE.Vector2(),
    waves: ocean.waves.value,
    nearPlane: camera.near,
    range: camera.far - camera.near,
    day: 1,
    twilight: 0,
    haze: ocean.sky.value,
    clock: 0,
    history: 0,
    shutter: 0,
    focusDistance: 0,
    lastFocus: 0,
    px: 1,
    amount: 0,
    cheap: 0,
    centres: movers.map(() => new THREE.Vector4()),
    travel: movers.map(() => new THREE.Vector3()),
  };
  const u = Object.fromEntries(Object.entries(input).map(([k, value]) => [k, { value }]));
  const passes = [resolve, highlights, glow, finish].map(
    (fragmentShader, i) =>
      new THREE.ShaderMaterial({
        uniforms: u,
        depthTest: false,
        depthWrite: false,
        toneMapped: i === 3,
        vertexShader: 'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: hdr
          ? fragmentShader
          : fragmentShader
              .replace('vec4(color,z-focusDistance)', 'vec4(color,.5+(z-focusDistance)/512.)')
              .replace('image.a-focus', '(image.a-focus)*512.')
              .replace('image.a+13.', '(image.a-.5)*512.+13.'),
      }),
  );
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), passes[0]);
  quad.frustumCulled = false;
  scene.add(quad);
  function pass(index, output) {
    quad.material = passes[index];
    renderer.setRenderTarget(output);
    renderer.render(scene, camera2D);
  }
  function render(blur, still = false, low = false) {
    renderer.getDrawingBufferSize(size);
    const { x: w, y: h } = size;
    if (w !== photo.width || h !== photo.height) {
      valid = false;
      for (const rt of [photo, a, b]) rt.setSize(w, h);
      bright.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      halo.setSize(Math.ceil(w / 8), Math.ceil(h / 8));
      input.texel.set(1 / w, 1 / h);
    }
    u.px.value = (camera.top - camera.bottom) / (h * camera.zoom);
    u.day.value = ocean.daylight.value;
    u.twilight.value = ocean.twilight.value;
    u.clock.value = time.value;
    u.amount.value = blur;
    u.cheap.value = low && !still ? 1 : 0;
    const stable =
      valid && !still && Math.abs(lastDay - u.day.value) < 0.09 && Math.abs(lastTwilight - u.twilight.value) < 0.1;
    const temporal = hdr && !still;
    u.history.value = stable && temporal ? 1 : 0;
    u.shutter.value = stable && !reduceMotion && !low ? 0.68 : 0;
    u.focusDistance.value = camera.position.distanceTo(controls.target);
    const elements = camera.projectionMatrix.elements;
    const x = elements[12],
      y = elements[13];
    // Only the draw is jittered. Screen picking and HTML landmark labels use the exact camera.
    if (temporal) {
      const j = offsets[step++ % offsets.length];
      // Compare the same pixel centre on a static camera, not the subpixel sampling locations.
      input.jitterDelta.set((j[0] - lastOffset.x) / w, (j[1] - lastOffset.y) / h);
      lastOffset.set(j[0], j[1]);
      elements[12] += (2 * j[0]) / w;
      elements[13] += (2 * j[1]) / h;
    }
    try {
      camera.updateMatrixWorld();
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      input.inverseVP.copy(vp).invert();
      renderer.setRenderTarget(photo);
      drawScene();
    } finally {
      elements[12] = x;
      elements[13] = y;
      renderer.setRenderTarget(null);
    }
    for (let i = 0; i < movers.length; i++) {
      const actor = movers[i],
        prev = previousPos[i],
        delta = input.travel[i];
      actor.group.getWorldPosition(delta);
      delta.y += actor.height * 0.67;
      const radius = Math.max(actor.radius * 1.66, actor.height * 0.49);
      input.centres[i].set(delta.x, delta.y, delta.z, actor.group.visible ? radius * radius : 0);
      delta.sub(prev);
      prev.add(delta);
    }
    u.previous.value = still ? photo.texture : a.texture;
    u.frame.value = b.texture;
    pass(0, b);
    pass(1, bright);
    pass(2, halo);
    pass(3, null);
    [a, b] = [b, a];
    input.lastVP.copy(vp);
    u.lastFocus.value = u.focusDistance.value;
    lastDay = u.day.value;
    lastTwilight = u.twilight.value;
    valid = !still;
  }
  async function capture(blur) {
    const canvas = renderer.domElement,
      ratio = renderer.getPixelRatio();
    const { x: w, y: h } = renderer.getSize(new THREE.Vector2());
    const scale = Math.min(3840 / Math.max(w, h), Math.sqrt(8500000 / (w * h)));
    let pending;
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
      render(blur, true);
      pending = new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    } finally {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      render(blur);
    }
    const blob = await pending;
    if (!blob) throw Error('Canvas export failed');
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = 'Windlands-' + Date.now() + '.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return {
    render,
    capture,
    dispose() {
      for (const rt of [photo, a, b, bright, halo]) rt.dispose();
      quad.geometry.dispose();
      for (const material of passes) material.dispose();
    },
  };
}
