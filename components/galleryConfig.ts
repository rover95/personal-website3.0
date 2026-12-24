import { facets, type AreaId } from "./galleryPlan";

export const chapters = [
  { name: "山野", en: "Landscapes", room: "west", spreads: [[1], [2, 3], [4, 5], [6, 7], [8, 9]] },
  { name: "城中", en: "In the City", room: "north", spreads: [[10, 11], [12], [13, 14], [15, 16], [17, 18]] },
  { name: "光影", en: "Light and Shadow", room: "east", spreads: [[19, 20], [21, 22], [23, 24], [25], [26, 27]] },
  { name: "夕阳", en: "Afterglow", room: "sunset", spreads: [[28], [29, 30], [31], [32], [33, 34], [35, 36]] },
] as const;

export type GalleryWork = {
  id: number;
  room: AreaId;
  section: typeof chapters[number]["name"];
  aspect: number;
  title: string;
  alt: string;
  position: [number, number, number];
  yaw: number;
  maxSize: [number, number];
  source?: string;
};

function afterglow(id:number, source:string, facet:number, title:string, alt:string,
  width:number, height:number, size:number):GalleryWork {
  const {x,z,yaw,nx,nz}=facets[facet];
  const h=size*height/width;
  return {
    id, source, room:"sunset", section:"夕阳", title, alt, yaw, aspect:width/height,
    position:[x+nx*.15, .92+h/2, z+nz*.15], maxSize:[size,h],
  };
}

// The frame's positive Z points into the room.
const front = 0, left = Math.PI / 2, back = Math.PI, right = -Math.PI / 2;

