import * as THREE from 'three';

// A flat orthographic sea with moving capillary normals. Depth is sampled from
// the same elevation grid that carries the island, including its inland bays.
export function seaMaterial(time, terrainHeightMap) {
  return new THREE.ShaderMaterial({
    uniforms: {
      time,
      terrainHeightMap: { value: terrainHeightMap },
      waves: { value: null },
      grain: { value: null },
      panorama: { value: null },
      shallow: { value: new THREE.Color() },
      deep: { value: new THREE.Color() },
      sky: { value: new THREE.Color() },
      daylight: { value: 1 },
      twilight: { value: 0 },
      lightDirection: { value: new THREE.Vector3() },
    },
    vertexShader: `varying vec3 worldPosition;
      void main(){
        vec4 wp=modelMatrix*vec4(position,1.);
        worldPosition=wp.xyz;
        gl_Position=projectionMatrix*viewMatrix*wp;
      }`,
    fragmentShader: `uniform sampler2D terrainHeightMap,waves,grain,panorama;
      uniform float time,daylight,twilight;
      uniform vec3 shallow,deep,sky,lightDirection;
      varying vec3 worldPosition;
      const float pi=3.14159265;
      void main(){
        vec2 p=worldPosition.xz, local=p/1.5;
        vec2 uv=clamp((local+vec2(100.,78.))/vec2(200.,156.),0.,1.);
        vec2 bytes=texture2D(terrainHeightMap,(uv*vec2(280.,220.)+.5)/vec2(281.,221.)).rg;
        float h=dot(bytes,vec2(65280.,255.))/65535.*64.-16.;
        float r=length(local/vec2(76.,53.));
        float depth=max(0.,-h*1.33)+max(0.,r-1.2)*13.;
        vec3 v=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
        vec3 light=normalize(lightDirection);
        vec2 axis=normalize(v.xz);
        vec2 q=vec2(dot(p,axis.yx*vec2(1.,-1.)),dot(p,axis));
        vec2 broad=texture2D(grain,p*.003+time*.0009).rb;
        vec2 wind=vec2(.6*p.x+.8*p.y,.8*p.x-.6*p.y);
        broad.x=mix(broad.x,texture2D(grain,wind*.0068+time*.0005).r,.48);
        vec2 swell=texture2D(waves,p*.008+time*vec2(.0028,-.0043)).rg-.5;
        vec2 chop=texture2D(waves,p*.023+time*vec2(-.004,.006)+swell*.09).rg-.5;
        vec2 ripple=texture2D(waves,p.yx*.058+time*vec2(.006,.011)).rg-.5;
        vec2 slope=.17*swell+.145*chop+.119*ripple;
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        vec3 ref=reflect(-v,n);
        vec2 probe=vec2(atan(ref.z,ref.x)/(2.*pi)+.5,asin(ref.y)/pi+.5);
        vec3 clouds=min(vec3(2.3),texture2D(panorama,probe).rgb);
        float fresnel=.0204+.9796*pow(1.-clamp(dot(v,n),0.,1.),5.);
        float edgeNoise=texture2D(grain,p*.036+swell*.19).r;
        float lagoon=exp(-depth*(.096+.032*broad.x));
        vec3 scatter=mix(deep,shallow,lagoon);
        scatter*=.55+.8*broad.x+.17*edgeNoise+.23*(swell.y+chop.y);
        vec3 sand=vec3(.42,.86,.64)*daylight;
        vec3 transmittance=exp(-depth*vec3(.94,.63,.73));
        vec3 color=mix(scatter,sand,transmittance*.81);
        // Two travelling interference patterns, attenuated below the photic zone.
        float caustic=1.-smoothstep(.007,.058,abs(swell.x+chop.y*.57+ripple.x*.22));
        color+=vec3(.29,.89,.89)*caustic*lagoon*.093*daylight;
        vec3 reflection=sky*(.46+.28*clouds);
        color=mix(color,reflection,fresnel);
        // A broad reflected sky and wind-stretched flecks on a distant sun path.
        vec3 sunTint=mix(vec3(.4,.65,1.),mix(vec3(1.,.9,.62),vec3(1.,.51,.16),twilight),daylight);
        vec3 halfVec=normalize(v+light);
        float nv=max(.01,dot(n,v)),nl=max(.01,dot(n,light));
        float nh=max(.0,dot(n,halfVec));
        float a2=.012;
        float d=a2/(pi*pow(nh*nh*(a2-1.)+1.,2.));
        float F=.02+.98*pow(1.-max(.0,dot(v,halfVec)),5.);
        color+=sunTint*d*F*nl/(4.*(nv*.94+.06)*(nl*.94+.06));
        float track=q.x-dot(light.xz,axis.yx*vec2(1.,-1.))*94.;
        float farSea=smoothstep(-5.,160.,-q.y);
        float band=exp(-abs(track+12.*swell.x)*.034)*farSea;
        float glint=smoothstep(.678,.90,texture2D(grain,q*vec2(.019,.09)+time*.026+swell*.034,-1.5).b+.33*chop.y);
        color+=sunTint*(band*(.14+glint*6.)*(1.+twilight*1.4)+glint*.065)*daylight;
        color=mix(color,sky,.045*farSea*farSea);
        // Thin, broken wash lines progress toward the actual waterline.
        float breaker=depth+.88*(edgeNoise-.5)+.33*chop.x;
        float crest=abs(fract(breaker*.42+time*.115)-.5);
        float width=max(.028,fwidth(breaker)*.36);
        float lace=1.-smoothstep(0.,width,crest);
        float foam=(1.-smoothstep(.03,.67,breaker))*.9+lace*(1.-smoothstep(.5,6.,depth))*.68;
        color=mix(color,vec3(.83,1.06,1.16)*daylight*daylight,clamp(foam*(.82+ripple.x),0.,.95));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
