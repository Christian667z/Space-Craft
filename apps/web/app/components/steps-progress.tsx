"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

const STEPS = [
  {
    title: "Pick a template",
    text: "Browse ready-made sites for restaurants, churches, portfolios and more.",
  },
  {
    title: "Make it yours",
    text: "Edit content, colors and sections in the browser with instant preview.",
  },
  {
    title: "Checkout & download",
    text: "Pay once, get your ZIP with the full code, a README and your license.",
  },
];

/** Les 3 étapes reliées par une ligne de progression qui se remplit au scroll. */
export default function StepsProgress() {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const element = ref.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const viewport = window.innerHeight;
      const start = viewport * 0.85;
      const traveled = start - rect.top;
      const total = Math.max(1, rect.height + viewport * 0.7);
      setProgress(Math.max(0, Math.min(1, traveled / total)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <div
      className="steps-timeline"
      ref={ref}
      style={{ "--progress": progress } as CSSProperties}
    >
      <div className="steps-rail" aria-hidden="true">
        <span className="steps-rail-fill" />
      </div>
      {STEPS.map((step, index) => (
        <div
          className={`step-item${progress > (index + 0.35) / STEPS.length ? " step-item-active" : ""}`}
          key={step.title}
        >
          <span className="step-badge">{index + 1}</span>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
        </div>
      ))}
    </div>
  );
}
