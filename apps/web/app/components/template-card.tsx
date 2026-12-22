"use client";

import Link from "next/link";
import { useState } from "react";
import SiteThumb from "./site-thumb";

export type TemplateCardData = {
  name: string;
  category: string;
  price: string;
  available: boolean;
  tags: string[];
  previewHtml?: string;
};

export default function TemplateCard({
  template,
}: {
  template: TemplateCardData;
}) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [notified, setNotified] = useState(false);

  return (
    <article className="template-card">
      <div className="mock">
        <div
          className={`mock-window mock-window-${device}${template.available ? "" : " mock-window-soon"}`}
        >
          {template.previewHtml ? (
            <SiteThumb html={template.previewHtml} title={template.name} />
          ) : (
            <>
              <div className="mock-bar">
                <i />
                <i />
                <i />
              </div>
              <div className="mock-body">
                <div className="mock-hero" />
                <div className="mock-line mock-line-lg" />
                <div className="mock-line" />
                <div className="mock-grid">
                  <div />
                  <div />
                  <div />
                </div>
              </div>
            </>
          )}
        </div>

        {template.available ? (
          <div className="mock-overlay">
            <div className="device-toggle" role="group" aria-label="Preview device">
              <button
                type="button"
                className={`device-btn${device === "desktop" ? " device-btn-active" : ""}`}
                onClick={() => setDevice("desktop")}
              >
                Desktop
              </button>
              <button
                type="button"
                className={`device-btn${device === "mobile" ? " device-btn-active" : ""}`}
                onClick={() => setDevice("mobile")}
              >
                Mobile
              </button>
            </div>
            <Link className="mock-preview-btn" href="/marketplace">
              Live preview ↗
            </Link>
          </div>
        ) : (
          <div className="mock-overlay">
            <button
              type="button"
              className={`notify-btn${notified ? " notify-btn-done" : ""}`}
              disabled={notified}
              onClick={() => setNotified(true)}
            >
              {notified ? "You're on the list ✓" : "Notify me"}
            </button>
          </div>
        )}
      </div>

      <div className="template-info">
        <div className="template-top">
          <h3>{template.name}</h3>
          <span className="template-price">{template.price}</span>
        </div>
        <p className="template-meta">
          {template.category} ·{" "}
          <span className={template.available ? "status-now" : "status-soon"}>
            {template.available ? "Available now" : "Coming soon"}
          </span>
        </p>
        <ul className="chips">
          {template.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
        {template.available ? (
          <Link className="btn btn-dark btn-block" href="/marketplace">
            Preview &amp; customize
          </Link>
        ) : (
          <span className="btn btn-disabled btn-block">Coming soon</span>
        )}
      </div>
    </article>
  );
}
