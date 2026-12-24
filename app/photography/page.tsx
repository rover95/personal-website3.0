"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import "./gallery-page.css";

const GalleryExperience = dynamic(() => import("@/components/GalleryExperience"), {
  ssr: false,
  loading: () => (
    <div className="gallery-stage-loading" role="status">
      <span lang="en">Where Light Falls</span>
      <span>正在布展</span>
    </div>
  ),
});

export default function PhotographyPage() {
  return (
    <main className="gallery-page" aria-labelledby="gallery-route-title">
      <section className="gallery-stage" aria-label="摄影作品展厅">
        <GalleryExperience />
      </section>
      <div className="gallery-route-identity">
        <Link href="/" className="gallery-route-back" aria-label="返回首页" title="返回首页">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" aria-hidden="true">
            <path d="M20 12H4m0 0 7-7m-7 7 7 7" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <h1 className="gallery-route-title" id="gallery-route-title">
          <span lang="en">Rovelast</span>
          <span>摄影个展</span>
          <span className="sr-only">光的去向</span>
        </h1>
      </div>
    </main>
  );
}
