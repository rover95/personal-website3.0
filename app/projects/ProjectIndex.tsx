"use client";

import Link from "next/link";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import styles from "./projects.module.css";

const legacy = "https://github.com/rover95/personal-website2.0";
const source = `${legacy}/blob/master/src/pages/project/project.tsx`;
const pieces = [
  ["沉浸式摄影展","数字展览","把照片放进一座可以走进去的网页展馆。","《远处有人》收录了 36 幅作品。从夕阳厅出发，穿过拱廊，走进山野、城中和光影。也可以翻开图录，停下看一张照片。","gallery","#76d9ff","/photography","进入展馆"],
  ["个人网站 2.0","站点存档","上一版个人网站，收录了早期的小型应用和画布实验。","这里保留源码入口，可以回看当时的界面和交互。","site","#ff76b3",legacy,"查看源码"],
  ["浏览器界面","界面原型","一个以桌面浏览器为题的界面练习。","原型嵌入在旧站作品页，并非可下载的独立浏览器。","browser","#8affb8",source,"查看旧站记录"],
  ["微信小程序","界面记录","旧站中保留的一组小程序界面记录。","这项作品以截图的形式收录在 2.0 仓库，没有独立的公开演示。","wx","#fff19a",source,"查看旧站记录"],
  ["隐藏字符加密","文本实验","用零宽字符探索看不见的文本编码。","「隐藏字符加密」是旧站中的项目名。它是文本隐藏实验，不是安全加密。","type","#ff76b3","https://github.com/rover95/morse-encrypt","查看源码"],
  ["星空背景","画布实验","用 Canvas 绘制一片星空。","早期视觉动效练习，GitHub Pages 保留了原版演示。","stars","#76d9ff","https://rover95.github.io/effect/page/%E6%98%9F%E7%A9%BA.html","打开演示"],
  ["画布加载圈","画布实验","用画布重新绘制等待时的加载回环。","浏览器画布上的小动效实验，保留了原版演示。","loader","#8affb8","https://rover95.github.io/effect/page/%E5%8A%A0%E8%BD%BD%E5%9C%88.html","打开演示"],
] as const;

function ProjectVisual({type}: {type: (typeof pieces)[number][4]}) {
  return <svg className={styles.drawing} viewBox="0 0 480 200" aria-hidden="true" focusable="false" fill="none" stroke="currentColor">
    {type==="gallery" && <g><path opacity=".8" d="M50 174V56L146 30H337L430 56V174M50 56l100 35h184l96-35M146 30l4 61m187-61-3 61M50 174l100-43h184l96 43M150 91v40m184-40v40M179 91V60h125v31M199 60V38m74 22V38m-94 22-25-16m150 16 26-16"/><path opacity=".44" d="M96 154V73l30 10v58m224 1V84l32-11v81M105 115l14-4m237 1 17 5M149 131l-46 43m68-43-27 43m55-43-13 43m41-43-1 43m28-43 7 43m20-43 20 43m10-43 34 43m-221-15h262m-242-10h219m-194-9h171"/><path d="M186 105h21v19h-21zm46 0h21v19h-21zm46 0h21v19h-21zM228 49h23m-11-11v22"/><circle cx="240" cy="49" r="16" opacity=".4"/></g>}
    {type==="site" && <g><rect x="85" y="35" width="274" height="131" rx="6" opacity=".43" transform="rotate(-8 222 102)" /><rect x="128" y="42" width="252" height="117" rx="6" /><path d="M128 68h252m-234-14h6m8 0h6m8 0h6m-24 37h48m-48 11h68m-68 13h56m-56 13h88" opacity=".55" /><path d="m269 135 24-52 21 30 16-19 27 38Z"/><circle cx="330" cy="87" r="6" opacity=".7"/></g>}
    {type==="browser" && <g><rect x="80" y="39" width="320" height="122" rx="8"/><path d="M80 67h320m-285-14h-7m18 0h-7m18 0h-7" opacity=".67"/><rect x="151" y="47" width="173" height="10" rx="5" opacity=".54"/><rect x="108" y="83" width="75" height="54" rx="2"/><path d="M114 127l18-23 14 16 13-8 16 15m26-40h169m-169 18h150m-150 18h97m-97 16h156" opacity=".64"/></g>}
    {type==="wx" && <g><rect x="168" y="18" width="144" height="166" rx="14"/><path d="M168 45h144m-14 109H182m32-123h51m-41 138h32" opacity=".6"/><path d="M188 62h47v36h-47zm57 0h47v36h-47zm-57 46h47v31h-47zm57 0h47v31h-47z" opacity=".72"/><path d="m198 86 9-13 7 9 7-4 7 10m31-10h19m-9-9v18m-67 35h21m-10-8v16m46 1 15-15"/></g>}
    {type==="type" && <g><path d="M86 58h30m0 85H86V58m308 0h-30m0 85h30V58" opacity=".65"/><path d="M146 75h188m-188 50h188" opacity=".28" strokeDasharray="2 7"/><text x="143" y="111" fill="currentColor" stroke="none" fontSize="27" letterSpacing="12" fontFamily="monospace">01▯0▯11</text><path d="M244 80v40" opacity=".7"/></g>}
    {type==="stars" && <g><path opacity=".42" d="m95 135 43-70 87 35 72-57 59 39 38-24m-169 42 39 53 92-71"/>{[[95,135],[138,65],[225,100],[297,43],[356,82],[394,58],[264,153],[118,143],[185,47],[326,147],[63,82],[414,119]].map(([x,y],i)=><circle key={x} cx={x} cy={y} r={i%3===0?3.2:1.6} fill={i%3===0?"currentColor":"none"}/>)}<circle cx="225" cy="100" r="12" opacity=".4"/></g>}
    {type==="loader" && <g><circle cx="240" cy="100" r="62" opacity=".25"/><circle cx="240" cy="100" r="43" opacity=".55" strokeDasharray="42 12 135 80" transform="rotate(30 240 100)"/><circle cx="240" cy="100" r="27" strokeWidth="3" strokeDasharray="72 99" transform="rotate(-38 240 100)"/><circle cx="240" cy="100" r="3" fill="currentColor"/><path d="M118 100h45m154 0h45m-122-80v15m0 130v15" opacity=".4"/></g>}
  </svg>;
}

