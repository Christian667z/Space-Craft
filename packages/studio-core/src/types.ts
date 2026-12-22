export type Breakpoint = "desktop" | "tablet" | "mobile";

/** Sous-ensemble typé du CSS (camelCase). */
export type StyleProps = {
  // Couleurs
  color?: string;
  backgroundColor?: string;
  backgroundImage?: string;
  // Typographie
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: number | string;
  fontStyle?: "normal" | "italic";
  lineHeight?: string | number;
  letterSpacing?: string;
  textAlign?: "left" | "center" | "right" | "justify";
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  textDecoration?: string;
  // Dimensions
  width?: string;
  height?: string;
  minWidth?: string;
  maxWidth?: string;
  minHeight?: string;
  maxHeight?: string;
  // Espacement
  padding?: string;
  paddingTop?: string;
  paddingRight?: string;
  paddingBottom?: string;
  paddingLeft?: string;
  margin?: string;
  marginTop?: string;
  marginRight?: string;
  marginBottom?: string;
  marginLeft?: string;
  gap?: string;
  // Mise en page
  display?: "block" | "flex" | "grid" | "inline" | "inline-flex" | "inline-block" | "none";
  flexDirection?: "row" | "column" | "row-reverse" | "column-reverse";
  alignItems?: string;
  justifyContent?: string;
  flexWrap?: "nowrap" | "wrap";
  gridTemplateColumns?: string;
  // Apparence
  borderWidth?: string;
  borderStyle?: "none" | "solid" | "dashed" | "dotted";
  borderColor?: string;
  borderTopWidth?: string;
  borderRightWidth?: string;
  borderBottomWidth?: string;
  borderLeftWidth?: string;
  borderTopColor?: string;
  borderRightColor?: string;
  borderBottomColor?: string;
  borderLeftColor?: string;
  borderBottomStyle?: "none" | "solid" | "dashed" | "dotted";
  borderRadius?: string;
  boxShadow?: string;
  opacity?: number;
  overflow?: "visible" | "hidden" | "auto";
  backdropFilter?: string;
  // Position
  position?: "static" | "relative" | "absolute" | "fixed" | "sticky";
  top?: string;
  right?: string;
  bottom?: string;
  left?: string;
  zIndex?: number;
  // Média
  objectFit?: "cover" | "contain" | "fill" | "none";
};

export type ResponsiveStyles = {
  /** Desktop = base. */
  base: StyleProps;
  tablet?: StyleProps;
  mobile?: StyleProps;
};

export type ElementType =
  | "page"
  | "section"
  | "container"
  | "card"
  | "nav"
  | "footer"
  | "heading"
  | "text"
  | "button"
  | "image"
  | "gallery"
  | "form"
  | "html"
  | "embed"
  | "icon"
  | "divider"
  | "spacer";

export type AnimationTrigger = "load" | "scroll" | "hover";

export type AnimationPreset =
  | "fade"
  | "slide-up"
  | "slide-left"
  | "zoom"
  | "rotate"
  | "float"
  | "blur"
  | "clip"
  | "scale"
  | "bounce"
  | "stagger";

export type AnimationDirection = "up" | "down" | "left" | "right";

export type Animation = {
  id: string;
  trigger: AnimationTrigger;
  preset: AnimationPreset;
  duration: number;
  delay: number;
  easing: string;
  /** Direction du mouvement (presets slide-*). */
  direction?: AnimationDirection;
  /** Distance en px (presets slide-*). */
  distance?: number;
  /** Délai entre enfants (preset stagger), en ms. */
  stagger?: number;
  /** Breakpoints où l'animation joue (défaut : tous). */
  breakpoints?: Breakpoint[];
};

/** Liaison d'un élément aux données d'une API du Backend Studio. */
export type ApiBinding = {
  /** Chemin de la route backend (ex. /products). */
  routePath: string;
  /** Propriétés liées à des champs : { text: "name", src: "image" } */
  fieldMap: Record<string, string>;
  /** Répète le premier enfant pour chaque enregistrement. */
  repeat?: boolean;
  /** Visibilité conditionnelle sur un champ. */
  conditionField?: string;
  conditionEquals?: string;
};

/** Liaison d'un formulaire à une route de création du Backend Studio. */
export type FormBinding = {
  /** Chemin de la route backend (ex. /contact). */
  routePath: string;
  /** Champ du formulaire → colonne de la table : { email: "email" }. */
  fieldMap: Record<string, string>;
  successMessage?: string;
  errorMessage?: string;
};

export type ElementBindings = { api?: ApiBinding; form?: FormBinding };

export type Element = {
  id: string;
  type: ElementType;
  name?: string;
  props: Record<string, unknown>;
  styles: ResponsiveStyles;
  animations?: Animation[];
  bindings?: ElementBindings;
  children?: Element[];
  locked?: boolean;
  hidden?: Partial<Record<Breakpoint, boolean>>;
};

export type Page = {
  id: string;
  name: string;
  path: string;
  title: string;
  description: string;
  root: Element;
};

export type Theme = {
  colors: Record<string, string>;
  fonts: Record<string, string>;
  spacing: Record<string, string>;
  radius: Record<string, string>;
};

export type Asset = {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  width?: number;
  height?: number;
  size?: number;
};

export type ProjectSettings = {
  language: string;
  favicon?: string;
  socialImage?: string;
  seo?: { titleTemplate?: string };
  /** Base des appels API depuis le site exporté (défaut : /api/app/<projectId>). */
  apiBaseUrl?: string;
  /** Code injecté dans <head> (analytics, meta, pixels…). */
  headCode?: string;
  /** Code injecté avant </body> (scripts, chat…). */
  bodyCode?: string;
  /** CSS global appliqué à tout le site. */
  globalCss?: string;
  /** JS global chargé sur toutes les pages. */
  globalJs?: string;
};

export type Project = {
  version: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  pages: Page[];
  theme: Theme;
  assets: Asset[];
  settings: ProjectSettings;
};
