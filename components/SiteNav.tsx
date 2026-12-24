"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import "./site-nav.css";

import { navItems } from "./navItems";

export function SiteNav() {
  const pathname = usePathname();
  if (pathname === "/" || pathname === "/photography" || pathname.startsWith("/photography/")) return null;

  return (
    <header className="prism-header">
      <nav className="prism-nav" aria-label="站点导航">
        <svg className="prism-defs" width="0" height="0" aria-hidden="true" focusable="false">
          <defs>
            <filter id="prism-ink" x="-25%" y="-60%" width="150%" height="220%">
              <feTurbulence baseFrequency=".019 .081" numOctaves="2" seed="7" type="fractalNoise" result="refraction" />
              <feDisplacementMap in="SourceGraphic" in2="refraction" scale="13" xChannelSelector="R" yChannelSelector="B" />
            </filter>
          </defs>
        </svg>
        <span className="prism-shell-light" aria-hidden="true" />
        <ul className="prism-rail">
          {navItems.map(({ href, label, english, tone, edge, icon }) => {
            const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
            return (
              <li key={href} style={{ "--prism-tone": tone, "--prism-edge": edge } as CSSProperties}>
                <Link href={href} aria-current={active ? "page" : undefined} className="prism-link">
                  <span className="prism-link-ink" aria-hidden="true" />
                  <svg className="prism-link-symbol" viewBox="0 0 16 15" width="16" height="15" fill="none" aria-hidden="true">
                    <path d={icon} stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="prism-link-label">{label}</span>
                  <span className="prism-link-english" lang="en" aria-hidden="true">{english}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
