// The island's orthographic depth is linear. Work in world units throughout,
// including at high zoom and when drawing a full-resolution photograph.
export const resolve = `
varying vec2 at;
uniform sampler2D source,depthMap,previous,waves;
uniform vec2 texel, jitterDelta;
uniform float range,nearPlane,focusDistance,lastFocus,px,clock,history,shutter,day,twilight,cheap;
uniform mat4 inverseVP,lastVP,worldToEye;
uniform vec4 centres[7];
uniform vec3 travel[7];
uniform vec3 haze;
float depth(vec2 p){return texture2D(depthMap,p).r*range+nearPlane;}

float visibility(float z){
  // Choose the shorter derivative at discontinuities so a far background
  // pixel does not tilt the normal at the edge of a roof or a blade of grass.
  vec2 d1=vec2(depth(at+vec2(texel.x,0.)),depth(at+vec2(0.,texel.y)))-z;
  vec2 d2=z-vec2(depth(at-vec2(texel.x,0.)),depth(at-vec2(0.,texel.y)));
  vec3 normal=normalize(vec3(mix(d1,d2,step(abs(d2),abs(d1))),px));
  float radius=clamp(3.35/px,4.,32.);
  vec2 direction=vec2(.7071,.7071);
  float sum=0.;
  float count=cheap>.5?6.:12.;
  for(int i=0;i<12;i++){
    if(float(i)>=count)break;
    float r=(float(i)+.25)/count;
    vec2 delta=round(direction*(1.45+r*r*radius));
    vec3 d=vec3(delta*px,z-depth(at+delta*texel));
    float l=length(d);
    sum+=max(0.,dot(normal,d)/max(l,.001)-.10)*(1.-smoothstep(.3,4.2,l));
    direction=mat2(-.73737,.67549,-.67549,-.73737)*direction;
  }
  return max(.33,1.-2.14*sum/count);
}

// Trace the reflected view ray against the linear depth buffer. The sky
// radiance already in the water is the fallback for occluded/off-screen rays.
vec3 reflectSea(vec3 base,vec3 point,float z){
  vec3 eye=vec3(worldToEye[0].z,worldToEye[1].z,worldToEye[2].z);
  vec2 slopes=(texture2D(waves,point.xz*.026+clock*vec2(.003,-.007)).rg-.5)*.19;
  vec3 normal=normalize(vec3(slopes.x,1.,slopes.y));
  vec3 ray=mat3(worldToEye)*reflect(-eye,normal);
  float f=.025+.975*pow(1.-clamp(dot(eye,normal),0.,1.),5.);
  float dist=.5;
  for(int i=0;i<13;i++){
    float stride=.55+dist*.31;
    dist+=stride;
    vec2 hit=at+ray.xy*(dist/px)*texel;
    if(any(lessThan(hit,vec2(0.)))||any(greaterThan(hit,vec2(1.))))break;
    float gap=z-dist*ray.z-depth(hit);
    if(gap<0. || gap>stride*2.1)continue;
    vec2 fade=smoothstep(vec2(0.),vec2(.06),min(hit,1.-hit));
    vec3 reflected=texture2D(source,hit).rgb;
    return mix(base,reflected,fade.x*fade.y*(1.-smoothstep(12.,50.,dist))*min(.65,f*2.4));
  }
  return base;
}
void main(){
  float raw=texture2D(depthMap,at).r;
  float z=nearPlane+range*raw;
  vec3 point=(inverseVP*vec4(at*2.-1.,raw*2.-1.,1.)).xyz;
  vec3 centre=texture2D(source,at).rgb;
  vec3 color=centre;
  bool land=point.y>.085;
  if(land && raw<.9999) {
    float ao=visibility(z);
    color*=mix(vec3(.06,.105,.21),vec3(1.),ao);
  } else if(abs(point.y)<.085 && length(point.xz)<159. && cheap<.5){
    color=reflectSea(color,point,z);
  }
  // Rigid-body motion in addition to camera motion. Bounds follow the boy,
  // dog, deer and rabbits. Disocclusions and animated foliage reject history.
  vec3 oldPoint=point;
  if(land)for(int i=0;i<7;i++){
    vec3 diff=point-centres[i].xyz;
    diff.y*=.54;
    if(dot(diff,diff)<centres[i].w){oldPoint-=travel[i];break;}
  }
  vec4 prev=lastVP*vec4(oldPoint,1.);
  vec2 oldUV=prev.xy*.5+.5+jitterDelta;
  vec2 velocity=at-oldUV;
  float speed=length(velocity/texel);
  if(history>0. && all(greaterThan(oldUV,vec2(0.))) && all(lessThan(oldUV,vec2(1.)))){
    vec4 prior=texture2D(previous,oldUV);
    float expected=nearPlane+(prev.z*.5+.5)*range;
    float confidence=1.-smoothstep(.09+px,.38+px*4.,abs(prior.a+lastFocus-expected));
    vec3 a=texture2D(source,at+vec2(texel.x,0.)).rgb;
    vec3 b=texture2D(source,at-vec2(texel.x,0.)).rgb;
    vec3 c=texture2D(source,at+vec2(0.,texel.y)).rgb;
    vec3 d=texture2D(source,at-vec2(0.,texel.y)).rgb;
    vec3 lo=min(color,min(min(a,b),min(c,d)));
    vec3 hi=max(color,max(max(a,b),max(c,d)));
    float blend=history*mix(.20,.79,confidence)*mix(1.,.42,smoothstep(.05,4.,speed));
    color=mix(color,clamp(prior.rgb,lo-.012,hi+.012),blend);
  }
  if(shutter>0. && speed>1.7){
    vec2 stepUV=velocity*min(.49,9./speed);
    vec3 integrated=color;
    float weight=1.;
    for(int i=1;i<=5;i++){
      vec2 tap=at-stepUV*(float(i)/5.);
      float w=1.-smoothstep(.32,2.6,abs(depth(tap)-z));
      integrated+=texture2D(source,tap).rgb*w;
      weight+=w;
    }
    color=mix(color,integrated/weight,shutter*smoothstep(1.7,9.,speed));
  }
  gl_FragColor=vec4(color,z-focusDistance);
}`;

