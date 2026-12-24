import type { AreaId } from "./galleryPlan";

export type GallerySection = "林间" | "行旅" | "暮色";

export type GalleryWork = {
  id: number;
  room: AreaId;
  section: GallerySection;
  aspect: number;
  alt: string;
  position: [number, number, number];
  yaw: number;
  maxSize: [number, number];
};

const west = Math.PI / 2;
const east = -west;

// Chronological asset IDs are stable. This order is the exhibition's walking route.
export const galleryWorks: GalleryWork[] = [
  { id: 1, room: "west", section: "林间", aspect: 755 / 1024, alt: "林间小径上的人影", position: [-13.86, 1.93, 2.0], yaw: west, maxSize: [2.3, 2.3] },
  { id: 2, room: "west", section: "林间", aspect: 1024 / 668, alt: "日光与花枝间的人像", position: [-10, 1.91, 5.86], yaw: Math.PI, maxSize: [3.35, 2.05] },
  { id: 3, room: "west", section: "林间", aspect: 684 / 1024, alt: "深林里手提明灯的红衣人物", position: [-13.86, 1.95, -2.3], yaw: west, maxSize: [2.15, 2.4] },
  { id: 4, room: "west", section: "林间", aspect: 684 / 1024, alt: "夜色里的树影与山谷灯光", position: [-10.91, 1.95, -4.86], yaw: 0, maxSize: [2.15, 2.35] },
  { id: 5, room: "east", section: "行旅", aspect: 1024 / 588, alt: "云影下被照亮的绿色山坡", position: [14.86, 2.0, -2.7], yaw: east, maxSize: [3.35, 1.9] },
  { id: 6, room: "east", section: "行旅", aspect: 1024 / 660, alt: "浓云下向远处延伸的山谷", position: [14.86, 2.0, 1.35], yaw: east, maxSize: [3.3, 1.95] },
  { id: 7, room: "east", section: "行旅", aspect: 645 / 1024, alt: "街巷里的人群与着红袍的行人", position: [8.0, 1.95, 5.86], yaw: Math.PI, maxSize: [2.1, 2.35] },
  { id: 8, room: "east", section: "行旅", aspect: 1024 / 684, alt: "岩壁旁的人影与摩托车", position: [11.75, 1.96, -4.86], yaw: 0, maxSize: [3.25, 1.9] },
  { id: 9, room: "east", section: "行旅", aspect: 1024 / 643, alt: "高原景色前的两个人", position: [14.86, 1.95, 4.52], yaw: east, maxSize: [2.4, 1.67] },
  { id: 11, room: "east", section: "行旅", aspect: 704 / 1024, alt: "伸向群山的公路与白云", position: [12.24, 1.95, 5.86], yaw: Math.PI, maxSize: [2.1, 2.34] },
  { id: 10, room: "north", section: "暮色", aspect: 1, alt: "蓝灰色天空下的橙色沙丘", position: [-5.28, 1.98, -16.86], yaw: 0, maxSize: [2.4, 2.38] },
  { id: 12, room: "north", section: "暮色", aspect: 1024 / 684, alt: "星河下的地平线与孤立人影", position: [5.33, 1.98, -16.86], yaw: 0, maxSize: [3.25, 2.15] },
  { id: 13, room: "north", section: "暮色", aspect: 1024 / 684, alt: "暮光下层层叠叠的山峰", position: [0, 2.12, -16.86], yaw: 0, maxSize: [4.78, 2.92] },
];

export const photoSrc = (id: number, variant: "hq" | "modal" = "hq") =>
  `/photography/${variant}/photo-${String(id).padStart(2, "0")}.webp`;
