"use client";

import { useState } from "react";

export type FaqItem = { q: string; a: string };

/** Accordéon animé : hauteur fluide, + qui devient ×, barre latérale sur l'item ouvert. */
export default function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="faq">
      {items.map((item, index) => {
        const isOpen = open === index;
        return (
          <div
            className={`faq-item${isOpen ? " faq-item-open" : ""}`}
            key={item.q}
          >
            <button
              type="button"
              className="faq-question"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : index)}
            >
              <span>{item.q}</span>
              <span className="faq-icon" aria-hidden="true" />
            </button>
            <div className="faq-answer" role="region">
              <div className="faq-answer-inner">
                <p>{item.a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