export const highlights = `
varying vec2 at;
uniform sampler2D frame;
uniform vec2 texel;
uniform float day;
vec3 bright(vec2 uv){
  vec3 c=texture2D(frame,uv).rgb;
  float peak=max(c.r,max(c.g,c.b));
  float threshold=.42+day*.66;
  return c*smoothstep(threshold*.57,threshold*1.65,peak);
}
void main(){
  vec2 d=texel*1.07;
  gl_FragColor=vec4(.25*(bright(at+d)+bright(at-d)+bright(at+vec2(d.x,-d.y))+bright(at+vec2(-d.x,d.y))),1.);
}`;

export const glow = `
varying vec2 at;
uniform sampler2D brightMap;
uniform vec2 texel;
void main(){
  vec3 sum=texture2D(brightMap,at).rgb*2.;
  vec2 r=vec2(.73,.68);
  for(int i=0;i<16;i++){
    sum+=texture2D(brightMap,at+r*texel*(4.+float(i)*1.45)).rgb;
    r=mat2(-.73737,.67549,-.67549,-.73737)*r;
  }
  gl_FragColor=vec4(sum/18.,1.);
}`;

export const finish = `
varying vec2 at;
uniform sampler2D frame,glowMap;
uniform vec2 texel;
uniform float amount,day,twilight,px;
uniform vec3 haze;
void main(){
  vec4 image=texture2D(frame,at);
  float focus=texture2D(frame,vec2(.5)).a;
  float distanceToFocus=abs(image.a-focus);
  float blur=amount*smoothstep(.75,52.,distanceToFocus);
  vec3 color=image.rgb;
  if(blur>.01){
    vec2 ray=vec2(.88,.475);
    for(int i=1;i<=24;i++){
      vec2 delta=ray*sqrt(float(i)/24.)*blur*.009*texel/texel.y;
      color+=texture2D(frame,at+delta).rgb;
      ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
    }
    color/=25.;
  }
  float aerial=smoothstep(7.,163.,image.a+13.);
  vec3 mist=mix(haze,vec3(.77,.66,.50),twilight*.35);
  color=mix(color,mist,aerial*(.057+.058*twilight)*day);
  vec3 bloom=texture2D(glowMap,at).rgb;
  color+=bloom*mix(.44,.14,day);
  // Preserve clean whites in daylight and split warm highlights from blue shadows.
  float luma=dot(color,vec3(.2126,.7152,.0722));
  vec3 shade=mix(vec3(.88,.981,1.034),vec3(1.055,1.01,.946),smoothstep(.02,.78,luma));
  color*=mix(vec3(.84,.935,1.18),shade,day);
  color*=mix(vec3(1.),vec3(1.52,.93,.72),twilight*smoothstep(.06,.6,luma));
  // Restore the fine edges lost to reconstruction without ringing around silhouettes.
  if(blur<.01){
    vec3 average=.25*(texture2D(frame,at+vec2(texel.x,0.)).rgb+texture2D(frame,at-vec2(texel.x,0.)).rgb+
      texture2D(frame,at+vec2(0.,texel.y)).rgb+texture2D(frame,at-vec2(0.,texel.y)).rgb);
    color+=clamp((image.rgb-average)*.19,-.06*color,.11*color);
  }
  vec2 p=at-.5;
  color*=1.05-.53*dot(p,p);
  gl_FragColor=vec4(max(vec3(0.),color),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
