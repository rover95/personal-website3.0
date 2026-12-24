import type { Metadata } from "next";
import IslandScene from "@/components/windlands/IslandScene";

export const metadata: Metadata = {
  title: "风起之岛 · WINDLANDS",
  description: "在昼夜流转的卡通山岛中漫步，沿自然山路探索海湾、松林与山顶巨石祭坛。",
};

export default function WindlandsPage() {
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#6ac3d5]" aria-label="风起之岛">
      <IslandScene />
    </main>
  );
}
