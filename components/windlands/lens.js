import * as THREE from 'three';

// The orthographic depth buffer is linear. Focus on the centre sample and
// gather a small disk of neighbouring pixels only when depth of field is on.
export function createLens(renderer, camera, drawScene) {
  const rt = new THREE.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthTexture: new THREE.DepthTexture(1, 1),
  });
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const scene = new THREE.Scene(),
    size = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      photo: { value: rt.texture },
      depthMap: { value: rt.depthTexture },
      resolution: { value: size },
      amount: { value: 0 },
      range: { value: camera.far - camera.near },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 at;
      void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 at;
      uniform sampler2D photo, depthMap;
      uniform vec2 resolution;
      uniform float amount,range;
      void main(){
        float focus=texture2D(depthMap,vec2(.5)).x;
        float dist=abs(texture2D(depthMap,at).x-focus)*range;
        float blur=smoothstep(1.,53.,dist)*amount;
        vec3 result=texture2D(photo,at).rgb;
        if(blur>.01){
          for(int i=1;i<=24;i++){
            float a=float(i)*2.39996323;
            vec2 ray=vec2(cos(a),sin(a))*sqrt(float(i)/24.);
            result+=texture2D(photo,at+ray*blur*resolution.y*.009/resolution).rgb;
          }
          result/=25.;
        }
        gl_FragColor=vec4(result,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  scene.add(quad);
  function render(blur) {
    if (!blur) {
      drawScene();
      return;
    }
    renderer.getDrawingBufferSize(size);
    rt.setSize(size.x, size.y);
    material.uniforms.amount.value = blur;
    renderer.setRenderTarget(rt);
    try {
      drawScene();
    } finally {
      renderer.setRenderTarget(null);
    }
    renderer.render(scene, quadCamera);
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
      render(blur);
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
      rt.dispose();
      quad.geometry.dispose();
      material.dispose();
    },
  };
}
