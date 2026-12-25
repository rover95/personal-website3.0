import type { Metadata } from "next";
import IslandScene from "@/components/windlands/IslandScene";

export const metadata: Metadata = {
  title: "风起之岛 · WINDLANDS",
  description: "在随本地时间流转的山野溪谷里散步、拍照和专注，沿着溪流与山路探访木屋、影廊和观星台。",
};

export default function WindlandsPage() {
  return (
    <main className="fixed inset-0 overflow-hidden bg-[#6ac3d5]" aria-label="风起之岛">
      <IslandScene />
    </main>
  );
}
