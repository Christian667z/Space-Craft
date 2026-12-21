import { z } from "zod";
import { localeSchema, type Locale, type Manifest } from "./manifest.js";

/** Configuration brute fournie par l'utilisateur (éditeur ou CLI). */
export const projectConfigSchema = z.object({
  template: z.string().optional(),
  language: localeSchema.optional(),
  license: z.enum(["personal", "commercial"]).default("personal"),
  buyer: z.string().min(1).default("Client"),
  orderId: z.string().optional(),
  variables: z.record(z.string(), z.unknown()).default({}),
  sections: z.record(z.string(), z.boolean()).default({}),
});

export type ProjectConfig = z.infer<typeof projectConfigSchema>;

export type NormalizedConfig = {
  language: Locale;
  license: "personal" | "commercial";
  buyer: string;
  orderId: string;
  values: Record<string, unknown>;
  sections: Record<string, boolean>;
};

export class ConfigValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid configuration:\n- ${issues.join("\n- ")}`);
    this.name = "ConfigValidationError";
  }
}

const urlPattern = /^https?:\/\/[^\s]+$/i;
const phonePattern = /^\+?[0-9\s().-]{6,20}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function newOrderId(): string {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SC-${date}-${random}`;
}

/**
 * Valide la config utilisateur contre le manifest du template et applique
 * les valeurs par défaut. Lève ConfigValidationError si invalide.
 */
export function normalizeConfig(
  manifest: Manifest,
  input: ProjectConfig,
): NormalizedConfig {
  const issues: string[] = [];

  const language = input.language ?? manifest.defaultLanguage;
  if (!manifest.languages.includes(language)) {
    issues.push(
      `Language "${language}" is not supported by this template (${manifest.languages.join(", ")}).`,
    );
  }

  const values: Record<string, unknown> = {};

  for (const variable of manifest.variables) {
    const raw = input.variables[variable.key];
    const value =
      raw === undefined || raw === null || raw === ""
        ? variable.default
        : raw;

    switch (variable.type) {
      case "text":
      case "textarea": {
        if (value === undefined || value === "") {
          if (variable.required) issues.push(`"${variable.key}" is required.`);
          values[variable.key] = "";
          break;
        }
        if (typeof value !== "string") {
          issues.push(`"${variable.key}" must be a string.`);
          break;
        }
        if (value.length > variable.maxLength) {
          issues.push(
            `"${variable.key}" exceeds ${variable.maxLength} characters.`,
          );
        }
        values[variable.key] = value;
        break;
      }
      case "color": {
        if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value)) {
          issues.push(`"${variable.key}" must be a #RRGGBB color.`);
          break;
        }
        values[variable.key] = value;
        break;
      }
      case "image": {
        if (value === undefined || value === "") {
          if (variable.required) issues.push(`"${variable.key}" is required.`);
          values[variable.key] = "";
          break;
        }
        if (typeof value !== "string") {
          issues.push(`"${variable.key}" must be a file path or URL.`);
          break;
        }
        values[variable.key] = value;
        break;
      }
      case "url": {
        if (value === undefined || value === "") {
          if (variable.required) issues.push(`"${variable.key}" is required.`);
          values[variable.key] = "";
          break;
        }
        if (typeof value !== "string" || !urlPattern.test(value)) {
          issues.push(`"${variable.key}" must be a valid http(s) URL.`);
          break;
        }
        values[variable.key] = value;
        break;
      }
      case "phone": {
        if (value === undefined || value === "") {
          if (variable.required) issues.push(`"${variable.key}" is required.`);
          values[variable.key] = "";
          break;
        }
        if (typeof value !== "string" || !phonePattern.test(value)) {
          issues.push(`"${variable.key}" must be a valid phone number.`);
          break;
        }
        values[variable.key] = value;
        break;
      }
      case "email": {
        if (value === undefined || value === "") {
          if (variable.required) issues.push(`"${variable.key}" is required.`);
          values[variable.key] = "";
          break;
        }
        if (typeof value !== "string" || !emailPattern.test(value)) {
          issues.push(`"${variable.key}" must be a valid email.`);
          break;
        }
        values[variable.key] = value;
        break;
      }
      case "boolean": {
        if (typeof value !== "boolean") {
          issues.push(`"${variable.key}" must be a boolean.`);
          break;
        }
        values[variable.key] = value;
        break;
      }
      case "select": {
        const allowed = variable.options.map((o) => o.value);
        if (value === undefined || value === "") {
          values[variable.key] = allowed[0];
          break;
        }
        if (typeof value !== "string" || !allowed.includes(value)) {
          issues.push(
            `"${variable.key}" must be one of: ${allowed.join(", ")}.`,
          );
          break;
        }
        values[variable.key] = value;
        break;
      }
      case "number": {
        if (value === undefined) {
          values[variable.key] = variable.default;
          break;
        }
        if (typeof value !== "number" || Number.isNaN(value)) {
          issues.push(`"${variable.key}" must be a number.`);
          break;
        }
        if (variable.min !== undefined && value < variable.min) {
          issues.push(`"${variable.key}" must be >= ${variable.min}.`);
        }
        if (variable.max !== undefined && value > variable.max) {
          issues.push(`"${variable.key}" must be <= ${variable.max}.`);
        }
        values[variable.key] = value;
        break;
      }
      case "list": {
        const items = value === undefined ? (variable.default ?? []) : value;
        if (!Array.isArray(items)) {
          issues.push(`"${variable.key}" must be a list.`);
          break;
        }
        if (items.length > variable.maxItems) {
          issues.push(
            `"${variable.key}" accepts at most ${variable.maxItems} items.`,
          );
        }
        const fieldKeys = variable.item.fields.map((f) => f.key);
        const cleanItems: Record<string, string>[] = [];
        items.forEach((item, index) => {
          if (typeof item !== "object" || item === null || Array.isArray(item)) {
            issues.push(`"${variable.key}"[${index}] must be an object.`);
            return;
          }
          const clean: Record<string, string> = {};
          for (const key of Object.keys(item)) {
            if (!fieldKeys.includes(key)) {
              issues.push(
                `"${variable.key}"[${index}] has unknown field "${key}".`,
              );
            }
          }
          for (const field of variable.item.fields) {
            const fieldValue = (item as Record<string, unknown>)[field.key];
            if (fieldValue === undefined || fieldValue === "") continue;
            if (typeof fieldValue !== "string") {
              issues.push(
                `"${variable.key}"[${index}].${field.key} must be a string.`,
              );
              continue;
            }
            if (fieldValue.length > field.maxLength) {
              issues.push(
                `"${variable.key}"[${index}].${field.key} exceeds ${field.maxLength} characters.`,
              );
            }
            clean[field.key] = fieldValue;
          }
          cleanItems.push(clean);
        });
        values[variable.key] = cleanItems;
        break;
      }
    }
  }

  const sections: Record<string, boolean> = {};
  for (const section of manifest.sections) {
    if (section.locked) {
      sections[section.id] = true;
      continue;
    }
    sections[section.id] = input.sections[section.id] ?? section.defaultEnabled;
  }
  for (const id of Object.keys(input.sections)) {
    if (!manifest.sections.some((s) => s.id === id)) {
      issues.push(`Unknown section "${id}".`);
    }
  }

  if (issues.length > 0) throw new ConfigValidationError(issues);

  return {
    language,
    license: input.license,
    buyer: input.buyer,
    orderId: input.orderId ?? newOrderId(),
    values,
    sections,
  };
}
