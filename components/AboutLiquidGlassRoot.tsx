"use client";

import type { GlassConfig } from "@ybouane/liquidglass";
import { useEffect, useRef } from "react";

type LiquidGlassInstance = {
  destroy: () => void;
};

const buttonConfig = {
  bevelMode: 0,
  blurAmount: 0.26,
  brightness: 0,
  button: true,
  chromAberration: 0.05,
  cornerRadius: 34,
  distortion: 0.1,
  edgeHighlight: 0.05,
  floating: true,
  fresnel: 1,
  opacity: 0.98,
  refraction: 0.69,
  saturation: 0,
  shadowOffsetY: 12,
  shadowOpacity: 0.3,
  shadowSpread: 10,
  specular: 0,
  tintStrength: 0.02,
  zRadius: 40,
} satisfies Partial<GlassConfig>;

export function AboutLiquidGlassRoot({ children }: { children: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const button = buttonRef.current;

    if (!root || !button) {
      return;
    }

    let disposed = false;
    let instance: LiquidGlassInstance | null = null;

    button.dataset.config = JSON.stringify(buttonConfig);

    void import("@ybouane/liquidglass").then(({ LiquidGlass }) => {
      if (disposed) return;

      LiquidGlass.init({
        root,
        glassElements: [button],
        defaults: buttonConfig,
      }).then((createdInstance) => {
        if (disposed) {
          createdInstance.destroy();
          return;
        }

        instance = createdInstance;
      });
    });

    return () => {
      disposed = true;
      instance?.destroy();
    };
  }, []);

  return (
    <div ref={rootRef} className="about-liquid-root">
      <div className="about-liquid-content">{children}</div>
      <button ref={buttonRef} className="about-liquid-button" type="button">
        <span className="about-liquid-button-kicker">DRAG</span>
        <span className="about-liquid-button-label">Liquid Glass</span>
      </button>
    </div>
  );
}
