"use client";

import { useState } from "react";
import { registry, type PropField } from "@spacecraft/components";
import {
  findElement,
  resolveStyles,
  type Animation,
  type Breakpoint,
  type Element,
  type Page,
  type Project,
  type StyleProps,
} from "@spacecraft/studio-core";

type Props = {
  project: Project;
  page: Page;
  selectedId: string | null;
  breakpoint: Breakpoint;
  onProps: (id: string, patch: Record<string, unknown>) => void;
  onStyle: (id: string, patch: StyleProps) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onMove: (id: string, direction: "up" | "down") => void;
  onPage: (
    patch: Partial<Pick<Page, "name" | "path" | "title" | "description">>,
  ) => void;
  onAsset: (
    id: string,
    asset: { name: string; url: string; mimeType: string },
  ) => void;
  onAnimationAdd: (id: string, animation: Omit<Animation, "id">) => void;
  onAnimationRemove: (id: string, animationId: string) => void;
  onVisibility: (
    id: string,
    breakpoint: Breakpoint,
    hidden: boolean,
  ) => void;
  onResetStyles: (id: string) => void;
  open?: boolean;
};

type StyleControl = {
  key: keyof StyleProps;
  label: string;
  kind: "text" | "color" | "select" | "number";
  placeholder?: string;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
};

const STYLE_GROUPS: { label: string; controls: StyleControl[] }[] = [
  {
    label: "Colors",
    controls: [
      { key: "color", label: "Text", kind: "color" },
      { key: "backgroundColor", label: "Background", kind: "color" },
      { key: "borderColor", label: "Border", kind: "color" },
    ],
  },
  {
    label: "Typography",
    controls: [
      {
        key: "fontFamily",
        label: "Font",
        kind: "select",
        options: [
          "Space Grotesk",
          "Inter",
          "JetBrains Mono",
          "system-ui",
          "Georgia",
          "monospace",
        ],
      },
      { key: "fontSize", label: "Size", kind: "text", placeholder: "16px" },
      {
        key: "fontWeight",
        label: "Weight",
        kind: "select",
        options: ["300", "400", "500", "600", "700", "800", "900"],
      },
      {
        key: "textAlign",
        label: "Align",
        kind: "select",
        options: ["left", "center", "right", "justify"],
      },
      { key: "lineHeight", label: "Line height", kind: "text", placeholder: "1.5" },
      { key: "letterSpacing", label: "Letter spacing", kind: "text", placeholder: "0" },
    ],
  },
  {
    label: "Spacing",
    controls: [
      { key: "padding", label: "Padding", kind: "text", placeholder: "0" },
      { key: "margin", label: "Margin", kind: "text", placeholder: "0" },
      { key: "gap", label: "Gap", kind: "text", placeholder: "0" },
    ],
  },
  {
    label: "Size",
    controls: [
      { key: "width", label: "Width", kind: "text", placeholder: "auto" },
      { key: "maxWidth", label: "Max width", kind: "text", placeholder: "none" },
      { key: "height", label: "Height", kind: "text", placeholder: "auto" },
    ],
  },
  {
    label: "Appearance",
    controls: [
      { key: "borderRadius", label: "Radius", kind: "text", placeholder: "0" },
      { key: "borderWidth", label: "Border width", kind: "text", placeholder: "0" },
      {
        key: "borderStyle",
        label: "Border style",
        kind: "select",
        options: ["none", "solid", "dashed", "dotted"],
      },
      { key: "boxShadow", label: "Shadow", kind: "text", placeholder: "none" },
      {
        key: "opacity",
        label: "Opacity",
        kind: "number",
        min: 0,
        max: 1,
        step: 0.1,
      },
    ],
  },
];

const ANIMATION_PRESETS: { value: Animation["preset"]; label: string }[] = [
  { value: "fade", label: "Fade in" },
  { value: "slide-up", label: "Slide up" },
  { value: "slide-left", label: "Slide from right" },
  { value: "zoom", label: "Zoom in" },
  { value: "rotate", label: "Rotate in" },
  { value: "float", label: "Float loop" },
];

