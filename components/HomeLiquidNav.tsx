"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { navItems } from "./navItems";
import "./home-liquid-nav.css";

function LiquidRefraction({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;

    const lens = ref.current;
    const source = lens?.closest("main")?.querySelector<HTMLCanvasElement>(".liquid-flow-canvas");
    const ctx = lens?.getContext("2d");
    if (!lens || !source || !ctx) return;

    const viewport = lens.closest("dialog");
    const stage = source.parentElement;
    if (!viewport || !stage) return;

    // Work at a deliberately low optical resolution: the frosted surface
    // needs no ink detail, and only this small buffer is read back by the CPU.
    const backing = document.createElement("canvas");
    const ink = backing.getContext("2d", { willReadFrequently: true });
    if (!ink) return;

    let frame = 0;
    let previousTime = -Infinity;
    let width = 0;
    let height = 0;
    let stageWidth = 0;
    let stageHeight = 0;
    let image: ImageData | undefined;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function resize() {
      if (!lens || !viewport || !stage || !ctx) return;
      width = viewport.clientWidth;
      height = viewport.clientHeight;
      stageWidth = stage.clientWidth;
      stageHeight = stage.clientHeight;
      lens.width = backing.width = Math.max(1, Math.round(width * .29));
      lens.height = backing.height = Math.max(1, Math.round(height * .29));
      image = ctx.createImageData(lens.width, lens.height);
    }

    function draw(time: number) {
      if (!lens || !source || !ctx || !ink || !image || !stageWidth || !stageHeight || !source.width || !source.height) return;
      const columns = backing.width;
      const rows = backing.height;
      const sx = source.width / stageWidth;
      const sy = source.height / stageHeight;
      ink.clearRect(0, 0, columns, rows);
      ink.drawImage(source, (stageWidth - width) * sx / 2, (stageHeight - height) * sy / 2, width * sx, height * sy, 0, 0, columns, rows);
      const original = ink.getImageData(0, 0, columns, rows).data;
      const result = image.data;
      const drift = motion.matches ? 0 : Math.sin(time / 1020);
      const midX = (columns - 1) / 2;
      const midY = (rows - 1) / 2;
      const pixel = (x: number, y: number) => {
        const ix = Math.max(0, Math.min(columns - 1, Math.round(x)));
        const iy = Math.max(0, Math.min(rows - 1, Math.round(y)));
        return (iy * columns + ix) * 4;
      };

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const nx = (x - midX) / Math.max(1, midX);
          const ny = (y - midY) / Math.max(1, midY);
          const edge = Math.pow(Math.max(Math.abs(nx), Math.abs(ny)), 2);
          const centerX = x - nx * (2 + edge * 5);
          const centerY = y - ny * (1 + edge * 5) + drift * (1 - nx * nx) * .85;
          const split = 1 + 4.6 * edge;
          const dx = nx * split;
          const dy = ny * split;
          const r = pixel(centerX - dx, centerY - dy);
          const g = pixel(centerX, centerY);
          const b = pixel(centerX + dx, centerY + dy);
          const output = (y * columns + x) * 4;
          // Each channel looks back through its own curved ray. Weight RGB by
          // source coverage so optically empty pixels don't create colored noise.
          const ra = original[r + 3];
          const ga = original[g + 3];
          const ba = original[b + 3];
          const alpha = Math.max(ra, ga, ba);
          result[output] = alpha ? (original[r] * ra) / alpha : 0;
          result[output + 1] = alpha ? (original[g + 1] * ga) / alpha : 0;
          result[output + 2] = alpha ? (original[b + 2] * ba) / alpha : 0;
          result[output + 3] = alpha;
        }
      }

      ctx.putImageData(image, 0, 0);
    }

    function tick(time: number) {
      if (time - previousTime >= 30 || motion.matches) {
        draw(time);
        previousTime = time;
      }
      if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }

    function restart() {
      cancelAnimationFrame(frame);
      previousTime = -Infinity;
      // Let the source canvas paint first after a resize or motion change.
      if (!document.hidden) frame = requestAnimationFrame(tick);
    }

    const observer = new ResizeObserver(() => {
      resize();
      restart();
    });
    observer.observe(stage);
    observer.observe(viewport);
    resize();
    restart();
    motion.addEventListener("change", restart);
    document.addEventListener("visibilitychange", restart);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", restart);
      document.removeEventListener("visibilitychange", restart);
    };
  }, [active]);

  return <canvas ref={ref} className="liquid-index-refraction" aria-hidden="true" />;
}

export function HomeLiquidNav() {
  const dialog = useRef<HTMLDialogElement>(null);
  const focusTarget = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  function showMenu() {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    panel.showModal();
    focusTarget.current?.focus({ preventScroll: true });
    setOpen(true);
  }

  function closeMenu() {
    dialog.current?.close();
  }

  return (
    <>
      <button
        className="liquid-index-trigger"
        type="button"
        aria-label="打开站点导航"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="liquid-index"
        onClick={showMenu}
      />
      <dialog
        id="liquid-index"
        ref={dialog}
        className="liquid-index"
        aria-label="站点导航"
        onClose={() => {
          if (!dialog.current?.open) setOpen(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeMenu();
        }}
      >
        <div className="liquid-index-card">
          <span className="liquid-index-optic" aria-hidden="true" />
          <LiquidRefraction active={open} />
          <span className="liquid-index-rim" aria-hidden="true" />
          <div className="liquid-index-inner">
            <span className="sr-only" ref={focusTarget} tabIndex={-1}>按 Escape 关闭导航</span>
            <nav aria-label="站点导航">
              <ul className="liquid-index-list">
                {navItems.map(({ href, label }, index) => (
                  <li key={href} style={{ "--liquid-item": index } as CSSProperties}>
                    <Link href={href} aria-current={href === "/" ? "page" : undefined} className="liquid-index-link" onClick={closeMenu}>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </dialog>
      <noscript>
        <nav className="liquid-index-noscript" aria-label="站点导航">
          {navItems.map(({ href, label }) => <a key={href} href={href}>{label}</a>)}
        </nav>
      </noscript>
    </>
  );
}
