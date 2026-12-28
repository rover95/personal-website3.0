/**
 * A self-contained island day/night cycle. One full sunrise-to-sunrise cycle
 * takes two real minutes. Celestial bodies are drawn on a direction-only sky
 * dome, so camera translation and orthographic zoom never create parallax.
 */
export function createDayNight({ THREE, renderer, scene, camera, sun, moon, hemisphere, oceanMaterial }) {
  const cycleSeconds = 120;
  const initialPhase = 0.1;
  const uniforms = oceanMaterial.uniforms;
  const smoothstep = (a, b, x) => {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const colors = {
    daySky: new THREE.Color(0xb9dce9),
    nightSky: new THREE.Color(0x101c3a),
    dawnSky: new THREE.Color(0xf2a77f),
    duskSky: new THREE.Color(0xf88447),
    dayDeep: new THREE.Color(0x00486b),
    nightDeep: new THREE.Color(0x051636),
    dawnDeep: new THREE.Color(0x282b59),
    dayShallow: new THREE.Color(0x0dc8b8),
    nightShallow: new THREE.Color(0x075075),
    dawnShallow: new THREE.Color(0xf47351),
    dayHemi: new THREE.Color(0xcceeff),
    nightHemi: new THREE.Color(0x799eff),
    dawnHemi: new THREE.Color(0xffca91),
    dayGround: new THREE.Color(0x537b54),
    nightGround: new THREE.Color(0x41557a),
    sunLight: new THREE.Color(0xffedcc),
    dawnLight: new THREE.Color(0xff8c3c),
    moonLight: new THREE.Color(0x8eb6ff),
    sunDisc: new THREE.Color(0xffe4ad),
    moonDisc: new THREE.Color(0xe1ecff),
  };
  const scratch = {
    sky: new THREE.Color(), deep: new THREE.Color(), shallow: new THREE.Color(),
    hemi: new THREE.Color(), ground: new THREE.Color(), sun: new THREE.Color(), horizonSky: new THREE.Color(),
    sunDirection: new THREE.Vector3(), moonDirection: new THREE.Vector3(), lightDirection: new THREE.Vector3(),
    cameraQuaternion: new THREE.Quaternion(),
  };

  // A separate perspective sky avoids the identical per-pixel rays of the
  // island's orthographic camera. It copies orientation only: sky objects are
  // direction-based and therefore remain at an effectively infinite distance.
  scene.background = null;
  renderer.autoClear = false;
  const skyScene = new THREE.Scene();
  const skyCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  skyCamera.position.z = 1;
  const skyUniforms = {
    cameraQuaternion: { value: new THREE.Vector4(0, 0, 0, 1) },
    aspect: { value: 1 },
    tanHalfFov: { value: Math.tan(THREE.MathUtils.degToRad(65) * 0.5) },
    zenithColor: { value: colors.daySky.clone() },
    horizonColor: { value: colors.daySky.clone() },
    twilightColor: { value: colors.dawnSky.clone() },
    twilight: { value: 0 },
    daylight: { value: 1 },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    moonDirection: { value: new THREE.Vector3(0, -1, 0) },
    sunColor: { value: colors.sunDisc.clone() },
    moonColor: { value: colors.moonDisc.clone() },
    sunOpacity: { value: 0 },
    moonOpacity: { value: 0 },
  };
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: `
      uniform vec4 cameraQuaternion;
      uniform float aspect;
      uniform float tanHalfFov;
      uniform vec3 zenithColor;
      uniform vec3 horizonColor;
      uniform vec3 twilightColor;
      uniform float twilight;
      uniform float daylight;
      uniform vec3 sunDirection;
      uniform vec3 moonDirection;
      uniform vec3 sunColor;
      uniform vec3 moonColor;
      uniform float sunOpacity;
      uniform float moonOpacity;
      varying vec2 vUv;

      vec3 rotateByQuaternion(vec3 v, vec4 q) {
        return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
      }

      void main() {
        vec2 screen = (vUv - 0.5) * 2.0;
        vec3 ray = normalize(rotateByQuaternion(
          vec3(screen.x * aspect * tanHalfFov, screen.y * tanHalfFov, -1.0),
          cameraQuaternion
        ));

        float aboveHorizon = smoothstep(-0.12, 0.72, ray.y);
        vec3 sky = mix(horizonColor, zenithColor, aboveHorizon);
        sky = mix(sky, twilightColor, twilight * (1.0 - smoothstep(0.0, 0.42, ray.y)));

        float sunDot = clamp(dot(ray, normalize(sunDirection)), -1.0, 1.0);
        float moonDot = clamp(dot(ray, normalize(moonDirection)), -1.0, 1.0);
        float sunDisk = smoothstep(cos(0.010), cos(0.0075), sunDot) * sunOpacity;
        float moonDisk = smoothstep(cos(0.008), cos(0.006), moonDot) * moonOpacity;
        float sunHalo = exp((sunDot - 1.0) * 1700.0) * sunOpacity * (0.28 + twilight * 0.58);
        float moonHalo = exp((moonDot - 1.0) * 2200.0) * moonOpacity * 0.16;
        sky = mix(sky, sunColor, clamp(sunHalo + sunDisk, 0.0, 1.0));
        sky = mix(sky, moonColor, clamp(moonHalo + moonDisk, 0.0, 1.0));
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const skyQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMaterial);
  skyQuad.frustumCulled = false;
  skyScene.add(skyQuad);

  function renderSky(activeRenderer = renderer, activeCamera = camera) {
    activeCamera.getWorldQuaternion(scratch.cameraQuaternion);
    skyUniforms.cameraQuaternion.value.set(
      scratch.cameraQuaternion.x,
      scratch.cameraQuaternion.y,
      scratch.cameraQuaternion.z,
      scratch.cameraQuaternion.w,
    );
    const viewport = activeRenderer.getSize(new THREE.Vector2());
    skyUniforms.aspect.value = viewport.x / Math.max(1, viewport.y);
    activeRenderer.render(skyScene, skyCamera);
    activeRenderer.clearDepth();
  }

  const getPhase = (elapsed, overridePhase) => {
    if (overridePhase !== null && Number.isFinite(overridePhase)) {
      return ((overridePhase % 1) + 1) % 1;
    }
    return (initialPhase + Math.max(0, elapsed) / cycleSeconds) % 1;
  };

  function update(elapsed, overridePhase = null) {
    const phase = getPhase(elapsed, overridePhase);
    const angle = phase * Math.PI * 2;
    const elevation = Math.sin(angle);
    const daylight = smoothstep(-0.28, 0.24, elevation);
    const nightFactor = 1 - daylight;
    const twilight = 1 - smoothstep(0.025, 0.68, Math.abs(elevation));

    // The light sources keep their distant world-space directions for scene
    // lighting and ocean reflections; visible discs are shaded by sky rays.
    scratch.sunDirection.set(-Math.cos(angle)-.58, Math.max(.30,elevation*.91), -0.50).normalize();
    scratch.moonDirection.set(.64,Math.max(-elevation,.24),.4).normalize();
    sun.position.copy(scratch.sunDirection).multiplyScalar(260);
    sun.intensity = 0.035 + 3.88 * smoothstep(-0.28, 0.19, elevation);
    scratch.sun.copy(colors.sunLight).lerp(colors.dawnLight, twilight * 0.90);
    sun.color.copy(scratch.sun);

    moon.position.copy(scratch.moonDirection).multiplyScalar(220);
    moon.intensity = 0.035 + 1.15 * nightFactor;
    moon.color.copy(colors.moonLight);

    hemisphere.color.copy(colors.nightHemi).lerp(colors.dayHemi, daylight).lerp(colors.dawnHemi, twilight * 0.68);
    hemisphere.groundColor.copy(colors.nightGround).lerp(colors.dayGround, daylight);
    hemisphere.intensity = 0.75 - daylight * 0.24 + twilight * 0.17;

    const sunOpacity = smoothstep(-0.12, 0.08, elevation) * (0.78 + daylight * 0.22);
    const moonOpacity = smoothstep(0.04, 0.32, -elevation) * 0.9;
    skyUniforms.sunDirection.value.copy(scratch.sunDirection);
    skyUniforms.moonDirection.value.copy(scratch.moonDirection);
    skyUniforms.sunOpacity.value = sunOpacity;
    skyUniforms.moonOpacity.value = moonOpacity;
    skyUniforms.sunColor.value.copy(colors.sunDisc).lerp(colors.dawnLight, twilight * 0.55);

    scratch.sky.copy(colors.nightSky).lerp(colors.daySky, daylight);
    const sunriseWeight = 0.5 + 0.5 * Math.cos(angle);
    scratch.horizonSky.copy(colors.duskSky).lerp(colors.dawnSky, sunriseWeight);
    scratch.sky.lerp(scratch.horizonSky, twilight * 0.76);
    skyUniforms.zenithColor.value.copy(colors.nightSky).lerp(colors.daySky, daylight);
    skyUniforms.horizonColor.value.copy(scratch.sky);
    skyUniforms.twilightColor.value.copy(scratch.horizonSky);
    skyUniforms.twilight.value = twilight;
    skyUniforms.daylight.value = daylight;

    scratch.deep.copy(colors.nightDeep).lerp(colors.dayDeep, daylight).lerp(colors.dawnDeep, twilight * 0.72);
    scratch.shallow.copy(colors.nightShallow).lerp(colors.dayShallow, daylight).lerp(colors.dawnShallow, twilight * 0.62);
    uniforms.daylight.value = 0.16 + daylight * 0.84;
    uniforms.deep.value.copy(scratch.deep);
    uniforms.shallow.value.copy(scratch.shallow);
    uniforms.sky.value.copy(scratch.sky);

    const lightBlend=smoothstep(0.18,0.82,daylight);
    scratch.lightDirection.copy(scratch.moonDirection).lerp(scratch.sunDirection,lightBlend);
    scratch.lightDirection.y+=Math.sin(lightBlend*Math.PI)*.6;
    uniforms.lightDirection.value.copy(scratch.lightDirection.normalize());

    renderer.setClearColor(scratch.sky);
    return { phase, nightFactor, daylight, twilight };
  }

  return { update, renderSky, cycleSeconds, dispose(){skyQuad.geometry.dispose();skyMaterial.dispose();skyScene.clear();} };
}
