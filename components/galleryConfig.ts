import { at, roomFor, wallFor, type AreaId } from "./galleryPlan";

export const chapters = [
  { name:"序厅", en:"Prelude", room:"entry", spreads:[[1]] },
  { name:"山野", en:"Landscapes", room:"west", spreads:[[2],[3,4],[5],[6,7],[8,9],[10]] },
  { name:"城中", en:"City Light", room:"city", spreads:[[11],[12]] },
  { name:"人物", en:"People", room:"people", spreads:[[13,14],[15],[16,17],[18],[19,20],[21,22],[23,24],[25],[26,27]] },
  { name:"夕阳", en:"Afterglow", room:"sunset", spreads:[[28],[29],[30],[31],[32],[33],[34],[35],[36]] },
] as const;

export type GalleryWork = {
  id:number; file:string; room:AreaId; section:typeof chapters[number]["name"];
  aspect:number; title:string; alt:string; wall:string;
  position:[number,number,number]; yaw:number; maxSize:[number,number];
};

// Assign catalogue numbers independently from the original edition's filenames.
// The wall fraction and viewing side determine both hanging point and direction.
function hang(id:number,file:string,title:string,aspect:number,alt:string,
  key:string,t:number,width:number,height:number,reverse=false):GalleryWork{
  const wall=wallFor(key);
  const [x,z]=at(wall,t,reverse?-.18:.18);
  const section=chapters.find(c=>c.room===wall.room);
  if(!section||(reverse&&wall.kind!=="screen")||height-width/aspect/2<.5||height+width/aspect/2>wall.height-.18||
    Math.min(t,1-t)*wall.length<width/2+.15) throw new Error(`Invalid hanging on ${roomFor(wall.room).label} / ${title}`);
  return {id,file,title,aspect,alt,room:wall.room,wall:key,section:section.name,
    position:[x,height,z],yaw:wall.yaw+(reverse?Math.PI:0),maxSize:[width,width/aspect]};
}