// The cover opens the exhibition in the foyer and also starts the first chapter.
export const galleryWorks: GalleryWork[] = [
  { id: 1, room: "entry", section: "山野", title: "星下的路", aspect: 2400 / 1602, alt: "星空下，一条浅色步道沿金色山坡通向小亭，途中站着一个人。",
    position: [1.1, 3.78, -7.85], yaw: front, maxSize: [8.48, 5.78] },

  { id: 2, room: "west", section: "山野", title: "白马过草场", aspect: 2400 / 1495, alt: "连绵山脚下，一人骑着白马穿过浅金色草地。",
    position: [-9.55, 2.99, 7.75], yaw: right, maxSize: [6.86, 4.28] },
  { id: 3, room: "west", section: "山野", title: "阵雨", aspect: 2400 / 1316, alt: "深色雨幕掠过绿谷，阳光照亮蜿蜒的河道和山坡。",
    position: [-15.74, 2.93, 14.35], yaw: back, maxSize: [7.2, 4.16] },
  { id: 4, room: "west", section: "山野", title: "山脚的房子", aspect: 2400 / 2400, alt: "蓝灰云层下，橙色山脊与几幢平房被阳光照亮。",
    position: [-26.2, 2.34, 14.35], yaw: back, maxSize: [2.95, 2.95] },
  { id: 5, room: "west", section: "山野", title: "两道闪电", aspect: 2400 / 1395, alt: "草原尽头有两道闪电，土路向紫色雨幕延伸。",
    position: [-32.25, 2.59, 8.45], yaw: left, maxSize: [5.45, 3.3] },
  { id: 6, room: "west", section: "山野", title: "云隙", aspect: 2400 / 1602, alt: "光束穿过山脊，照出蓝灰色谷地的层次。",
    position: [-32.25, 2.93, -2.55], yaw: left, maxSize: [6.35, 4.25] },
  { id: 7, room: "west", section: "山野", title: "雾中黄山", aspect: 1602 / 2400, alt: "黑白山景里，几层山峰从云海中露出。",
    position: [-26.8, 2.29, -7.85], yaw: front, maxSize: [2.14, 3.15] },
  { id: 8, room: "west", section: "山野", title: "离枝", aspect: 2400 / 2400, alt: "黑白草原上，一群鸟掠过树梢。",
    position: [-21.94, 2.23, -7.85], yaw: front, maxSize: [2.14, 2.14] },
  { id: 9, room: "west", section: "山野", title: "树下的银河", aspect: 2400 / 1602, alt: "银河旁的树冠下，有人坐在斜坡上。",
    position: [-21.65, 2.37, 1.15], yaw: front, maxSize: [4.72, 3.15] },

  { id: 10, room: "alley", section: "城中", title: "开局", aspect: 2400 / 2097, alt: "俯看旧木桌，四双手围着桌面，一双手正在洗牌。",
    position: [-24.65, 1.78, -12.75], yaw: left, maxSize: [2.05, 1.8] },
  { id: 11, room: "alley", section: "城中", title: "喀什的陶匠", aspect: 1602 / 2400, alt: "高高的砖墙下，一位戴白帽的老人俯身整理陶器。",
    position: [-24.65, 1.89, -21.25], yaw: left, maxSize: [1.54, 2.22] },
  { id: 12, room: "alley", section: "城中", title: "穿堂理发", aspect: 2400 / 1602, alt: "狭长的过道里，一位理发师站在顾客身旁，有人坐在一边等候。",
    position: [-17.34, 1.88, -25.65], yaw: front, maxSize: [3.08, 2.12] },

  { id: 13, room: "north", section: "城中", title: "山城落金", aspect: 2400 / 1466, alt: "层云下，金色的光洒向群山之间的城市，河面在右下角亮起。",
    position: [-9.85, 2.72, -24.35], yaw: left, maxSize: [5.62, 3.56] },
  { id: 14, room: "north", section: "城中", title: "桥间落日", aspect: 2400 / 1481, alt: "落日悬在两座桥塔之间，一艘船沿着江面驶过。",
    position: [3.1, 2.82, -29.85], yaw: front, maxSize: [6.16, 3.84] },

  { id: 15, room: "market", section: "城中", title: "水果摊", aspect: 2400 / 1602, alt: "一排小吊灯照着摊上的水果和两个人。",
    position: [17.6, 1.8, -24.65], yaw: front, maxSize: [2.54, 1.73] },
  { id: 16, room: "market", section: "城中", title: "路灯下", aspect: 2400 / 1644, alt: "路灯照着一位穿黄衣坐在路边的人，旁边停着一辆单车。",
    position: [25.65, 1.72, -20.6], yaw: right, maxSize: [2.03, 1.4] },
  { id: 17, room: "market", section: "城中", title: "天亮以前", aspect: 2400 / 1602, alt: "小摊前亮着灯，两个人影一近一远，地面反着暖光。",
    position: [25.65, 1.77, -12.97], yaw: right, maxSize: [2.4, 1.64] },
  { id: 18, room: "market", section: "城中", title: "并肩", aspect: 2400 / 1668, alt: "两位白发老人沿街走远，左边的人轻轻挽着右边的手臂。",
    position: [22.1, 1.86, -8.15], yaw: back, maxSize: [2.86, 2.02] },

  { id: 19, room: "east", section: "光影", title: "指间", aspect: 1602 / 2400, alt: "黑白肖像中，抬起的手在额头和眼睛上投出影子。",
    position: [22.25, 2.07, -7.85], yaw: front, maxSize: [1.71, 2.56] },
  { id: 20, room: "east", section: "光影", title: "唱片之间", aspect: 1602 / 2400, alt: "唱片架之间，人物将双手放在耳边，直视镜头。",
    position: [27.34, 2.07, -7.85], yaw: front, maxSize: [1.71, 2.56] },
  { id: 21, room: "east", section: "光影", title: "弯道上的树", aspect: 1602 / 2400, alt: "浅色公路在绿色山坡下转弯，一棵树在坡上投下短影。",
    position: [32.25, 2.38, -1.9], yaw: right, maxSize: [2.45, 3.32] },
  { id: 22, room: "east", section: "光影", title: "雾中亭", aspect: 1602 / 2400, alt: "一座小亭立在青山顶上，白雾遮住了四周的山峦。",
    position: [32.25, 2.32, 5.82], yaw: right, maxSize: [2.25, 3.18] },
  { id: 23, room: "east", section: "光影", title: "白裙", aspect: 2400 / 1409, alt: "素白背景前，短发女子手持小花，白裙向一侧扬起。",
    position: [18.45, 2.04, 2.4], yaw: right, maxSize: [3.68, 2.22] },
  { id: 24, room: "east", section: "光影", title: "黄山晚照", aspect: 1602 / 2400, alt: "蓝灰色的云层下，暖光斜穿黄山的峰谷，照亮远处的山壁。",
    position: [32.25, 2.75, 12.6], yaw: right, maxSize: [2.76, 3.95] },
  { id: 25, room: "east", section: "光影", title: "银河拱桥", aspect: 2400 / 869, alt: "银河横跨夜空，两端落向暗色山脊，山谷在画面中间略微下沉。",
    position: [23.8, 2.74, 16.35], yaw: back, maxSize: [9.15, 3.5] },
  { id: 26, room: "east", section: "光影", title: "提灯入林", aspect: 2400 / 1447, alt: "暮色中的树林里，红衣人提着灯笼回过头。",
    position: [13.2, 1.99, 16.35], yaw: back, maxSize: [3.22, 2.1] },
  { id: 27, room: "east", section: "光影", title: "伞下的星光", aspect: 2400 / 1291, alt: "蓝色湖岸边，人物举起缀着小灯的透明伞。",
    position: [9.55, 2.25, 7.95], yaw: left, maxSize: [4.53, 2.54] },

  afterglow(28,"H05",5,"云火","高楼的剪影上，橘红的云从深蓝色的天空中翻涌而起。",2200,1469,6.46),
  afterglow(29,"H01",6,"金色初起","天际线右侧亮起金光，青灰色的厚云从左边卷来。",2200,1469,5.34),
  afterglow(30,"H09",4,"暮蓝","楼顶上方只剩一线绯红，蓝色的天空铺满画面。",2200,1469,5.34),
  afterglow(31,"H14",3,"云隙之城","低垂的乌云之间透出橙红的天空，右下方有两架塔吊。",2200,1012,6.86),
  afterglow(32,"H31",2,"天光尽头","楼群之间的长街通往金色天边，云层向两侧散开。",2200,1019,6.86),
  afterglow(33,"H33",1,"屋顶之上","蓝调时分，住宅的屋顶上方悬着一带黄昏的光。",1424,2200,2.67),
  afterglow(34,"H37",9,"稻田晚风","电线掠过粉红的天空，绿色稻田的田垄伸向远处楼房。",2200,1467,5.3),
  afterglow(35,"H42",8,"飞过塔吊","一群鸟掠过晚霞，塔吊和未完工的高楼立在暮色里。",1427,2200,2.67),
  afterglow(36,"H67",7,"山脊余烬","漆黑的云层和山脊之间，最后一道橙光沿山势延伸。",2200,1238,6.08),
];

export const photoSrc = (id: number, variant: "wall" | "modal" = "wall") => {
  const source=galleryWorks[id-1].source;
  const path=source ? `sunset/${source}` : `in-the-distance/${String(id).padStart(2,"0")}`;
  return `/photography/${path}${variant === "modal" ? "" : "-sm"}.webp`;
};