const ANIMATION_TRIGGERS: { value: Animation["trigger"]; label: string }[] = [
  { value: "scroll", label: "On scroll" },
  { value: "load", label: "On load" },
  { value: "hover", label: "On hover" },
];

const BREAKPOINTS: Breakpoint[] = ["desktop", "tablet", "mobile"];

function presetLabel(preset: Animation["preset"]): string {
  return ANIMATION_PRESETS.find((item) => item.value === preset)?.label ?? preset;
}

function triggerLabel(trigger: Animation["trigger"]): string {
  return ANIMATION_TRIGGERS.find((item) => item.value === trigger)?.label ?? trigger;
}

function PropFieldInput(props: {
  field: PropField;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const { field, value } = props;
  switch (field.kind) {
    case "textarea":
      return (
        <textarea
          className="studio-input studio-textarea"
          rows={3}
          value={String(value ?? "")}
          onChange={(event) => props.onChange(event.target.value)}
        />
      );
    case "select":
      return (
        <select
          className="studio-input"
          value={String(value ?? "")}
          onChange={(event) => props.onChange(event.target.value)}
        >
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case "number":
      return (
        <input
          className="studio-input"
          type="number"
          min={field.min}
          max={field.max}
          value={Number(value ?? 0)}
          onChange={(event) => props.onChange(Number(event.target.value))}
        />
      );
    default:
      return (
        <input
          className="studio-input"
          type="text"
          placeholder={field.placeholder}
          value={String(value ?? "")}
          onChange={(event) => props.onChange(event.target.value)}
        />
      );
  }
}

function StyleField(props: {
  control: StyleControl;
  element: Element;
  breakpoint: Breakpoint;
  onStyle: (id: string, patch: StyleProps) => void;
  swatches?: string[];
}) {
  const { control, element, breakpoint } = props;
  const currentStyles =
    breakpoint === "desktop"
      ? element.styles.base
      : (element.styles[breakpoint] ?? {});
  const override = currentStyles[control.key];
  const effective = resolveStyles(element.styles, breakpoint)[control.key];
  const hasOverride = override !== undefined;

  const update = (value: string | number | undefined) => {
    props.onStyle(element.id, { [control.key]: value } as StyleProps);
  };

  return (
    <label className="field">
      <span className="field-label">
        {control.label}
        {breakpoint !== "desktop" && (
          <span className="field-bp">{breakpoint}</span>
        )}
      </span>
      <span className="field-input-row">
        {control.kind === "color" ? (
          <>
            <input
              className="studio-color"
              type="color"
              value={
                typeof effective === "string" && effective.startsWith("#")
                  ? effective
                  : "#111114"
              }
              onChange={(event) => update(event.target.value)}
            />
            <span className="field-value">
              {String(effective ?? "inherit")}
            </span>
            {props.swatches?.length ? (
              <span className="color-swatches">
                {props.swatches.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    className="color-swatch"
                    style={{ background: swatch }}
                    title={swatch}
                    onClick={() => update(swatch)}
                  />
                ))}
              </span>
            ) : null}
          </>
        ) : control.kind === "select" ? (
          <select
            className="studio-input"
            value={String(override ?? "")}
            onChange={(event) => update(event.target.value || undefined)}
          >
            <option value="">
              {effective ? `inherit (${String(effective)})` : "inherit"}
            </option>
            {control.options?.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        ) : (
          <input
            className="studio-input"
            type={control.kind === "number" ? "number" : "text"}
            min={control.min}
            max={control.max}
            step={control.step}
            placeholder={String(effective ?? control.placeholder ?? "")}
            value={override === undefined ? "" : String(override)}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw === "") return update(undefined);
              update(control.kind === "number" ? Number(raw) : raw);
            }}
          />
        )}
        {hasOverride && (
          <button
            type="button"
            className="studio-clear"
            title="Clear override"
            onClick={() => update(undefined)}
          >
            ×
          </button>
        )}
      </span>
    </label>
  );
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={`counter${value > max ? " counter-warn" : ""}`}>
      {value}/{max}
    </span>
  );
}

