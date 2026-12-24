"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import "./gallery-page.css";

const GalleryExperience = dynamic(() => import("@/components/GalleryExperience"), {
  ssr: false,
  loading: () => (
    <div className="gallery-stage-loading" role="status">
      <span className="gallery-stage-loading-mark" aria-hidden="true" />
      <span>展厅加载中</span>
    </div>
  ),
});

export default function PhotographyPage() {
  return (
    <main className="gallery-page" id="photography-gallery" aria-labelledby="gallery-route-title">
      <section className="gallery-stage" aria-label="摄影作品展厅">
        <GalleryExperience />
      </section>

      <div className="gallery-route-identity">
        <Link href="/" className="gallery-route-back" aria-label="返回首页" title="返回首页">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
            <path d="M19 12H5m0 0 6.5-6.5M5 12l6.5 6.5" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        <h1 className="gallery-route-title" id="gallery-route-title">
          <span lang="en">Photography</span>
          <span>摄影画廊</span>
        </h1>
      </div>
    </main>
  );
}
