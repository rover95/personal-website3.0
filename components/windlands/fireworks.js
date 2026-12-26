import * as THREE from 'three';

// Time of burst, centre above the island, speed and the two colours of each shell.
const shells = [
  [2.23, -17, 58, 23, 0xff9940, 0xffed98],
  [2.85, 19, 64, 24, 0x47e9ff, 0xd2fcff],
  [3.54, 3, 74, 21, 0xff6688, 0xffd3cb],
  [4.32, -30, 62, 19, 0xc281ff, 0xffabe5],
  [4.64, 29, 55, 19, 0xff892e, 0xffda77],
  [5.44, 10, 69, 24, 0x2cfbcb, 0x9adaff],
  [5.64, -10, 68, 28, 0xff8030, 0xffdf69],
];

export function createFireworks(world) {
  // Store trails as delayed samples of the same trajectory, independent of frame rate.
  const positions = [],
    velocity = [],
    timing = [],
    colors = [];
  const tint = new THREE.Color();
  for (const [at, x, y, speed, outer, inner] of shells) {
    for (let i = 0; i <= 134; i++) {
      const launch = i === 0,
        a = i * 2.39996,
        h = 1 - i / 67;
      const v = speed * (0.78 + 0.22 * Math.cos(i * 31.7)),
        r = Math.sqrt(1 - h * h) * v;
      tint.set(i % 4 ? outer : inner);
      if (launch) tint.set(0xffe096);
      for (let j = 0; j < (launch ? 36 : 15); j++) {
        positions.push(x, y, -22);
        velocity.push(r * Math.cos(a), h * v, r * Math.sin(a));
        timing.push(at, j, launch ? 0 : 1.55 + 0.58 * Math.sin(i * 1.39));
        colors.push(tint.r, tint.g, tint.b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, data] of Object.entries({ position: positions, velocity, timing, tint: colors }))
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float clock;
      attribute vec3 velocity,timing,tint;
      varying vec4 light;
      void main(){
        bool rocket=timing.z==0.;
        float j=timing.y;
        float t=clock-timing.x-j*(rocket?.009:.017);
        float fade=exp(-j*(rocket?.087:.22));
        vec3 p=position;
        if(rocket){
          float u=clamp(1.+t/.91,0.,1.);
          p.x=mix(-18.,position.x,u);
          p.y=mix(12.,position.y,u*(1.4-.4*u));
          p.z=mix(-34.,position.z,u);
          if(t>0.||t<-.91)fade=0.;
        }else{
          if(t<0.||t>timing.z)fade=0.;
          t=max(t,0.);
          p+=velocity*(1.-exp(-.95*t))/.95;
          p.y-=5.6*t*t;
          fade*=(1.-smoothstep(.36,timing.z,t))*(.86+.14*cos(21.*t+velocity.z));
        }
        light=vec4(mix(tint,vec3(1.),.24*fade),fade);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=fade<=0.?1.:(rocket?13.:9.)*(.51+fade);
      }`,
    fragmentShader: `
      varying vec4 light;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float falloff=exp(-r*r*27.)+.24*exp(-r*r*5.);
        gl_FragColor=vec4(light.rgb,light.a*falloff);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  world.add(points);
  return (t) => {
    points.visible = t > 1.3 && t < 8.05;
    material.uniforms.clock.value = t;
  };
}
