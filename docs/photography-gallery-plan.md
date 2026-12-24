# 摄影画廊：全屏展厅与双环流线

## 参考与取舍

- [金贝尔美术馆官方平面图](https://kimbellart.org/content/floor-plans)与[建筑说明](https://kimbellart.org/art-architecture/architecture/kahn-building)：由入口建立方向，重复的展厅单元由庭院断开，顶部自然光经反射后照进展厅。虚拟方案采用低序厅、高天光中庭和照度不同的多个展室，不复刻拱顶或建筑原图。
- [毕尔巴鄂古根海姆官方楼层图](https://cms.guggenheim-bilbao.eus/uploads/2024/02/Plantas-280224.pdf)与[馆内空间说明](https://www.guggenheim-bilbao.eus/en/the-building/inside-the-museum)：有辨识度的中庭能给形状和尺度不同的展厅提供方向感。虚拟方案只做单层，把中庭作为可回到的方向锚点。
- [伦佐·皮亚诺基金会：贝耶勒美术馆](https://www.fondazionerenzopiano.org/en/project/beyeler-foundation-museum/)：以平行墙体定义展室序列，用顶部漫射光和园林关系区分展室。虚拟方案借鉴暗门洞与亮展室之间的节奏，并在中庭内放一处低植栽，不仿造实体馆。

## 平面与观看方式

序厅从南面进入；中庭向西、东、北分别通往「林间」「行旅」「暮色」。两翼各有一条回廊接入北厅，形成两条可闭合的参观路线。主轴提供一条去北厅的直接路径。门洞避开作品的挂面，主画挂在远端。北厅比中庭更暗，更适合观看深色作品。

`components/galleryPlan.ts` 是墙、门洞、平面图和碰撞的同一份数据源；`components/galleryConfig.ts` 记录 13 件作品的位置、主题与高宽比。WASD 与触屏方向键可自由走动；平面图和目录也可选展室或单件作品。无 WebGL 时仍可从页面浏览 13 件作品。
