"use client";

import { useEffect, useState } from "react";
import { registry, type PropField } from "@spacecraft/components";
import {
  checkBindings,
  findElement,
  resolveStyles,
  type Animation,
  type ApiBinding,
  type Breakpoint,
  type DependencyIssue,
  type Element,
  type FormBinding,
  type Page,
  type Project,
  type ProjectSettings,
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
  onWrap: (id: string) => void;
  backendRoutes: {
    id: string;
    method: string;
    path: string;
    tableId?: string;
    tableName?: string;
  }[];
  backendTables: {
    id: string;
    name: string;
    columns: { key: string; label: string }[];
  }[];
  onBinding: (id: string, binding: ApiBinding | undefined) => void;
  onFormBinding: (id: string, binding: FormBinding | undefined) => void;
  /** Base du runtime API du projet (/api/app/<id>) pour l'aperçu des données. */
  apiBase?: string;
  onSettings: (patch: Partial<ProjectSettings>) => void;
  onThemeColor: (key: string, value: string) => void;
  onThemeFont: (key: string, value: string) => void;
  onAssetRename: (assetId: string, name: string) => void;
  onAssetDelete: (assetId: string) => void;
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
    label: "Layout",
    controls: [
      {
        key: "display",
        label: "Display",
        kind: "select",
        options: ["block", "flex", "grid", "inline-block", "inline-flex", "inline", "none"],
      },
      {
        key: "flexDirection",
        label: "Direction",
        kind: "select",
        options: ["row", "column", "row-reverse", "column-reverse"],
      },
      {
        key: "justifyContent",
        label: "Justify",
        kind: "select",
        options: [
          "flex-start",
          "center",
          "flex-end",
          "space-between",
          "space-around",
          "space-evenly",
        ],
      },
      {
        key: "alignItems",
        label: "Align",
        kind: "select",
        options: ["stretch", "flex-start", "center", "flex-end", "baseline"],
      },
      {
        key: "gridTemplateColumns",
        label: "Grid columns",
        kind: "text",
        placeholder: "repeat(3, 1fr)",
      },
      {
        key: "position",
        label: "Position",
        kind: "select",
        options: ["static", "relative", "absolute", "fixed", "sticky"],
      },
      { key: "top", label: "Top", kind: "text", placeholder: "auto" },
      { key: "right", label: "Right", kind: "text", placeholder: "auto" },
      { key: "bottom", label: "Bottom", kind: "text", placeholder: "auto" },
      { key: "left", label: "Left", kind: "text", placeholder: "auto" },
      { key: "zIndex", label: "z-index", kind: "number" },
      {
        key: "overflow",
        label: "Overflow",
        kind: "select",
        options: ["visible", "hidden", "auto"],
      },
      {
        key: "backdropFilter",
        label: "Backdrop filter",
        kind: "text",
        placeholder: "blur(8px)",
      },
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
  { value: "slide-up", label: "Slide" },
  { value: "zoom", label: "Zoom in" },
  { value: "scale", label: "Scale in" },
  { value: "rotate", label: "Rotate in" },
  { value: "blur", label: "Blur reveal" },
  { value: "clip", label: "Clip reveal" },
  { value: "bounce", label: "Bounce" },
  { value: "stagger", label: "Stagger children" },
  { value: "float", label: "Float loop" },
];

const ANIMATION_TRIGGERS: { value: Animation["trigger"]; label: string }[] = [
  { value: "scroll", label: "On scroll" },
  { value: "load", label: "On load" },
  { value: "hover", label: "On hover" },
];

const BREAKPOINTS: Breakpoint[] = ["desktop", "tablet", "mobile"];

type PanelTab = "content" | "design" | "responsive" | "animations" | "advanced";

const PANEL_TAB_LABELS: Record<PanelTab, string> = {
  content: "Content",
  design: "Design",
  responsive: "Responsive",
  animations: "Anim",
  advanced: "Advanced",
};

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
    case "list": {
      const items = Array.isArray(value) ? (value as Record<string, string>[]) : [];
      const update = (index: number, key: string, next: string) => {
        props.onChange(
          items.map((item, position) =>
            position === index ? { ...item, [key]: next } : item,
          ),
        );
      };
      const move = (index: number, delta: number) => {
        const target = index + delta;
        if (target < 0 || target >= items.length) return;
        const copy = [...items];
        [copy[index], copy[target]] = [copy[target], copy[index]];
        props.onChange(copy);
      };
      return (
        <div className="prop-list">
          {items.map((item, index) => (
            <div className="prop-list-item" key={index}>
              {field.itemFields.map((sub) => (
                <input
                  key={sub.key}
                  className="studio-input"
                  placeholder={sub.label}
                  value={item[sub.key] ?? ""}
                  onChange={(event) => update(index, sub.key, event.target.value)}
                />
              ))}
              <div className="prop-list-actions">
                <button
                  type="button"
                  className="studio-clear"
                  title="Move up"
                  onClick={() => move(index, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="studio-clear"
                  title="Move down"
                  onClick={() => move(index, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="studio-clear"
                  title="Remove"
                  onClick={() =>
                    props.onChange(items.filter((_, position) => position !== index))
                  }
                >
                  ×
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            className="studio-btn studio-btn-ghost"
            onClick={() =>
              props.onChange([
                ...items,
                Object.fromEntries(field.itemFields.map((sub) => [sub.key, ""])),
              ])
            }
          >
            + Add item
          </button>
        </div>
      );
    }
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

function BindingIssues({ issues }: { issues: DependencyIssue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="binding-issues">
      {issues.map((issue, index) => (
        <li key={index}>{issue.message}</li>
      ))}
    </ul>
  );
}

function BindingEditor({
  element,
  routes,
  tables,
  issues,
  apiBase,
  onBinding,
}: {
  element: Element;
  routes: {
    id: string;
    method: string;
    path: string;
    tableId?: string;
    tableName?: string;
  }[];
  tables: { id: string; name: string; columns: { key: string; label: string }[] }[];
  issues: DependencyIssue[];
  apiBase?: string;
  onBinding: (id: string, binding: ApiBinding | undefined) => void;
}) {
  const existing = element.bindings?.api;
  const canRepeat = ["section", "container", "card"].includes(element.type);
  const supportsText = ["heading", "text", "button"].includes(element.type);
  const supportsImage = element.type === "image";

  const [routePath, setRoutePath] = useState(
    existing?.routePath ?? routes[0]?.path ?? "",
  );
  const [textField, setTextField] = useState(existing?.fieldMap.text ?? "");
  const [imageField, setImageField] = useState(existing?.fieldMap.src ?? "");
  const [repeat, setRepeat] = useState(Boolean(existing?.repeat));
  const [conditionField, setConditionField] = useState(
    existing?.conditionField ?? "",
  );
  const [conditionEquals, setConditionEquals] = useState(
    existing?.conditionEquals ?? "",
  );

  const route = routes.find((candidate) => candidate.path === routePath);
  const table = route?.tableId
    ? tables.find((candidate) => candidate.id === route.tableId)
    : undefined;

  // Données réelles du Backend/Database Studio pour cette route.
  const [sample, setSample] = useState<{
    fields: string[];
    count: number;
    record: Record<string, unknown>;
  } | null>(null);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (!apiBase || !routePath || route?.method !== "GET") {
      setSample(null);
      setSampleError(null);
      return;
    }
    let cancelled = false;
    setSampleLoading(true);
    setSampleError(null);
    fetch(`${apiBase}${routePath}?limit=1`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = (await response.json()) as {
          data?: Array<{ data?: Record<string, unknown> }>;
          total?: number;
        };
        const list = payload?.data ?? [];
        const record = list[0]?.data ?? {};
        if (cancelled) return;
        setSample({
          fields: Object.keys(record),
          count: Number(payload?.total ?? list.length),
          record,
        });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSampleError(error instanceof Error ? error.message : "Failed");
        }
      })
      .finally(() => {
        if (!cancelled) setSampleLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiBase, routePath, route?.method]);

  const apply = () => {
    const fieldMap: Record<string, string> = {};
    if (supportsText && textField.trim()) fieldMap.text = textField.trim();
    if (supportsImage && imageField.trim()) fieldMap.src = imageField.trim();
    onBinding(element.id, {
      routePath,
      fieldMap,
      ...(canRepeat && repeat ? { repeat: true } : {}),
      ...(conditionField.trim()
        ? { conditionField: conditionField.trim(), conditionEquals }
        : {}),
    });
  };

  return (
    <div className="binding-editor">
      <p className="panel-title">API binding</p>
      <BindingIssues issues={issues} />
      <label className="field">
        <span className="field-label">API route</span>
        <select
          className="studio-input"
          value={routePath}
          onChange={(event) => setRoutePath(event.target.value)}
        >
          {routes.length === 0 && (
            <option value="">No backend route in this project</option>
          )}
          {routes.map((route) => (
            <option key={route.id} value={route.path}>
              {route.method} {route.path}
              {route.tableName ? ` · ${route.tableName}` : ""}
            </option>
          ))}
        </select>
      </label>

      {sampleLoading && <p className="binding-hint">Loading live data…</p>}
      {sampleError && (
        <p className="binding-hint binding-hint-error">
          Live data unavailable: {sampleError}
        </p>
      )}
      {sample && sample.fields.length > 0 && (
        <div className="binding-sample">
          <p className="field-label">
            Live from the studio · {sample.count} record(s)
          </p>
          <div className="binding-fields">
            {sample.fields.map((field) => (
              <button
                key={field}
                type="button"
                className="binding-field"
                title="Use this field"
                onClick={() => {
                  if (supportsText) setTextField(field);
                  else if (supportsImage) setImageField(field);
                }}
              >
                <code>{field}</code>
                <span>
                  {String(sample.record[field] ?? "").slice(0, 40) || "—"}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {supportsText && (
        <label className="field">
          <span className="field-label">Text from field</span>
          {table ? (
            <select
              className="studio-input"
              value={textField}
              onChange={(event) => setTextField(event.target.value)}
            >
              <option value="">-</option>
              {table.columns.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.label} ({column.key})
                </option>
              ))}
            </select>
          ) : (
            <input
              className="studio-input"
              placeholder="name"
              value={textField}
              onChange={(event) => setTextField(event.target.value)}
            />
          )}
        </label>
      )}
      {supportsImage && (
        <label className="field">
          <span className="field-label">Image from field</span>
          {table ? (
            <select
              className="studio-input"
              value={imageField}
              onChange={(event) => setImageField(event.target.value)}
            >
              <option value="">-</option>
              {table.columns.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.label} ({column.key})
                </option>
              ))}
            </select>
          ) : (
            <input
              className="studio-input"
              placeholder="image"
              value={imageField}
              onChange={(event) => setImageField(event.target.value)}
            />
          )}
        </label>
      )}
      <label className="check-row">
        <input
          type="checkbox"
          checked={repeat}
          disabled={!canRepeat}
          onChange={(event) => setRepeat(event.target.checked)}
        />
        Repeat for each record
      </label>
      <label className="field">
        <span className="field-label">Show only if field</span>
        {table ? (
          <select
            className="studio-input"
            value={conditionField}
            onChange={(event) => setConditionField(event.target.value)}
          >
            <option value="">-</option>
            {table.columns.map((column) => (
              <option key={column.key} value={column.key}>
                {column.label} ({column.key})
              </option>
            ))}
          </select>
        ) : (
          <input
            className="studio-input"
            placeholder="status"
            value={conditionField}
            onChange={(event) => setConditionField(event.target.value)}
          />
        )}
      </label>
      <label className="field">
        <span className="field-label">…equals</span>
        <input
          className="studio-input"
          placeholder="published"
          value={conditionEquals}
          onChange={(event) => setConditionEquals(event.target.value)}
        />
      </label>
      <div className="actions-row">
        <button
          type="button"
          className="studio-btn studio-btn-ghost"
          onClick={apply}
          disabled={!routePath}
        >
          Apply binding
        </button>
        {existing && (
          <button
            type="button"
            className="studio-btn studio-btn-danger"
            onClick={() => onBinding(element.id, undefined)}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

function FormBindingEditor({
  element,
  routes,
  tables,
  issues,
  onBinding,
}: {
  element: Element;
  routes: {
    id: string;
    method: string;
    path: string;
    tableId?: string;
    tableName?: string;
  }[];
  tables: { id: string; name: string; columns: { key: string; label: string }[] }[];
  issues: DependencyIssue[];
  onBinding: (id: string, binding: FormBinding | undefined) => void;
}) {
  const existing = element.bindings?.form;
  const [routePath, setRoutePath] = useState(
    existing?.routePath ?? routes[0]?.path ?? "",
  );
  const [fieldMap, setFieldMap] = useState<Record<string, string>>(
    existing?.fieldMap ?? {},
  );
  const [successMessage, setSuccessMessage] = useState(
    existing?.successMessage ?? "Thanks! Your message was sent.",
  );
  const [errorMessage, setErrorMessage] = useState(
    existing?.errorMessage ?? "Something went wrong. Please try again.",
  );

  const route = routes.find((candidate) => candidate.path === routePath);
  const table = route?.tableId
    ? tables.find((candidate) => candidate.id === route.tableId)
    : undefined;
  const inputs: Array<[string, string]> = [
    ["name", "Name"],
    ["email", "Email"],
    ["message", "Message"],
  ];

  const apply = () => {
    onBinding(element.id, {
      routePath,
      fieldMap,
      successMessage: successMessage.trim() || undefined,
      errorMessage: errorMessage.trim() || undefined,
    });
  };

  return (
    <div className="binding-editor">
      <p className="panel-title">Form binding</p>
      <BindingIssues issues={issues} />
      <label className="field">
        <span className="field-label">Submit to API route</span>
        <select
          className="studio-input"
          value={routePath}
          onChange={(event) => setRoutePath(event.target.value)}
        >
          {routes.length === 0 && (
            <option value="">No backend route in this project</option>
          )}
          {routes.map((item) => (
            <option key={item.id} value={item.path}>
              {item.method} {item.path}
              {item.tableName ? ` · ${item.tableName}` : ""}
            </option>
          ))}
        </select>
      </label>
      {inputs.map(([inputName, label]) => (
        <label className="field" key={inputName}>
          <span className="field-label">{label} → column</span>
          {table ? (
            <select
              className="studio-input"
              value={fieldMap[inputName] ?? ""}
              onChange={(event) =>
                setFieldMap((current) => ({
                  ...current,
                  [inputName]: event.target.value,
                }))
              }
            >
              <option value="">-</option>
              {table.columns.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.label} ({column.key})
                </option>
              ))}
            </select>
          ) : (
            <input
              className="studio-input"
              placeholder="column_key"
              value={fieldMap[inputName] ?? ""}
              onChange={(event) =>
                setFieldMap((current) => ({
                  ...current,
                  [inputName]: event.target.value,
                }))
              }
            />
          )}
        </label>
      ))}
      <label className="field">
        <span className="field-label">Success message</span>
        <input
          className="studio-input"
          value={successMessage}
          onChange={(event) => setSuccessMessage(event.target.value)}
        />
      </label>
      <label className="field">
        <span className="field-label">Error message</span>
        <input
          className="studio-input"
          value={errorMessage}
          onChange={(event) => setErrorMessage(event.target.value)}
        />
      </label>
      <div className="actions-row">
        <button
          type="button"
          className="studio-btn studio-btn-ghost"
          onClick={apply}
          disabled={!routePath}
        >
          Apply binding
        </button>
        {existing && (
          <button
            type="button"
            className="studio-btn studio-btn-danger"
            onClick={() => onBinding(element.id, undefined)}
          >
            Remove
          </button>
        )}
      </div>
    </div>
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
  const [animDirection, setAnimDirection] =
    useState<NonNullable<Animation["direction"]>>("up");
  const [animDistance, setAnimDistance] = useState(36);
  const [animStagger, setAnimStagger] = useState(80);
  const [animBreakpoints, setAnimBreakpoints] = useState<Breakpoint[]>([
    "desktop",
    "tablet",
    "mobile",
  ]);
  const [search, setSearch] = useState("");
  const [copiedStyle, setCopiedStyle] = useState<StyleProps | null>(null);
  const [panelTab, setPanelTab] = useState<PanelTab>("content");
  const [cropRatio, setCropRatio] = useState("16:9");

  // Recadrage centré par ratio (uniquement les images déjà uploadées en data URL).
  const cropImage = (target: Element, ratio: string) => {
    const src = String(target.props.src ?? "");
    if (!src.startsWith("data:")) return;
    const [rw, rh] = ratio.split(":").map(Number);
    const image = new Image();
    image.onload = () => {
      const targetRatio = rw / rh;
      let cropWidth = image.width;
      let cropHeight = image.width / targetRatio;
      if (cropHeight > image.height) {
        cropHeight = image.height;
        cropWidth = image.height * targetRatio;
      }
      const x = (image.width - cropWidth) / 2;
      const y = (image.height - cropHeight) / 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(cropWidth);
      canvas.height = Math.round(cropHeight);
      canvas
        .getContext("2d")
        ?.drawImage(image, x, y, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
      props.onAsset(target.id, {
        name: `cropped-${ratio.replace(":", "x")}.png`,
        url: canvas.toDataURL("image/png"),
        mimeType: "image/png",
      });
    };
    image.src = src;
  };

  const element = props.selectedId
    ? findElement(props.page.root, props.selectedId)
    : undefined;
  const elementIssues = element
    ? checkBindings(
        props.project,
        props.backendRoutes,
        props.backendTables,
      ).filter((issue) => issue.elementId === element.id)
    : [];

  if (!element) {
    return (
      <aside
        className={`studio-panel studio-panel-right${props.open ? " studio-panel-open" : ""}`}
      >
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

        <div className="panel-section">
          <p className="panel-title">Site settings</p>
          <label className="field">
            <span className="field-label">Favicon URL</span>
            <input
              className="studio-input"
              value={props.project.settings.favicon ?? ""}
              placeholder="https://…/favicon.png"
              onChange={(event) =>
                props.onSettings({ favicon: event.target.value })
              }
            />
          </label>
          <label className="field">
            <span className="field-label">Social preview image</span>
            <input
              className="studio-input"
              value={props.project.settings.socialImage ?? ""}
              placeholder="https://…/og-image.png"
              onChange={(event) =>
                props.onSettings({ socialImage: event.target.value })
              }
            />
          </label>
          <label className="field">
            <span className="field-label">Language</span>
            <select
              className="studio-input"
              value={props.project.settings.language}
              onChange={(event) =>
                props.onSettings({ language: event.target.value })
              }
            >
              <option value="en">English</option>
              <option value="fr">Français</option>
              <option value="ht">Kreyòl</option>
              <option value="es">Español</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">API base URL (bindings &amp; forms)</span>
            <input
              className="studio-input"
              placeholder={`/api/app/${props.project.id}`}
              value={props.project.settings.apiBaseUrl ?? ""}
              onChange={(event) =>
                props.onSettings({ apiBaseUrl: event.target.value })
              }
            />
          </label>
          <label className="field">
            <span className="field-label">Head code (analytics, meta, pixels)</span>
            <textarea
              className="studio-input studio-textarea"
              rows={3}
              spellCheck={false}
              placeholder="<meta ... /> or <script>…</script>"
              value={props.project.settings.headCode ?? ""}
              onChange={(event) =>
                props.onSettings({ headCode: event.target.value })
              }
            />
          </label>
          <label className="field">
            <span className="field-label">Body code (scripts before &lt;/body&gt;)</span>
            <textarea
              className="studio-input studio-textarea"
              rows={3}
              spellCheck={false}
              value={props.project.settings.bodyCode ?? ""}
              onChange={(event) =>
                props.onSettings({ bodyCode: event.target.value })
              }
            />
          </label>
          <label className="field">
            <span className="field-label">Global CSS</span>
            <textarea
              className="studio-input studio-textarea"
              rows={3}
              spellCheck={false}
              placeholder=":root { --brand: #F42902; }"
              value={props.project.settings.globalCss ?? ""}
              onChange={(event) =>
                props.onSettings({ globalCss: event.target.value })
              }
            />
          </label>
        </div>

        <div className="panel-section">
          <p className="panel-title">Theme</p>
          {Object.entries(props.project.theme.colors).map(([key, value]) => (
            <label className="field" key={key}>
              <span className="field-label">{key}</span>
              <span className="field-input-row">
                <input
                  className="studio-color"
                  type="color"
                  value={value.startsWith("#") ? value : "#111114"}
                  onChange={(event) =>
                    props.onThemeColor(key, event.target.value)
                  }
                />
                <span className="field-value">{value}</span>
              </span>
            </label>
          ))}
          <datalist id="google-fonts">
            {[
              "Inter",
              "Space Grotesk",
              "JetBrains Mono",
              "Poppins",
              "Montserrat",
              "DM Sans",
              "Manrope",
              "Playfair Display",
              "Lora",
              "Bebas Neue",
              "Outfit",
              "Sora",
              "Georgia",
              "system-ui",
            ].map((font) => (
              <option key={font} value={font} />
            ))}
          </datalist>
          {(["display", "body"] as const).map((key) => (
            <label className="field" key={key}>
              <span className="field-label">{key} font (Google Fonts)</span>
              <input
                className="studio-input"
                list="google-fonts"
                value={props.project.theme.fonts[key] ?? "Inter"}
                onChange={(event) => props.onThemeFont(key, event.target.value)}
              />
            </label>
          ))}
          <p className="panel-hint">
            Changing a theme value updates every element that uses it.
          </p>
        </div>

        <div className="panel-section">
          <p className="panel-title">Project assets</p>
          {props.project.assets.map((asset) => (
            <div className="asset-row" key={asset.id}>
              <img className="asset-row-thumb" src={asset.url} alt="" />
              <input
                className="studio-input"
                value={asset.name}
                onChange={(event) =>
                  props.onAssetRename(asset.id, event.target.value)
                }
              />
              <button
                type="button"
                className="studio-clear"
                title="Delete asset"
                onClick={() => props.onAssetDelete(asset.id)}
              >
                ×
              </button>
            </div>
          ))}
          {!props.project.assets.length && (
            <p className="panel-hint">
              No assets yet. Upload an image from an Image element.
            </p>
          )}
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
      <div className="inspector-tabs">
        {(Object.keys(PANEL_TAB_LABELS) as PanelTab[]).map((tabName) => (
          <button
            key={tabName}
            type="button"
            className={`inspector-tab${panelTab === tabName ? " inspector-tab-active" : ""}`}
            onClick={() => setPanelTab(tabName)}
          >
            {PANEL_TAB_LABELS[tabName]}
          </button>
        ))}
      </div>

      {panelTab === "content" && (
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
              {element.type === "image" &&
                field.key === "src" &&
                String(element.props.src ?? "").startsWith("data:") && (
                  <div className="crop-control">
                    <select
                      className="studio-input"
                      value={cropRatio}
                      onChange={(event) => setCropRatio(event.target.value)}
                      aria-label="Crop ratio"
                    >
                      {["16:9", "4:3", "1:1", "3:2", "9:16"].map((ratio) => (
                        <option key={ratio} value={ratio}>
                          {ratio}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="studio-btn studio-btn-ghost"
                      onClick={() => cropImage(element, cropRatio)}
                    >
                      Crop
                    </button>
                  </div>
                )}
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
      )}

      {panelTab === "design" && (
      <>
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
      </>
      )}

      {panelTab === "animations" && (
      <div className="panel-section">
        <p className="panel-title">Animations</p>
        {(element.animations ?? []).map((animation) => (
          <div className="anim-row" key={animation.id}>
            <span className="anim-info">
              <strong>{presetLabel(animation.preset)}</strong>
              <span>
                {triggerLabel(animation.trigger)} · {animation.duration}ms
                {animation.delay ? ` · +${animation.delay}ms` : ""}
                {animation.breakpoints && animation.breakpoints.length < 3
                  ? ` · ${animation.breakpoints.join("/")}`
                  : ""}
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

          {animPreset === "slide-up" && (
            <div className="anim-numbers">
              <label className="field">
                <span className="field-label">Direction</span>
                <select
                  className="studio-input"
                  value={animDirection}
                  onChange={(event) =>
                    setAnimDirection(
                      event.target.value as NonNullable<Animation["direction"]>,
                    )
                  }
                >
                  <option value="up">Up</option>
                  <option value="down">Down</option>
                  <option value="left">Left</option>
                  <option value="right">Right</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">Distance (px)</span>
                <input
                  className="studio-input"
                  type="number"
                  min={4}
                  step={4}
                  value={animDistance}
                  onChange={(event) => setAnimDistance(Number(event.target.value))}
                />
              </label>
            </div>
          )}

          {animPreset === "stagger" && (
            <label className="field">
              <span className="field-label">Stagger between children (ms)</span>
              <input
                className="studio-input"
                type="number"
                min={20}
                step={20}
                value={animStagger}
                onChange={(event) => setAnimStagger(Number(event.target.value))}
              />
            </label>
          )}

          <div className="anim-breakpoints">
            <span className="field-label">Play on</span>
            {(["desktop", "tablet", "mobile"] as const).map((bp) => (
              <label className="check-row" key={bp}>
                <input
                  type="checkbox"
                  checked={animBreakpoints.includes(bp)}
                  onChange={(event) =>
                    setAnimBreakpoints((current) =>
                      event.target.checked
                        ? [...current, bp]
                        : current.filter((item) => item !== bp),
                    )
                  }
                />
                {bp}
              </label>
            ))}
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
                ...(animPreset === "slide-up"
                  ? { direction: animDirection, distance: animDistance }
                  : {}),
                ...(animPreset === "stagger" ? { stagger: animStagger } : {}),
                ...(animBreakpoints.length < 3
                  ? { breakpoints: animBreakpoints }
                  : {}),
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
      )}

      {panelTab === "responsive" && (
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
      )}

      {panelTab === "advanced" && (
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
            className="studio-btn studio-btn-ghost"
            onClick={() => props.onWrap(element.id)}
          >
            Wrap in container
          </button>
          <button
            type="button"
            className="studio-btn studio-btn-danger"
            onClick={() => props.onResetStyles(element.id)}
          >
            Reset styles
          </button>
        </div>
        {element.type === "form" ? (
          <FormBindingEditor
            key={element.id}
            element={element}
            routes={props.backendRoutes}
            tables={props.backendTables}
            issues={elementIssues}
            onBinding={props.onFormBinding}
          />
        ) : (
          <BindingEditor
            key={element.id}
            element={element}
            routes={props.backendRoutes}
            tables={props.backendTables}
            issues={elementIssues}
            apiBase={props.apiBase}
            onBinding={props.onBinding}
          />
        )}
      </div>
      )}
    </aside>
  );
}
