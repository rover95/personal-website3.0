"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type CSSProperties, type KeyboardEvent } from "react";
import styles from "./about.module.css";

const frames = [
  {
    src: "/photography/previews/DSC_2667.webp",
    alt: "暮色下层叠的山脊与暖色天光",
    code: "DSC 2667",
    name: "山间暮色",
    heading: "写网页，也拍照片。",
    text: "我是 Rover，一名前端开发者。离开屏幕后，喜欢爬山、旅行，拍下沿途的风景和人。",
    color: "#f5b49a",
    position: "50% 52%",
  },
  {
    src: "/photography/previews/20230818-_DSC3796-编辑.webp",
    alt: "星河下站在地平线上看夜空的人",
    code: "DSC 3796",
    name: "星河之下",
    heading: "走进照片里。",
    text: "摄影展馆是我用网页做的一个小实验：作品不只排成一列，也可以像展墙一样，被一步一步走近。",
    color: "#a8bbff",
    position: "50% 53%",
  },
  {
    src: "/photography/previews/20230728-_DSC1070.webp",
    alt: "深蓝云层下被光照亮的橙色山野",
    code: "DSC 1070",
    name: "风经过的地方",
    heading: "把路上的光留下。",
    text: "山野、街头和旅行中的人，是我的镜头常遇见的东西。想看更多，可以去展馆或者图虫。",
    color: "#ffd585",
    position: "50% 60%",
  },
] as const;

export function Darkroom() {
  const [active, setActive] = useState(0);
  const [exposure, setExposure] = useState(0);
  const frame = frames[active];

  function move(amount: number) {
    setActive((current) => (current + amount + frames.length) % frames.length);
  }

  function handleFrames(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }

  return (
    <main className={styles.darkroom} style={{ "--frame-tone": frame.color } as CSSProperties}>
      <div className={styles.room}>
        <div className={styles.labMark}><span aria-hidden="true" /> 暗室 <b>/ DARKROOM</b></div>
        <div className={styles.viewer}>
          <div className={styles.art}>
            {frames.map((item, index) => (
              <div className={styles.slide} data-active={index === active} key={item.code}
                style={{ "--exposure": (1 + exposure / 100).toFixed(2) } as CSSProperties}
                aria-hidden={index !== active}>
                <Image src={item.src} alt={item.alt} fill preload={index === 0} sizes="100vw"
                  style={{ objectPosition: item.position }} />
              </div>
            ))}
          </div>
          <div className={styles.halo} aria-hidden="true" />
          <div className={styles.reticle} aria-hidden="true"><i /><i /><i /><i /><span>+</span></div>
          <span className={styles.frameCount} aria-hidden="true">FRAME / 0{active + 1}</span>
          <div className={styles.identity}>
            <span className={styles.badge}>个人档案 / 光与代码</span>
            <h1>Rover<span>.</span></h1>
            <div className={styles.caption} aria-live="polite" aria-atomic="true">
              <h2>{frame.heading}</h2>
              <p>{frame.text}</p>
            </div>
          </div>
          <span className={styles.imageId}>{frame.code}<i />{frame.name}</span>
        </div>
        <div className={styles.console}>
          <div className={styles.reel}>
            <button type="button" className={styles.arrow} onClick={() => move(-1)} aria-label="上一帧">‹</button>
            <div className={styles.frames} onKeyDown={handleFrames} role="group" aria-label="选择底片（可用左右方向键）">
              {frames.map((item, index) => (
                <button key={item.code} type="button" className={styles.negative} aria-pressed={active === index} aria-label={item.name} onClick={() => setActive(index)}>
                  <Image src={item.src} alt="" fill sizes="100px" />
                  <span>0{index + 1}</span>
                </button>
              ))}
            </div>
            <button type="button" className={styles.arrow} onClick={() => move(1)} aria-label="下一帧">›</button>
          </div>
          <label className={styles.exposure}>
            <span>显影 <b>EXPOSURE</b></span>
            <input type="range" min="-22" max="24" step="1" value={exposure} onChange={event => setExposure(Number(event.target.value))} />
            <output>{exposure > 0 ? "+" : ""}{exposure}</output>
          </label>
        </div>
        <footer className={styles.footer}>
          <div className={styles.archive}><span aria-hidden="true" /> ROVER / PERSONAL ARCHIVE</div>
          <div className={styles.links}>
            <Link href="/photography">摄影展馆</Link>
            <Link href="/projects">项目</Link>
            <a href="https://github.com/rover95">GitHub ↗</a>
            <a href="https://rovelast.tuchong.com/">图虫 ↗</a>
          </div>
        </footer>
      </div>
    </main>
  );
}