export function ProjectIndex() {
  const [channel,setChannel]=useState(0);
  const tabs=useRef<Array<HTMLButtonElement|null>>([]);
  const sweep=useRef<{id:number;start:number;dragged:boolean}|null>(null);
  const [title,type,summary,details,visual,accent,href,action]=pieces[channel];
  const code=String(channel+1).padStart(2,"0");
  const select=(index:number,focus=false)=>{
    const next=(pieces.length+index)%pieces.length;
    setChannel(next);if(focus)tabs.current[next]?.focus();
  };
  function keys(e:KeyboardEvent<HTMLDivElement>) {
    const table:Record<string,number>={ArrowRight:channel+1,ArrowLeft:channel-1,Home:0,End:pieces.length-1};
    const destination=table[e.key];
    if(destination===undefined)return;
    e.preventDefault();select(destination,true);
  }
  function drag(e:PointerEvent<HTMLDivElement>) {
    const gesture=sweep.current;
    if(!gesture||gesture.id!==e.pointerId)return;
    if(!gesture.dragged&&Math.abs(e.clientX-gesture.start)<9)return;
    if(!gesture.dragged){
      gesture.dragged=true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const {left,width}=e.currentTarget.getBoundingClientRect();
    const next=Math.max(0,Math.min(pieces.length-1,Math.floor((e.clientX-left)/width*pieces.length)));
    setChannel(next);
  }
  function stop(e:PointerEvent<HTMLDivElement>) {
    if(sweep.current?.id===e.pointerId)sweep.current=null;
  }
  return <section className={styles.instrument} aria-label="作品光谱" style={{"--project-accent":accent} as CSSProperties}>
    <header className={styles.hero}><div><p className={styles.eyebrow}>ROVELAST <span/> OPTICAL LAB</p><h1>作品<span>光谱</span></h1></div><p>点按或拖动频道，调出一件作品。</p></header>
    <div id="project-signal" className={styles.stage} role="tabpanel" aria-labelledby={`project-channel-${channel}`} tabIndex={0}>
      <div className={styles.optic}>
        <div className={styles.opticHeader}><span><i/> SIGNAL / {code}</span><span>光谱通道<strong>{code}</strong></span></div>
        <div className={styles.reticle} aria-hidden="true"><i/><i/><i/><i/><b/><b/></div>
        <div key={visual} className={styles.light}><ProjectVisual type={visual}/></div>
        <div className={styles.opticFooter}><span>ROVELAST / LAB</span><span>◉ 调谐完成</span></div>
      </div>
      <div key={title} className={styles.readout}>
        <p className={styles.readoutType}>{code} / {type}</p>
        <h2>{title}</h2><p className={styles.summary}>{summary}</p><p className={styles.details}>{details}</p>
        <div className={styles.links}>{href.startsWith("/")?<Link href={href}>{action}<span aria-hidden="true">→</span></Link>:<a href={href}>{action}<span aria-hidden="true">↗</span></a>}</div>
      </div>
    </div>
    <div className={styles.console}>
      <button className={styles.step} type="button" aria-label="上一频道" onClick={()=>select(channel-1)}>‹</button>
      <div className={styles.channels} role="tablist" aria-label="选择项目频道" onKeyDown={keys} onPointerDown={e=>{if(e.button===0)sweep.current={id:e.pointerId,start:e.clientX,dragged:false}}} onPointerMove={drag} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={e=>{if(!sweep.current?.dragged)stop(e)}}>
        {pieces.map(([name,,,,signal,tone],i)=><button type="button" role="tab" id={`project-channel-${i}`} aria-label={name} aria-selected={channel===i} aria-controls="project-signal" tabIndex={channel===i?0:-1} key={signal} ref={el=>{tabs.current[i]=el}} onClick={()=>select(i)} style={{"--channel":tone} as CSSProperties}>
          <span>{String(i+1).padStart(2,"0")}</span><i/><small>{name}</small>
        </button>)}
      </div>
      <button className={styles.step} type="button" aria-label="下一频道" onClick={()=>select(channel+1)}>›</button>
    </div>
    <footer className={styles.footer}><Link href="/">← 返回首页</Link><span>07 CHANNELS / PROJECT ARCHIVE</span></footer>
  </section>;
}
