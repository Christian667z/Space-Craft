"use client";

import { useEffect, useState } from "react";
import type { MouseEvent } from "react";
import "./studio-mockup.css";

type Device = "desktop" | "tablet" | "mobile";

type ThemeOption = {
  id: string;
  label: string;
  banner: string;
  text: string;
  button: string;
  buttonText: string;
};

const THEMES: ThemeOption[] = [
  {
    id: "ink",
    label: "#111114",
    banner: "#111114",
    text: "#FDFDFF",
    button: "#C6FB00",
    buttonText: "#111114",
  },
  {
    id: "red",
    label: "#F42902",
    banner: "#F42902",
    text: "#FDFDFF",
    button: "#C6FB00",
    buttonText: "#111114",
  },
  {
    id: "lime",
    label: "#C6FB00",
    banner: "#C6FB00",
    text: "#111114",
    button: "#111114",
    buttonText: "#C6FB00",
  },
];

const DEVICES: { id: Device; label: string; width: string }[] = [
  { id: "desktop", label: "Desktop", width: "1200px" },
  { id: "tablet", label: "Tablet", width: "768px" },
  { id: "mobile", label: "Mobile", width: "390px" },
];

const LOOP_DELAY = 3600;

/**
 * Mini-maquette interactive du Studio dans le hero.
 * Auto-démo en boucle (thème + viewport), mise en pause dès que
 * l'utilisateur interagit. Tilt 3D au survol, pulse sur Export HTML.
 */
export default function StudioMockup() {
  const [themeIndex, setThemeIndex] = useState(0);
  const [deviceIndex, setDeviceIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [exportPulse, setExportPulse] = useState(false);

  const theme = THEMES[themeIndex];
  const deviceInfo = DEVICES[deviceIndex];

  // Auto-démo : thème et viewport avancent ensemble toutes les ~3,6 s.
  useEffect(() => {
    if (!autoPlay) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let step = 0;
    const timer = window.setInterval(() => {
      step++;
      setThemeIndex(step % THEMES.length);
      setDeviceIndex(step % DEVICES.length);
      // Fin d'un cycle complet : petit pulse sur le bouton Export.
      if (step % THEMES.length === 0) {
        setExportPulse(true);
        window.setTimeout(() => setExportPulse(false), 1200);
      }
    }, LOOP_DELAY);
    return () => window.clearInterval(timer);
  }, [autoPlay]);

  const selectTheme = (index: number) => {
    setAutoPlay(false); // l'utilisateur prend la main
    setThemeIndex(index);
  };

  const selectDevice = (index: number) => {
    setAutoPlay(false);
    setDeviceIndex(index);
  };

  // Parallaxe / inclinaison 3D au survol (±3°).
  const handleMove = (event: MouseEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    const rect = element.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    element.style.setProperty("--tilt-y", `${(x * 6).toFixed(2)}deg`);
    element.style.setProperty("--tilt-x", `${(-y * 6).toFixed(2)}deg`);
  };

  const handleLeave = (event: MouseEvent<HTMLDivElement>) => {
    event.currentTarget.style.setProperty("--tilt-y", "0deg");
    event.currentTarget.style.setProperty("--tilt-x", "0deg");
  };

  return (
    <div
      className="mini-studio"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      <div className="mini-bar">
        <span className="mini-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <div className="mini-devices" role="group" aria-label="Preview device">
          {DEVICES.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={`mini-device${deviceInfo.id === item.id ? " mini-device-active" : ""}`}
              onClick={() => selectDevice(index)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className={`mini-export${exportPulse ? " mini-export-pulse" : ""}`}>
          Export HTML
        </span>
      </div>

      <div className="mini-body">
        <div className="mini-canvas">
          <div className={`mini-site mini-site-${deviceInfo.id}`}>
            <div className="mini-site-nav">
              <span className="mini-brand-name">Chez Marie</span>
              <span className="mini-nav-links">Menu · Contact</span>
            </div>
            <div
              className="mini-hero"
              style={{ backgroundColor: theme.banner, color: theme.text }}
            >
              <p className="mini-hero-name">Chez Marie</p>
              <p className="mini-hero-text">Cuisine haïtienne authentique</p>
              <span
                className="mini-hero-btn"
                style={{
                  backgroundColor: theme.button,
                  color: theme.buttonText,
                }}
              >
                Commander sur WhatsApp
              </span>
            </div>
            <div className="mini-cards" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </div>
        </div>

        <aside className="mini-panel">
          <p className="mini-panel-title">Theme</p>
          <div className="mini-swatches">
            {THEMES.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={`mini-swatch${theme.id === item.id ? " mini-swatch-active" : ""}`}
                style={{ background: item.banner }}
                title={item.label}
                aria-label={`Theme ${item.label}`}
                onClick={() => selectTheme(index)}
              />
            ))}
          </div>
          <p className="mini-panel-title">Primary</p>
          <code className="mini-panel-value">{theme.label}</code>
          <p className="mini-panel-title">Viewport</p>
          <code className="mini-panel-value">{deviceInfo.width}</code>
          <p className="mini-panel-title">{deviceInfo.id}</p>
        </aside>
      </div>
    </div>
  );
}
