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
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;

    // Une seule iframe à la fois : elle n'est montée que lorsqu'elle entre à l'écran.
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
    } else {
      const visibility = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setVisible(true);
            visibility.disconnect();
          }
        },
        { rootMargin: "200px" },
      );
      visibility.observe(element);
    }

    const update = () => setScale(element.clientWidth / BASE_WIDTH);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="tt" ref={wrapRef}>
      {visible ? (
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
      ) : (
        <div className="tt-placeholder" aria-hidden="true" />
      )}
    </div>
  );
}