const streetScale=2/3;
export const galleryWorks:GalleryWork[]=[
  hang(1, "25", "银河拱桥", 2400/869, "银河横跨夜空，两端落向暗色山脊，山谷在画面中间略微下沉。",
    "entry1", 0.57, 10.8, 3.04),
  hang(2, "03", "阵雨", 2400/1316, "深色雨幕掠过绿谷，阳光照亮蜿蜒的河道和山坡。",
    "west2", 0.51, 7.15, 2.84),
  hang(3, "04", "山脚的房子", 2400/2400, "蓝灰云层下，橙色山脊与几幢平房被阳光照亮。",
    "mist", 0.5, 2.8, 2.03, true),
  hang(4, "05", "两道闪电", 2400/1395, "草原尽头有两道闪电，土路向紫色雨幕延伸。",
    "west5", 0.6, 6.96, 2.87),
  hang(5, "06", "云隙", 2400/1602, "光束穿过山脊，照出蓝灰色谷地的层次。",
    "west6", 0.53, 7.3, 3.15),
  hang(6, "24", "黄山晚照", 1602/2400, "蓝灰色的云层下，暖光斜穿黄山的峰谷，照亮远处的山壁。",
    "west7", 0.55, 2.98, 2.95),
  hang(7, "22", "雾中亭", 1602/2400, "一座小亭立在青山顶上，白雾遮住了四周的山峦。",
    "ridge", 0.51, 2.39, 2.46, true),
  hang(8, "21", "弯道上的树", 1602/2400, "浅色公路在绿色山坡下转弯，一棵树在坡上投下短影。",
    "ridge", 0.26, 2.26, 2.42),
  hang(9, "07", "雾中黄山", 1602/2400, "黑白山景里，几层山峰从云海中露出。",
    "ridge", 0.7, 2.26, 2.42),
  hang(10, "08", "离枝", 2400/2400, "黑白草原上，一群鸟掠过树梢。",
    "mist", 0.5, 2.43, 1.96),
  hang(11, "13", "山城落金", 2400/1466, "层云下，金色的光洒向群山之间的城市，河面在右下角亮起。",
    "city4", 0.44, 6.96, 2.92),
  hang(12, "14", "桥间落日", 2400/1481, "落日悬在两座桥塔之间，一艘船沿着江面驶过。",
    "city6", 0.45, 6.24, 2.75),
  // Portraits, street scenes and figures in landscapes share a room, at three print scales.
  hang(13, "19", "指间", 1602/2400, "黑白肖像中，抬起的手在额头和眼睛上投出影子。",
    "portraits", 0.305, 1.65, 1.98),
  hang(14, "20", "唱片之间", 1602/2400, "唱片架之间，人物将双手放在耳边，直视镜头。",
    "portraits", 0.695, 1.65, 1.98),
  hang(15, "23", "白裙", 2400/1409, "素白背景前，短发女子手持小花，白裙向一侧扬起。",
    "portraits", 0.5, 3.58, 1.96, true),
  hang(16, "26", "提灯入林", 2400/1447, "暮色中的树林里，红衣人提着灯笼回过头。",
    "studio", 0.5, 3.65, 1.98),
  hang(17, "27", "伞下的星光", 2400/1291, "蓝色湖岸边，人物举起缀着小灯的透明伞。",
    "people9", 0.49, 3.86, 1.96),
  hang(18, "18", "并肩", 2400/1668, "两位白发老人沿街走远，左边的人轻轻挽着右边的手臂。",
    "people11", 0.48, 2.12*streetScale, 1.73),
  hang(19, "15", "水果摊", 2400/1602, "一排小吊灯照着摊上的水果和两个人。",
    "lane", 0.685, 2.04*streetScale, 1.72, true),
  hang(20, "16", "路灯下", 2400/1644, "路灯照着一位穿黄衣坐在路边的人，旁边停着一辆单车。",
    "lane", 0.315, 1.99*streetScale, 1.72, true),
  hang(21, "17", "天亮以前", 2400/1602, "小摊前亮着灯，两个人影一近一远，地面反着暖光。",
    "lane", 0.5, 2.11*streetScale, 1.73),
  hang(22, "12", "穿堂理发", 2400/1602, "狭长的过道里，一位理发师站在顾客身旁，有人坐在一边等候。",
    "street", 0.5, 2.12*streetScale, 1.73, true),
  hang(23, "11", "喀什的陶匠", 1602/2400, "高高的砖墙下，一位戴白帽的老人俯身整理陶器。",
    "street", 0.5, 1.24*streetScale, 1.76),
  hang(24, "10", "开局", 2400/2097, "俯看旧木桌，四双手围着桌面，一双手正在洗牌。",
    "distance", 0.47, 1.77*streetScale, 1.73),
  hang(25, "02", "白马过草场", 2400/1495, "连绵山脚下，一人骑着白马穿过浅金色草地。",
    "people4", 0.48, 6.22, 2.78),
  hang(26, "09", "树下的银河", 2400/1602, "银河旁的树冠下，有人坐在斜坡上。",
    "people5", 0.54, 5.82, 2.7),
  hang(27, "01", "星下的路", 2400/1602, "星空下，一条浅色步道沿金色山坡通向小亭，途中站着一个人。",
    "people6", 0.52, 6.14, 2.83),
  hang(28, "H05", "云火", 2200/1469, "高楼的剪影上，橘红的云从深蓝色的天空中翻涌而起。",
    "ember", 0.59, 6.36, 2.95),
  hang(29, "H33", "屋顶之上", 1424/2200, "蓝调时分，住宅的屋顶上方悬着一带黄昏的光。",
    "dusk", 0.44, 2.44, 2.54, true),
  hang(30, "H01", "金色初起", 2200/1469, "天际线右侧亮起金光，青灰色的厚云从左边卷来。",
    "sunset5", 0.46, 5.68, 2.68),
  hang(31, "H14", "云隙之城", 2200/1012, "低垂的乌云之间透出橙红的天空，右下方有两架塔吊。",
    "sunset6", 0.52, 7.45, 2.58),
  hang(32, "H67", "山脊余烬", 2200/1238, "漆黑的云层和山脊之间，最后一道橙光沿山势延伸。",
    "ember", 0.4, 5.94, 2.54, true),
  hang(33, "H31", "天光尽头", 2200/1019, "楼群之间的长街通往金色天边，云层向两侧散开。",
    "sunset10", 0.56, 7.85, 2.61),
  hang(34, "H09", "暮蓝", 2200/1469, "楼顶上方只剩一线绯红，蓝色的天空铺满画面。",
    "sunset11", 0.6, 5.48, 2.6),
  hang(35, "H42", "飞过塔吊", 1427/2200, "一群鸟掠过晚霞，塔吊和未完工的高楼立在暮色里。",
    "reeds", 0.52, 2.38, 2.5),
  hang(36, "H37", "稻田晚风", 2200/1467, "电线掠过粉红的天空，绿色稻田的田垄伸向远处楼房。",
    "sunset1", 0.45, 5.28, 2.54),
];

export function photoSrc(id:number,variant:"wall"|"modal"="wall"){
  const {file}=galleryWorks[id-1];
  return `/photography/${file.startsWith("H")?"sunset":"in-the-distance"}/${file}${variant==="wall"?"-sm":""}.webp`;
}
