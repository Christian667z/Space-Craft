import { z } from "zod";

/** Langues supportées par la plateforme. */
export const localeSchema = z.enum(["fr", "ht", "en", "es"]);
export type Locale = z.infer<typeof localeSchema>;

/** Texte traduit : au moins une langue, clés = locales. */
export const localizedTextSchema = z
  .record(localeSchema, z.string().min(1))
  .refine((o) => Object.keys(o).length > 0, "At least one language is required");

const variableBase = {
  key: z.string().regex(/^[a-z][a-zA-Z0-9]*$/, "Variable keys must be camelCase"),
  label: localizedTextSchema,
  help: localizedTextSchema.optional(),
  group: z
    .enum(["identity", "design", "content", "contact", "advanced"])
    .default("content"),
  required: z.boolean().default(false),
};

export const listItemFieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-zA-Z0-9]*$/),
  type: z.enum(["text", "textarea"]),
  label: localizedTextSchema,
  maxLength: z.number().int().positive().max(2000).default(120),
});

const hexColor = /^#[0-9a-fA-F]{6}$/;

export const variableSchema = z.discriminatedUnion("type", [
  z.object({
    ...variableBase,
    type: z.literal("text"),
    default: z.string().optional(),
    maxLength: z.number().int().positive().max(500).default(80),
  }),
  z.object({
    ...variableBase,
    type: z.literal("textarea"),
    default: z.string().optional(),
    maxLength: z.number().int().positive().max(2000).default(500),
  }),
  z.object({
    ...variableBase,
    type: z.literal("color"),
    default: z.string().regex(hexColor).default("#F42902"),
  }),
  z.object({
    ...variableBase,
    type: z.literal("image"),
    default: z.string().optional(),
    maxSizeMb: z.number().positive().max(10).default(5),
    aspectRatio: z.string().optional(),
  }),
  z.object({
    ...variableBase,
    type: z.literal("url"),
    default: z.string().optional(),
  }),
  z.object({
    ...variableBase,
    type: z.literal("phone"),
    default: z.string().optional(),
  }),
  z.object({
    ...variableBase,
    type: z.literal("email"),
    default: z.string().optional(),
  }),
  z.object({
    ...variableBase,
    type: z.literal("boolean"),
    default: z.boolean().default(false),
  }),
  z.object({
    ...variableBase,
    type: z.literal("select"),
    default: z.string().optional(),
    options: z
      .array(z.object({ value: z.string(), label: localizedTextSchema }))
      .min(1),
  }),
  z.object({
    ...variableBase,
    type: z.literal("number"),
    default: z.number().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  z.object({
    ...variableBase,
    type: z.literal("list"),
    default: z.array(z.record(z.string(), z.string())).optional(),
    maxItems: z.number().int().positive().max(50).default(10),
    item: z.object({ fields: z.array(listItemFieldSchema).min(1) }),
  }),
]);

export type Variable = z.infer<typeof variableSchema>;
export type VariableType = Variable["type"];

export const sectionSchema = z.object({
  id: z.string().regex(/^[a-z][a-zA-Z0-9]*$/),
  label: localizedTextSchema,
  locked: z.boolean().default(false),
  optional: z.boolean().default(false),
  defaultEnabled: z.boolean().default(true),
});

export type Section = z.infer<typeof sectionSchema>;

export const templateCategorySchema = z.enum([
  "restaurant",
  "portfolio",
  "church",
  "beauty",
  "shop",
  "school",
  "realestate",
  "event",
  "health",
  "saas",
]);

export const manifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    name: z.string().min(1).max(60),
    description: z.string().min(1).max(160),
    category: templateCategorySchema,
    tags: z.array(z.string()).default([]),
    thumbnail: z.string().optional(),
    demoUrl: z.string().url().optional(),
    languages: z.array(localeSchema).min(1),
    defaultLanguage: localeSchema,
    price: z.object({
      personal: z.number().positive(),
      commercial: z.number().positive(),
    }),
    pages: z.array(z.string()).min(1).default(["index"]),
    variables: z.array(variableSchema).min(1),
    sections: z.array(sectionSchema).min(1),
  })
  .superRefine((manifest, ctx) => {
    if (!manifest.languages.includes(manifest.defaultLanguage)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "defaultLanguage must be included in languages",
        path: ["defaultLanguage"],
      });
    }
    const keys = manifest.variables.map((v) => v.key);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate variable keys",
        path: ["variables"],
      });
    }
    const ids = manifest.sections.map((s) => s.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate section ids",
        path: ["sections"],
      });
    }
  });

export type Manifest = z.infer<typeof manifestSchema>;

export function parseManifest(raw: unknown): Manifest {
  return manifestSchema.parse(raw);
}
