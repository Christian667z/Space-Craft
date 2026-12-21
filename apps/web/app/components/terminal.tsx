"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";

type TabId = "cli" | "zip" | "lighthouse";

type Line = { text: string; className: string };

const TABS: { id: TabId; label: string }[] = [
  { id: "cli", label: "CLI" },
  { id: "zip", label: "ZIP" },
  { id: "lighthouse", label: "Lighthouse" },
];

const CLI_LINES: Line[] = [
  {
    text: "$ spacecraft build --template restaurant-classic",
    className: "c-cmd",
  },
  { text: "✓ Site generated: chez-marie/", className: "c-ok" },
  { text: "✓ ZIP archive: chez-marie.zip", className: "c-ok" },
  { text: "Order: SC-20261221-ABA3 · License: personal", className: "c-meta" },
];

const ZIP_LINES: Line[] = [
  { text: "$ unzip chez-marie.zip", className: "c-cmd" },
  { text: "index.html", className: "c-ok" },
  { text: "assets/css/style.css", className: "c-ok" },
  { text: "assets/js/main.js", className: "c-ok" },
  { text: "README.md · LICENSE.txt", className: "c-meta" },
];

const SCORES = [
  { label: "Performance", value: 98 },
  { label: "Accessibility", value: 100 },
  { label: "Best practices", value: 96 },
  { label: "SEO", value: 100 },
];

const BADGES: Record<TabId, string> = {
  cli: "ZIP ready",
  zip: "6 files",
  lighthouse: "95+",
};

function LighthousePanel() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 60);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="lighthouse">
      {SCORES.map((score, index) => (
        <div className="lh-row" key={score.label}>
          <span className="lh-label">{score.label}</span>
          <span className="lh-track">
            <span
              className="lh-fill"
              style={{
                width: visible ? `${score.value}%` : "0%",
                transitionDelay: `${index * 120}ms`,
              }}
            />
          </span>
          <span className="lh-value">{visible ? score.value : 0}</span>
        </div>
      ))}
    </div>
  );
}

/** Terminal du hero : onglets CLI / ZIP / Lighthouse, frappe animée, spotlight. */
export default function Terminal() {
  const [tab, setTab] = useState<TabId>("cli");
  const [line, setLine] = useState(0);
  const [char, setChar] = useState(0);
  const [reduced, setReduced] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);

  const lines = tab === "cli" ? CLI_LINES : tab === "zip" ? ZIP_LINES : [];

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    setLine(0);
    setChar(0);
  }, [tab]);

  useEffect(() => {
    if (reduced || lines.length === 0) return;
    if (line >= lines.length) return;
    const current = lines[line].text;
    if (char < current.length) {
      const timer = window.setTimeout(
        () => setChar((value) => value + 1),
        14 + Math.random() * 24,
      );
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      setLine((value) => value + 1);
      setChar(0);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [line, char, lines, reduced]);

  const finished = reduced || lines.length === 0 || line >= lines.length;
  const completed = reduced ? lines.length : line;
  const current = lines.length
    ? lines[Math.min(line, lines.length - 1)]
    : undefined;

  const onMove = (event: MouseEvent<HTMLDivElement>) => {
    const element = windowRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    element.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  return (
    <div className="code-window" ref={windowRef} onMouseMove={onMove}>
      <div className="code-bar">
        <i className="dot dot-red" />
        <i className="dot dot-yellow" />
        <i className="dot dot-green" />
        <div className="code-tabs" role="tablist" aria-label="Terminal output">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`code-tab${tab === item.id ? " code-tab-active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "lighthouse" ? (
        <div className="code-body-wrap">
          <LighthousePanel />
        </div>
      ) : (
        <pre className="code-body">
          {lines.slice(0, completed).map((entry) => (
            <span key={entry.text} className={entry.className}>
              {entry.text}
              {"\n"}
            </span>
          ))}
          {!finished && current && (
            <span className={current.className}>
              {current.text.slice(0, char)}
              <span className="caret" />
            </span>
          )}
          {finished && <span className="caret caret-blink" />}
        </pre>
      )}

      <span className={`code-badge${finished ? " is-ready" : ""}`}>
        {BADGES[tab]}
      </span>
    </div>
  );
}
