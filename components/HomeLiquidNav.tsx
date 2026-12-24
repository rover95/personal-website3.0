"use client";

import Link from "next/link";
import { useEffect, useRef, type CSSProperties } from "react";
import { navItems } from "./navItems";
import { mountGlass } from "./liquid-glass/stage";
import "./home-liquid-nav.css";

export function HomeLiquidNav() {
  const stage = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (stage.current && dialog.current) return mountGlass(stage.current, dialog.current);
  }, []);

  return (
    <>
      <div className="liquid-stage" ref={stage}>
        {["大", "小"].map(size => (
          <button
            key={size}
            className="liquid-index-trigger"
            type="button"
            aria-label={`点击${size}气泡或拖到另一个气泡上打开站点导航`}
            aria-haspopup="dialog"
            aria-controls="liquid-index"
          />
        ))}
      </div>
      <dialog
        id="liquid-index"
        ref={dialog}
        className="liquid-index"
        aria-label="站点导航"
        onClick={event => event.currentTarget.close()}
      >
        <div className="liquid-index-card">
          <div className="liquid-index-inner">
            <span className="sr-only" tabIndex={-1}>点击空白处或按 Escape 将菜单分成两个气泡</span>
            <nav aria-label="站点导航">
              <ul className="liquid-index-list">
                {navItems.map(({ href, label }, index) => (
                  <li key={href} style={{ "--liquid-item": index } as CSSProperties}>
                    <Link href={href} aria-current={href === "/" ? "page" : undefined} className="liquid-index-link">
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
