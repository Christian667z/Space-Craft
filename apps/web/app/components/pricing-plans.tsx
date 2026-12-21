"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { PLANS } from "@/lib/plans";

const LICENSE_TIPS: Record<string, string> = {
  "Personal license": "One website, for your own use.",
  "Client creation license": "Build sites for clients - one license per site.",
  "Extended commercial rights": "Full commercial usage across client work.",
};

export default function PricingPlans() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const handleMove = (event: MouseEvent<HTMLElement>) => {
    const card = event.currentTarget;
    const rect = card.getBoundingClientRect();
    card.style.setProperty("--gx", `${event.clientX - rect.left}px`);
    card.style.setProperty("--gy", `${event.clientY - rect.top}px`);
  };

  return (
    <div className={`plans${visible ? " plans-visible" : ""}`} ref={ref}>
      {PLANS.map((plan) => (
        <article
          className={`plan${plan.featured ? " plan-featured" : ""}`}
          key={plan.id}
          onMouseMove={handleMove}
        >
          {plan.featured && <span className="plan-flag">Most popular</span>}
          <h3>{plan.name}</h3>
          <p className="plan-price">
            ${plan.price}
            <span>/{plan.period}</span>
          </p>
          <p className="plan-text">{plan.tagline}</p>
          <ul className="plan-features">
            {plan.features.map((feature) => (
              <li
                key={feature}
                className={LICENSE_TIPS[feature] ? "has-tip" : undefined}
                data-tip={LICENSE_TIPS[feature]}
              >
                {feature}
              </li>
            ))}
          </ul>
          {plan.price === 0 ? (
            <Link className="btn btn-outline-light btn-block" href="/studio">
              Start free
            </Link>
          ) : (
            <Link
              className={`btn btn-block ${plan.featured ? "btn-accent" : "btn-outline-light"}`}
              href={`/checkout/${plan.id}`}
            >
              Choose {plan.name}
            </Link>
          )}
        </article>
      ))}
    </div>
  );
}