export function StudioRightPanel(props: Props) {
  const [animPreset, setAnimPreset] = useState<Animation["preset"]>("slide-up");
  const [animTrigger, setAnimTrigger] = useState<Animation["trigger"]>("scroll");
  const [animDuration, setAnimDuration] = useState(600);
  const [animDelay, setAnimDelay] = useState(0);
  const [search, setSearch] = useState("");
  const [copiedStyle, setCopiedStyle] = useState<StyleProps | null>(null);

  const element = props.selectedId
    ? findElement(props.page.root, props.selectedId)
    : undefined;

  if (!element) {
    return (
      <aside className="studio-panel studio-panel-right">
        <div className="panel-section">
          <p className="panel-title">Page settings</p>
          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="studio-input"
              value={props.page.name}
              onChange={(event) => props.onPage({ name: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">Path</span>
            <input
              className="studio-input"
              value={props.page.path}
              onChange={(event) => props.onPage({ path: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">
              SEO title <Counter value={props.page.title.length} max={60} />
            </span>
            <input
              className="studio-input"
              value={props.page.title}
              onChange={(event) => props.onPage({ title: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">
              SEO description{" "}
              <Counter value={props.page.description.length} max={160} />
            </span>
            <textarea
              className="studio-input studio-textarea"
              rows={3}
              value={props.page.description}
              onChange={(event) =>
                props.onPage({ description: event.target.value })
              }
            />
          </label>
          <p className="panel-hint">
            Select an element on the canvas to edit its content, styles,
            animations and responsive visibility.
          </p>
        </div>
      </aside>
    );
  }

  const definition = registry[element.type];

  const themeSwatches = Object.values(props.project.theme.colors);

  return (
    <aside
      className={`studio-panel studio-panel-right${props.open ? " studio-panel-open" : ""}`}
    >
      <div className="panel-section">
        <p className="panel-title">
          {definition?.name ?? element.type}
          <span className="panel-id">{element.id.slice(-6)}</span>
        </p>

        {definition?.fields.length ? (
          definition.fields.map((field) => (
            <div className="field" key={field.key}>
              <label
                className="field-label"
                htmlFor={`${element.id}-${field.key}`}
              >
                {field.label}
              </label>
              <PropFieldInput
                field={field}
                value={element.props[field.key]}
                onChange={(value) =>
                  props.onProps(element.id, { [field.key]: value })
                }
              />
              {element.type === "image" && field.key === "src" && (
                <>
                  <label className="upload-field">
                    <span>Upload image</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          props.onAsset(element.id, {
                            name: file.name,
                            url: String(reader.result),
                            mimeType: file.type,
                          });
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {props.project.assets.length > 0 && (
                    <div className="asset-picker">
                      {props.project.assets.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          className="asset-thumb"
                          title={asset.name}
                          onClick={() =>
                            props.onProps(element.id, { src: asset.url })
                          }
                        >
                          <img src={asset.url} alt="" />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ))
        ) : (
          <p className="panel-hint">No content options for this element.</p>
        )}
      </div>

      <div className="panel-section">
        <input
          className="studio-input"
          type="search"
          placeholder="Search styles…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {STYLE_GROUPS.map((group) => {
        const controls = group.controls.filter((control) =>
          control.label.toLowerCase().includes(search.toLowerCase()),
        );
        if (search.trim() && !controls.length) return null;
        return (
          <details className="panel-section style-group" key={group.label} open>
            <summary className="panel-title">{group.label}</summary>
            {controls.map((control) => (
              <StyleField
                key={control.key}
                control={control}
                element={element}
                breakpoint={props.breakpoint}
                onStyle={props.onStyle}
                swatches={themeSwatches}
              />
            ))}
          </details>
        );
      })}

      <div className="panel-section">
        <p className="panel-title">Animations</p>
        {(element.animations ?? []).map((animation) => (
          <div className="anim-row" key={animation.id}>
            <span className="anim-info">
              <strong>{presetLabel(animation.preset)}</strong>
              <span>
                {triggerLabel(animation.trigger)} · {animation.duration}ms
                {animation.delay ? ` · +${animation.delay}ms` : ""}
              </span>
            </span>
            <button
              type="button"
              className="studio-clear"
              title="Remove animation"
              onClick={() =>
                props.onAnimationRemove(element.id, animation.id)
              }
            >
              ×
            </button>
          </div>
        ))}
        {!(element.animations ?? []).length && (
          <p className="panel-hint">No animations yet.</p>
        )}
        <div className="anim-form">
          <select
            className="studio-input"
            value={animPreset}
            onChange={(event) =>
              setAnimPreset(event.target.value as Animation["preset"])
            }
          >
            {ANIMATION_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>
          <select
            className="studio-input"
            value={animTrigger}
            onChange={(event) =>
              setAnimTrigger(event.target.value as Animation["trigger"])
            }
          >
            {ANIMATION_TRIGGERS.map((trigger) => (
              <option key={trigger.value} value={trigger.value}>
                {trigger.label}
              </option>
            ))}
          </select>
          <div className="anim-numbers">
            <label className="field">
              <span className="field-label">Duration (ms)</span>
              <input
                className="studio-input"
                type="number"
                min={100}
                step={100}
                value={animDuration}
                onChange={(event) => setAnimDuration(Number(event.target.value))}
              />
            </label>
            <label className="field">
              <span className="field-label">Delay (ms)</span>
              <input
                className="studio-input"
                type="number"
                min={0}
                step={100}
                value={animDelay}
                onChange={(event) => setAnimDelay(Number(event.target.value))}
              />
            </label>
          </div>
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            onClick={() =>
              props.onAnimationAdd(element.id, {
                preset: animPreset,
                trigger: animTrigger,
                duration: animDuration,
                delay: animDelay,
                easing: "ease",
              })
            }
          >
            + Add animation
          </button>
          <p className="panel-hint">
            Toggle <strong>Preview</strong> in the top bar to see animations
            play.
          </p>
        </div>
      </div>

      <div className="panel-section">
        <p className="panel-title">Responsive · visibility</p>
        {BREAKPOINTS.map((breakpoint) => (
          <label className="check-row" key={breakpoint}>
            <input
              type="checkbox"
              checked={!element.hidden?.[breakpoint]}
              onChange={(event) =>
                props.onVisibility(
                  element.id,
                  breakpoint,
                  !event.target.checked,
                )
              }
            />
            Visible on {breakpoint}
          </label>
        ))}
      </div>

      <div className="panel-section">
        <p className="panel-title">Actions</p>
        <div className="actions-row">
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            onClick={() => props.onMove(element.id, "up")}
          >
            ↑ Up
          </button>
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            onClick={() => props.onMove(element.id, "down")}
          >
            ↓ Down
          </button>
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            onClick={() => props.onDuplicate(element.id)}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="studio-btn studio-btn-danger"
            onClick={() => props.onDelete(element.id)}
          >
            Delete
          </button>
        </div>
        <div className="actions-row" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            onClick={() =>
              setCopiedStyle(resolveStyles(element.styles, props.breakpoint))
            }
          >
            Copy style
          </button>
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            disabled={!copiedStyle}
            onClick={() => copiedStyle && props.onStyle(element.id, copiedStyle)}
          >
            Paste style
          </button>
          <button
            type="button"
            className="studio-btn studio-btn-danger"
            onClick={() => props.onResetStyles(element.id)}
          >
            Reset styles
          </button>
        </div>
      </div>
    </aside>
  );
}
