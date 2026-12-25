"use client";

import "./island.css";

import { useEffect, useRef, useState } from "react";

export default function IslandScene() {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;

    import("./engine")
      .then(({ mountWindlands }) => {
        if (!cancelled) dispose = mountWindlands(host);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Windlands could not start", error);
        setFailed(true);
      });

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  return (
    <div ref={hostRef} className="h-full w-full touch-none overscroll-none">
      {failed ? (
        <p role="alert" className="grid h-full place-items-center px-6 text-center text-white">
          暂时无法显示岛屿，请刷新页面重试。
        </p>
      ) : null}
    </div>
  );
}
