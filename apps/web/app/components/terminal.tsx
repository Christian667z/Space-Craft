"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";

type TabId = "cli" | "zip" | "lighthouse";

const TABS: { id: TabId; label: string }[] = [
  { id: "cli", label: "CLI" },
  { id: "zip", label: "ZIP" },
  { id: "lighthouse", label: "Lighthouse" },
];

const CLI_COMMAND = "$ spacecraft studio open chez-marie";

// Les lignes reflètent le vrai studio : document JSON, presets, thème, qualité, export.
const CLI_OUTPUT = [
  { text: "✓ Project loaded: chez-marie.json · 3 pages · 58 elements", className: "c-ok" },
  { text: "✓ Preset inserted: Hero centered", className: "c-ok" },
  { text: "✓ Theme synced: primary #F42902 → 12 elements", className: "c-ok" },
  { text: "✓ Quality check: 0 errors · 2 warnings", className: "c-ok" },
  { text: "✓ Exported: chez-marie.zip (HTML · CSS · JS)", className: "c-ok" },
  { text: "Document JSON is the source of truth · License: personal", className: "c-meta" },
];

const ZIP_FILES = [
  { name: "index.html", size: "6.2 KB" },
  { name: "about.html", size: "4.8 KB" },
  { name: "contact.html", size: "4.1 KB" },
  { name: "assets/css/style.css", size: "8.4 KB" },
  { name: "assets/js/main.js", size: "1.9 KB" },
  { name: "README.md", size: "1.3 KB" },
  { name: "LICENSE.txt", size: "0.6 KB" },
];

const SCORES = [
  { label: "Performance", value: 98 },
  { label: "Accessibility", value: 100 },
  { label: "Best practices", value: 96 },
  { label: "SEO", value: 100 },
];

const BADGES: Record<TabId, string> = {
  cli: "ZIP ready",
  zip: "7 files",
  lighthouse: "95+",
};

/** Compteur animé 0 → valeur (une seule fois). */
function useCountUp(target: number, start: boolean, duration = 900): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!start) return;
    let frame = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      setValue(Math.round(target * progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [start, target, duration]);
  return value;
}

function Gauge({
  label,
  value,
  visible,
  delay,
}: {
  label: string;
  value: number;
  visible: boolean;
  delay: number;
}) {
  const display = useCountUp(value, visible, 900);
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="lh-gauge">
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle className="lh-gauge-track" cx="22" cy="22" r={radius} />
        <circle
          className="lh-gauge-fill"
          cx="22"
          cy="22"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={
            visible ? circumference - (circumference * value) / 100 : circumference
          }
          style={{ transitionDelay: `${delay}ms` }}
        />
      </svg>
      <span className="lh-gauge-value">{display}</span>
      <span className="lh-gauge-label">{label}</span>
    </div>
  );
}

function LighthousePanel() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 60);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="lh-gauges">
      {SCORES.map((score, index) => (
        <Gauge
          key={score.label}
          label={score.label}
          value={score.value}
          visible={visible}
          delay={index * 130}
        />
      ))}
    </div>
  );
}

function ZipPanel() {
  return (
    <div className="code-body-wrap">
      <ul className="zip-files">
        {ZIP_FILES.map((file, index) => (
          <li key={file.name} style={{ animationDelay: `${index * 90}ms` }}>
            <span className="zip-name">{file.name}</span>
            <span className="zip-size">{file.size}</span>
          </li>
        ))}
      </ul>
      <p className="zip-total">7 files · 27.3 KB · extracted ✓</p>
    </div>
  );
}

/**
 * Terminal du hero : simulation de build autonome (frappe → progression →
 * sorties → prompt), en boucle. Onglets CLI / ZIP / Lighthouse.
 */
