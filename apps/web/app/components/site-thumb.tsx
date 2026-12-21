"use client";

import { useEffect, useRef, useState } from "react";
import "./site-thumb.css";

const BASE_WIDTH = 1200;

/**
 * Miniature réelle d'un site : HTML rendu dans une iframe sandboxée,
 * mise à l'échelle de son conteneur.
 */
export default function SiteThumb({
  html,
  title,
}: {
  html: string;
  title: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const update = () => setScale(element.clientWidth / BASE_WIDTH);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="tt" ref={wrapRef}>
      <iframe
        className="tt-frame"
        title={`${title} preview`}
        sandbox=""
        scrolling="no"
        tabIndex={-1}
        aria-hidden="true"
        srcDoc={html}
        style={{ transform: `scale(${scale})` }}
      />
    </div>
  );
}
