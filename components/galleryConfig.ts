import type { AreaId } from "./galleryPlan";

export type GallerySection = "序章" | "中庭" | "林间" | "行旅" | "暮色";

export type GalleryWork = {
  id: number;
  room: AreaId;
  section: GallerySection;
  aspect: number;
  title: string;
  alt: string;
  position: [number, number, number];
  yaw: number;
  maxSize: [number, number];
};

const west = Math.PI / 2;
const east = -west;

// Chronological asset IDs are stable. This order is the exhibition's walking route.
export const galleryWorks: GalleryWork[] = [
  { id: 13, room: "entry", section: "序章", title: "山间暮色", aspect: 1024 / 684, alt: "暮光下层层叠叠的山峰", position: [0, 2.92, 4.15], yaw: 0, maxSize: [6.2, 4.12] },
  { id: 1, room: "entry", section: "序章", title: "入林", aspect: 755 / 1024, alt: "林间小径上的人影", position: [-6.65, 2.48, 6.92], yaw: west, maxSize: [2.95, 3.34] },
  { id: 11, room: "entry", section: "序章", title: "云下的公路", aspect: 704 / 1024, alt: "伸向群山的公路与白云", position: [6.65, 2.48, 6.92], yaw: east, maxSize: [2.95, 3.34] },
  { id: 5, room: "atrium", section: "中庭", title: "云隙", aspect: 1024 / 588, alt: "云影下被照亮的绿色山坡", position: [-4.72, 2.31, -7.85], yaw: 0, maxSize: [3.58, 2.42] },
  { id: 2, room: "west", section: "林间", title: "花期", aspect: 1024 / 668, alt: "日光与花枝间的人像", position: [-14.86, 2.26, 5.85], yaw: Math.PI, maxSize: [4.8, 3.12] },
  { id: 3, room: "west", section: "林间", title: "提灯的人", aspect: 684 / 1024, alt: "深林里手提明灯的红衣人物", position: [-19.85, 2.51, -1.21], yaw: west, maxSize: [2.7, 3.6] },
  { id: 4, room: "west", section: "林间", title: "山谷灯火", aspect: 684 / 1024, alt: "夜色里的树影与山谷灯光", position: [-16.41, 2.37, -6.85], yaw: 0, maxSize: [2.5, 3.26] },
  { id: 7, room: "east", section: "行旅", title: "穿街而过", aspect: 645 / 1024, alt: "街巷里的人群与着红袍的行人", position: [10.94, 2.32, 5.85], yaw: Math.PI, maxSize: [2.43, 3.25] },
  { id: 9, room: "east", section: "行旅", title: "风里的人", aspect: 1024 / 643, alt: "高原景色前的两个人", position: [16.08, 2.32, 5.85], yaw: Math.PI, maxSize: [4.1, 2.74] },
  { id: 8, room: "east", section: "行旅", title: "停在岩壁前", aspect: 1024 / 684, alt: "岩壁旁的人影与摩托车", position: [19.85, 2.47, -1.7], yaw: east, maxSize: [5.12, 3.26] },
  { id: 6, room: "east", section: "行旅", title: "风暴将至", aspect: 1024 / 660, alt: "浓云下向远处延伸的山谷", position: [16.32, 2.42, -6.85], yaw: 0, maxSize: [4.9, 3.24] },
  { id: 10, room: "north", section: "暮色", title: "落日余温", aspect: 1, alt: "蓝灰色天空下的橙色沙丘", position: [-5.63, 2.62, -22.85], yaw: 0, maxSize: [3.84, 3.84] },
  { id: 12, room: "north", section: "暮色", title: "星河之下", aspect: 1024 / 684, alt: "星河下的地平线与孤立人影", position: [4.58, 2.69, -22.85], yaw: 0, maxSize: [6.08, 4] },
];

export const photoSrc = (id: number, variant: "hq" | "modal" = "hq") =>
  `/photography/${variant}/photo-${String(id).padStart(2, "0")}.webp`;