export default function Terminal() {
  const [tab, setTab] = useState<TabId>("cli");
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState<"typing" | "building" | "output" | "idle">(
    "typing",
  );
  const [progress, setProgress] = useState(0);
  const [outputCount, setOutputCount] = useState(0);
  const [reduced, setReduced] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // Changement d'onglet : on repart de zéro.
  useEffect(() => {
    setTyped(0);
    setProgress(0);
    setOutputCount(0);
    setPhase("typing");
  }, [tab]);

  // Mouvement réduit : tout est affiché statiquement.
  useEffect(() => {
    if (!reduced) return;
    setTyped(CLI_COMMAND.length);
    setProgress(100);
    setOutputCount(CLI_OUTPUT.length);
    setPhase("idle");
  }, [reduced]);

  // 1. Frappe de la commande.
  useEffect(() => {
    if (tab !== "cli" || reduced || phase !== "typing") return;
    if (typed >= CLI_COMMAND.length) {
      setPhase("building");
      return;
    }
    const timer = window.setTimeout(
      () => setTyped((value) => value + 1),
      16 + Math.random() * 28,
    );
    return () => window.clearTimeout(timer);
  }, [tab, reduced, phase, typed]);

  // 2. Barre de progression du build.
  useEffect(() => {
    if (tab !== "cli" || reduced || phase !== "building") return;
    const timer = window.setInterval(() => {
      setProgress((value) => {
        const next = value + 4 + Math.random() * 7;
        if (next >= 100) {
          window.clearInterval(timer);
          return 100;
        }
        return next;
      });
    }, 60);
    return () => window.clearInterval(timer);
  }, [tab, reduced, phase]);

  useEffect(() => {
    if (phase !== "building" || progress < 100) return;
    const timer = window.setTimeout(() => setPhase("output"), 300);
    return () => window.clearTimeout(timer);
  }, [phase, progress]);

  // 3. Sorties affichées une à une.
  useEffect(() => {
    if (tab !== "cli" || reduced || phase !== "output") return;
    if (outputCount >= CLI_OUTPUT.length) {
      setPhase("idle");
      return;
    }
    const timer = window.setTimeout(
      () => setOutputCount((value) => value + 1),
      420,
    );
    return () => window.clearTimeout(timer);
  }, [tab, reduced, phase, outputCount]);

  // 4. Pause sur le prompt, puis la boucle recommence.
  useEffect(() => {
    if (tab !== "cli" || reduced || phase !== "idle") return;
    const timer = window.setTimeout(() => {
      setTyped(0);
      setProgress(0);
      setOutputCount(0);
      setPhase("typing");
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [tab, reduced, phase]);

  const onMove = (event: MouseEvent<HTMLDivElement>) => {
    const element = windowRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    element.style.setProperty("--my", `${event.clientY - rect.top}px`);
  };

  const visibleOutput =
    phase === "output" ? outputCount : phase === "idle" ? CLI_OUTPUT.length : 0;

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

      {tab === "lighthouse" && <LighthousePanel />}
      {tab === "zip" && <ZipPanel />}

      {tab === "cli" && (
        <>
          <pre className="code-body">
            <span className="c-cmd">
              {CLI_COMMAND.slice(0, typed)}
              {phase === "typing" && <span className="caret" />}
              {"\n"}
            </span>
            {phase !== "typing" && (
              <>
                <span className="c-build">
                  <span className="c-spinner" />
                  Preparing your site…
                  <span className="c-percent">{Math.round(progress)}%</span>
                  {"\n"}
                </span>
                <span className="code-progress">
                  <span
                    className="code-progress-fill"
                    style={{ width: `${progress}%` }}
                  />
                  {"\n"}
                </span>
              </>
            )}
            {CLI_OUTPUT.slice(0, visibleOutput).map((line) => (
              <span key={line.text} className={line.className}>
                {line.text}
                {"\n"}
              </span>
            ))}
            {phase === "idle" && (
              <span className="c-prompt">
                $ <span className="caret caret-blink" />
              </span>
            )}
          </pre>
        </>
      )}

      <span className={`code-badge${tab !== "cli" || phase === "idle" ? " is-ready" : ""}`}>
        {BADGES[tab]}
      </span>
    </div>
  );
}
