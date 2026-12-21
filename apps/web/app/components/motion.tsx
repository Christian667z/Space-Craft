"use client";

import { useEffect } from "react";

/**
 * Orchestre les animations globales :
 * - apparition des sections au scroll (data-reveal)
 * - spotlight qui suit la souris dans le hero
 * - header qui se cache quand on descend
 */
export default function MotionProvider() {
  useEffect(() => {
    const revealEls = Array.from(
      document.querySelectorAll<HTMLElement>("[data-reveal]"),
    );
    let observer: IntersectionObserver | undefined;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer?.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.12, rootMargin: "0px 0px -48px 0px" },
      );
      revealEls.forEach((el) => observer?.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add("is-visible"));
    }

    const hero = document.querySelector<HTMLElement>(".hero");
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    let onMove: ((event: MouseEvent) => void) | undefined;
    let frame = 0;

    if (hero && !reduced && finePointer) {
      let lastX = 0;
      let lastY = 0;
      // Les mises à jour CSS sont groupées dans une frame (pas à chaque mousemove).
      onMove = (event) => {
        lastX = event.clientX;
        lastY = event.clientY;
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          const rect = hero.getBoundingClientRect();
          hero.style.setProperty("--mx", `${lastX - rect.left}px`);
          hero.style.setProperty("--my", `${lastY - rect.top}px`);
        });
      };
      hero.addEventListener("mousemove", onMove);
    }

    const header = document.querySelector<HTMLElement>(".site-header");
    let lastY = window.scrollY;
    const onScroll = () => {
      if (!header) return;
      const y = window.scrollY;
      if (y > 160 && y > lastY + 4) header.classList.add("header-hidden");
      else if (y < lastY - 4 || y < 160) header.classList.remove("header-hidden");
      lastY = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      if (hero && onMove) hero.removeEventListener("mousemove", onMove);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return null;
}
