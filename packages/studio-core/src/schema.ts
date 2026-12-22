import { z } from "zod";
import type { Animation, ApiBinding, FormBinding } from "./types.js";

export const apiBindingSchema: z.ZodType<ApiBinding> = z.object({
  routePath: z.string().min(1).max(200),
  fieldMap: z.record(z.string(), z.string()),
  repeat: z.boolean().optional(),
  conditionField: z.string().optional(),
  conditionEquals: z.string().optional(),
});

export const formBindingSchema: z.ZodType<FormBinding> = z.object({
  routePath: z.string().min(1).max(200),
  fieldMap: z.record(z.string(), z.string()),
  successMessage: z.string().max(500).optional(),
  errorMessage: z.string().max(500).optional(),
});

export const breakpointSchema = z.enum(["desktop", "tablet", "mobile"]);

export const animationSchema: z.ZodType<Animation> = z.object({
  id: z.string().min(1),
  trigger: z.enum(["load", "scroll", "hover"]),
  preset: z.enum([
    "fade",
    "slide-up",
    "slide-left",
    "zoom",
    "rotate",
    "float",
    "blur",
    "clip",
    "scale",
    "bounce",
    "stagger",
  ]),
  duration: z.number().positive(),
  delay: z.number().nonnegative(),
  easing: z.string(),
  direction: z.enum(["up", "down", "left", "right"]).optional(),
  distance: z.number().nonnegative().optional(),
  stagger: z.number().nonnegative().optional(),
  breakpoints: z.array(breakpointSchema).optional(),
});

export const elementTypeSchema = z.enum([
  "page",
  "section",
  "container",
  "card",
  "nav",
  "footer",
  "heading",
  "text",
  "button",
  "image",
  "gallery",
  "form",
  "html",
  "embed",
  "icon",
  "divider",
  "spacer",
]);

const styleValueSchema = z.union([z.string(), z.number()]);
export const stylePropsSchema = z.record(z.string(), styleValueSchema);

export const responsiveStylesSchema = z.object({
  base: stylePropsSchema,
  tablet: stylePropsSchema.optional(),
  mobile: stylePropsSchema.optional(),
});

export type ElementShape = {
  id: string;
  type: z.infer<typeof elementTypeSchema>;
  name?: string;
  props: Record<string, unknown>;
  styles: z.infer<typeof responsiveStylesSchema>;
  animations?: Animation[];
  bindings?: { api?: ApiBinding; form?: FormBinding };
  children?: ElementShape[];
  locked?: boolean;
  hidden?: Record<string, boolean>;
};

export const elementSchema: z.ZodType<ElementShape> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    type: elementTypeSchema,
    name: z.string().optional(),
    props: z.record(z.string(), z.unknown()),
    styles: responsiveStylesSchema,
    animations: z.array(animationSchema).optional(),
    bindings: z
      .object({
        api: apiBindingSchema.optional(),
        form: formBindingSchema.optional(),
      })
      .optional(),
    children: z.array(elementSchema).optional(),
    locked: z.boolean().optional(),
    hidden: z.record(z.string(), z.boolean()).optional(),
  }),
);

export const pageSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string().startsWith("/"),
  title: z.string(),
  description: z.string(),
  root: elementSchema,
});

export const themeSchema = z.object({
  colors: z.record(z.string(), z.string()),
  fonts: z.record(z.string(), z.string()),
  spacing: z.record(z.string(), z.string()),
  radius: z.record(z.string(), z.string()),
});

export const assetSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  url: z.string(),
  mimeType: z.string(),
  width: z.number().optional(),
  height: z.number().optional(),
  size: z.number().optional(),
});

export const projectSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
  pages: z.array(pageSchema).min(1),
  theme: themeSchema,
  assets: z.array(assetSchema),
  settings: z.object({
    language: z.string(),
    favicon: z.string().optional(),
    socialImage: z.string().optional(),
    seo: z.object({ titleTemplate: z.string().optional() }).optional(),
    apiBaseUrl: z.string().optional(),
    headCode: z.string().optional(),
    bodyCode: z.string().optional(),
    globalCss: z.string().optional(),
    globalJs: z.string().optional(),
  }),
});
