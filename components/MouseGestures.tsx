"use client";

import { useEffect } from "react";

export function MouseGestures() {
  useEffect(() => {
    const controller = new AbortController();
    const options = { capture: true, passive: false, signal: controller.signal };
    // Leave the events available to the scene controls and native text editors.
    function guard(event: MouseEvent) {
      const el = event.target;
      if (!event.cancelable || !(el instanceof Element)) return;
      if (el.closest("input, textarea, select, [contenteditable=true]")) return;
      if (event instanceof PointerEvent && event.pointerType === "touch") return;
      if (event.button === 1 && el.closest("a[href]")) return;
      if (event.type === "dragstart") {
        if (el.closest("img, a[href], canvas")) event.preventDefault();
      } else if (event.type === "contextmenu" || event.button > 0 || event.buttons & 30) {
        event.preventDefault();
      }
    }
    for (const type of [
      "pointerdown",
      "pointerup",
      "mousedown",
      "mouseup",
      "auxclick",
      "contextmenu",
      "dragstart",
    ] as const) {
      window.addEventListener(type, guard, options);
    }
    function drag(event: MouseEvent) {
      if (event.buttons & 30) guard(event);
    }
    window.addEventListener("pointermove", drag, options);
    window.addEventListener("mousemove", drag, options);
    window.addEventListener("wheel", drag, options);
    return () => controller.abort();
  }, []);
  return null;
}
