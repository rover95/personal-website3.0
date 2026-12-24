import type { CSSProperties } from "react";
import { HomeLiquidNav } from "@/components/HomeLiquidNav";
import { FlowTextCanvas } from "@/components/FlowTextCanvas";
import { homeVisualConfig } from "@/components/homeVisualConfig";
import "./home.css";

export default function Home() {
  const homeStyle = { "--home-canvas-bg": homeVisualConfig.canvas.backgroundColor } as CSSProperties;
  return (
    <main className="liquid-home" style={homeStyle}>
      <h1 className="sr-only">rover95 的个人网站</h1>
      <FlowTextCanvas className="liquid-flow-canvas" colorFlowSpeed={homeVisualConfig.flowText.colorSpeed} />
      <HomeLiquidNav />
      <noscript><span className="home-static-mark" aria-hidden="true">Rovelast</span></noscript>
    </main>
  );
}
