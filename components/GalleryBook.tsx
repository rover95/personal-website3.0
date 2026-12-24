import { useLayoutEffect, useRef, useState } from "react";
import { chapters, galleryWorks, photoSrc, type GalleryWork } from "./galleryConfig";
import "./gallery-book.css";

type Props = {
  onOpen: (work: GalleryWork) => void;
  onVisit?: (work: GalleryWork) => void;
  onClose: () => void;
  initialSection?: GalleryWork["section"];
};

const number = (n: number) => String(n).padStart(2, "0");

export function GalleryBook({ onOpen, onVisit, onClose, initialSection }: Props) {
  const book = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(0);
  useLayoutEffect(() => {
    const dialog = book.current!;
    dialog.showModal();
    if(initialSection){
      const index=chapters.findIndex(ch=>ch.name===initialSection);
      dialog.querySelectorAll("section")[index]?.scrollIntoView({behavior:"instant",block:"start"});
    }
    return () => dialog.close();
  }, [initialSection]);

  function jumpTo(index: number) {
    const section = book.current?.querySelectorAll("section")[index];
    section?.scrollIntoView({ block: "start" });
  }

  function trackChapter() {
    const dialog = book.current!;
    const sections = Array.from(dialog.querySelectorAll("section"));
    const visible = sections.filter(section => section.getBoundingClientRect().top < dialog.clientHeight * .38);
    setCurrent(Math.max(0, visible.length - 1));
  }

  return (
    <dialog className="gallery-book" ref={book} aria-label="远处有人 · 作品图录"
      onScroll={trackChapter} onCancel={event => { event.preventDefault(); onClose(); }}>
      <header>
        <div>远处有人 <small>作品图录　/　{galleryWorks.length}</small></div>
        <nav aria-label="画册章节">
          {chapters.map((chapter, i) =>
            <button key={chapter.room} aria-current={current === i ? "location" : undefined}
              onClick={() => jumpTo(i)}>{chapter.name}</button>)}
        </nav>
        <button className="book-close" aria-label="关闭作品图录" onClick={onClose} autoFocus>
          <span>返回展厅</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M5 5l14 14M5 19 19 5" />
          </svg>
        </button>
      </header>
      {chapters.map((chapter, i) => (
        <section key={chapter.room} aria-label={chapter.name}>
          {chapter.spreads.map((spread, row) => (
            <div className="book-spread" key={spread[0]} data-room={galleryWorks[spread[0] - 1].room}>
              {row === 0 && <div className="book-heading">
                <small>{number(i+1)}　/　{number(chapters.length)}</small>
                <h2>{chapter.name}</h2>
                <em lang="en">{chapter.en}</em>
                <span>{number(spread[0])} — {number(chapter.spreads.flat().at(-1)!)}</span>
              </div>}
              {spread.map(id => {
                const work = galleryWorks[id - 1];
                const scale=Math.min(work.aspect,1);
                const small=Math.round((work.room==="sunset"?850:900)*scale);
                const large=Math.round((work.room==="sunset"?2200:2400)*scale);
                return (
                  <figure key={id} style={{ flexGrow: work.aspect }} data-portrait={work.aspect < 1}>
                    <button className="book-image" aria-label={`放大查看《${work.title}》`} onClick={() => onOpen(work)}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- Already sized, paired WebP files from the exhibition. */}
                      <img src={photoSrc(id)} alt={work.alt} style={{ aspectRatio: work.aspect }}
                        srcSet={`${photoSrc(id)} ${small}w, ${photoSrc(id,"modal")} ${large}w`}
                        sizes={spread.length===1 && row>0 ? "90vw" : "(max-width: 660px) 94vw, 47vw"} loading="lazy" />
                    </button>
                    <figcaption>
                      <small>{number(id)}</small>{work.title}
                      {onVisit && <button className="gallery-go" title="前往作品所在展墙" aria-label={`前往第 ${id} 件作品`} onClick={() => onVisit(work)}>
                        <span>前往展墙</span>
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
                          <path d="M5 19 19 5M5 5h14v14"/>
                        </svg>
                      </button>}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          ))}
        </section>
      ))}
      <footer><span>远处有人　/　Rovelast</span><button onClick={() => jumpTo(0)}>回到开篇 ↑</button></footer>
    </dialog>
  );
}
