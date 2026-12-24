import { floorHeight, walkable, type PlanPoint } from "./galleryPlan";

const walkSpeed=4.95, runSpeed=9.6;
const gravity=12, jumpSpeed=4.32; // 0.78 m high, 0.72 s from floor to floor.
export type Movement={lift:number; velocity:number; running:boolean};

export function airborne(p:PlanPoint,m:Movement) {
  return m.velocity!==0||m.lift>floorHeight(p.x,p.z);
}

export function jump(p:PlanPoint,m:Movement) {
  if(airborne(p,m))return false;
  m.velocity=jumpSpeed;
  return true;
}

// Advance in small steps so running on a slow frame still respects walls and benches.
export function moveVisitor(p:PlanPoint & {yaw:number},m:Movement,held:ReadonlySet<string>,dt:number) {
  const right=Number(held.has("e"))-Number(held.has("w"));
  const forward=Number(held.has("n"))-Number(held.has("s"));
  const steps=Math.max(1,Math.ceil(dt*60));
  const step=dt/steps;
  const stride=step*(m.running?runSpeed:walkSpeed)/Math.max(1,Math.hypot(right,forward));
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  const dx=(c*right-s*forward)*stride, dz=(-s*right-c*forward)*stride;
  for(let i=0;i<steps;i++){
    if(dx&&walkable(p.x+dx,p.z,m.lift))p.x+=dx;
    if(dz&&walkable(p.x,p.z+dz,m.lift))p.z+=dz;
    const ground=floorHeight(p.x,p.z);
    m.lift+=(m.velocity-gravity*step/2)*step;
    m.velocity-=gravity*step;
    if(m.lift<=ground){
      m.lift=ground;
      m.velocity=0;
    }
  }
}
