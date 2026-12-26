import { Vector3 } from 'three';

// Tiny silhouettes need a minimum tap radius when looking at the whole island.
// Mesh hits take priority at close range, even when two silhouettes overlap.
export function pickActor(actors, camera, raycaster, event, occluder, width, height) {
  const screen = new Vector3();
  const px = (width * camera.zoom) / (camera.right - camera.left);
  let best = null,
    score = Infinity;
  for (const actor of actors) {
    const { group, radius } = actor;
    if (!group.visible) continue;
    screen.copy(group.position);
    screen.y += actor.height * 0.5;
    group.parent.localToWorld(screen);
    const depth = screen.distanceTo(raycaster.ray.origin);
    screen.project(camera);
    if (screen.z < -1 || screen.z > 1) continue;
    const dx = (screen.x + 1) * width * 0.5 - event.clientX;
    const dy = (1 - screen.y) * height * 0.5 - event.clientY;
    const reach = Math.max(event.pointerType === 'touch' ? 21 : 11, radius * px * 1.5);
    const distance = Math.hypot(dx, dy);
    if (distance > Math.max(reach, px * 1.5 * (radius + actor.height * 0.67))) continue;
    const hit = raycaster.intersectObject(group, true)[0];
    if (hit ? hit.distance > occluder : distance > reach || depth > occluder + radius * 1.5) continue;
    const rank = hit ? hit.distance - camera.far : distance;
    if (rank >= score) continue;
    score = rank;
    const forward = camera.getWorldDirection(screen);
    const away = Math.atan2(forward.x, forward.z) + Math.atan2(-dx, Math.max(3, -dy + reach * 0.28));
    best = { actor, away };
  }
  return best;
}
