import { advance, contact, duration, keepInView, launch, shapes, type Pair } from "./bubbles";
import { createCanvasGlass } from "./canvas";
import type { GlassRenderer, Lens } from "./optics";
import { createWebGPU } from "./webgpu";

type Phase = "drifting" | "merging" | "open" | "splitting";

export function mountGlass(stage: HTMLDivElement, dialog: HTMLDialogElement) {
  const source = stage.closest("main")?.querySelector<HTMLCanvasElement>(".liquid-flow-canvas");
  if (!source) return;
  const buttons = stage.querySelectorAll("button");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let renderer: GlassRenderer | undefined;
  let disposed = false;
  let width = 0;
  let height = 0;
  let scale = 1;
  let frame = 0;
  let lastDraw = 0;
  let pair: Pair;
  let panel: Lens;
  let anchor = { x: 0, y: 0 };
  let phase: Phase = "drifting";
  let progress = 0;

  function setPhase(next: Phase) {
    phase = next;
    stage.dataset.phase = next;
    dialog.toggleAttribute("data-ready", next === "open");
  }

  function measurePanel() {
    const rect = dialog.getBoundingClientRect();
    const bounds = stage.getBoundingClientRect();
    panel = {
      x: rect.left - bounds.left + rect.width / 2,
      y: rect.top - bounds.top + rect.height / 2,
      halfWidth: rect.width / 2, halfHeight: rect.height / 2,
      radius: parseFloat(getComputedStyle(dialog).borderTopLeftRadius),
    };
  }

  function merge(index?: number) {
    if (phase !== "drifting" || !pair) return;
    const [a, b] = pair;
    anchor = index === undefined
      ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      : { x: pair[index].x, y: pair[index].y };
    progress = index === undefined ? contact : 0;
    setPhase("merging");
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    measurePanel();
    requestFrame();
  }

  function split() {
    if (dialog.open || phase === "drifting" || phase === "splitting") return;
    if (phase === "open") {
      pair = launch(width, height, true);
      anchor = { x: width / 2, y: height / 2 };
    } else {
      // If dismissed mid-merge, retrace the current path and coast apart.
      pair.forEach(bubble => {
        bubble.vx = -bubble.vx;
        bubble.vy = -bubble.vy;
      });
    }
    setPhase("splitting");
    requestFrame();
  }

  function tick(time: number) {
    frame = 0;
    if (!renderer || document.hidden || !source || !width || !height) return;
    const elapsed = lastDraw ? Math.min(64, time - lastDraw) : 0;
    // Limit readback work on browsers using the Canvas compatibility path.
    if (renderer.hardware || !lastDraw || elapsed >= 1000 / 32 || motion.matches) {
      lastDraw = time;
      if (phase === "drifting" && !motion.matches && advance(pair, width, height, elapsed / 1000)) {
        merge();
      } else if (phase === "merging") {
        progress = motion.matches ? 1 : Math.min(1, progress + elapsed / duration);
        if (progress === 1) setPhase("open");
      } else if (phase === "splitting") {
        progress = motion.matches ? 0 : Math.max(0, progress - elapsed / duration);
        if (progress === 0) setPhase("drifting");
      }

      if (phase === "drifting") {
        buttons.forEach((button, i) => {
          const { x, y, radius } = pair[i];
          button.style.transform = `translate3d(${x - radius}px, ${y - radius}px, 0)`;
        });
      }
      const lenses = shapes(pair, anchor, panel, progress);
      if (progress > 0 && progress < 1) {
        for (const lens of lenses) keepInView(lens, width, height);
      }
      renderer.draw(source, lenses, scale);
    }
    if (!motion.matches) requestFrame();
  }

  function requestFrame() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(tick);
  }

  function resize() {
    if (!renderer || !stage.clientWidth || !stage.clientHeight) return;
    const resized = width !== stage.clientWidth || height !== stage.clientHeight;
    width = stage.clientWidth;
    height = stage.clientHeight;
    const ratio = Math.min(window.devicePixelRatio, 2, Math.sqrt(2_600_000 / (width * height)));
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (renderer.canvas.width !== w || renderer.canvas.height !== h) {
      renderer.canvas.width = w;
      renderer.canvas.height = h;
      lastDraw = 0;
    }
    if (resized) {
      pair = launch(width, height, phase === "splitting");
      anchor = { x: width / 2, y: height / 2 };
      scale = Math.max(0.32, pair[0].radius / 135);
      buttons.forEach((button, i) => {
        button.style.width = button.style.height = `${pair[i].radius * 2}px`;
      });
    }
    if (dialog.open) measurePanel();
    requestFrame();
  }

  function setRenderer(next: GlassRenderer) {
    if (disposed) {
      next.dispose();
      return;
    }
    renderer?.canvas.remove();
    renderer?.dispose();
    renderer = next;
    next.canvas.setAttribute("aria-hidden", "true");
    stage.prepend(next.canvas);
    setPhase(phase);
    resize();
  }

  function fallback() {
    if (!disposed) setRenderer(createCanvasGlass());
  }

  const events = new AbortController();
  const options = { signal: events.signal };
  buttons.forEach((button, index) => button.addEventListener("click", () => merge(index), options));
  dialog.addEventListener("close", split, options);
  motion.addEventListener("change", requestFrame, options);
  document.addEventListener("visibilitychange", requestFrame, options);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  observer.observe(dialog);
  createWebGPU(fallback).then(gpu => gpu ? setRenderer(gpu) : fallback()).catch(fallback);

  return () => {
    disposed = true;
    events.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
    renderer?.dispose();
    renderer?.canvas.remove();
  };
}
