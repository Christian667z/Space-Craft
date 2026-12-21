import type { Breakpoint, ResponsiveStyles, StyleProps } from "./types.js";

/** Résout les styles effectifs pour un breakpoint (base → tablet → mobile). */
export function resolveStyles(
  styles: ResponsiveStyles,
  breakpoint: Breakpoint,
): StyleProps {
  const layers: StyleProps[] = [styles.base];
  if (breakpoint === "tablet" || breakpoint === "mobile") {
    layers.push(styles.tablet ?? {});
  }
  if (breakpoint === "mobile") {
    layers.push(styles.mobile ?? {});
  }
  return Object.assign({}, ...layers);
}

export function kebabCase(key: string): string {
  return key.replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`);
}

/** StyleProps → déclarations CSS. */
export function styleToCss(style: StyleProps): string {
  return Object.entries(style)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `  ${kebabCase(key)}: ${value};`)
    .join("\n");
}

export function breakpointKey(
  breakpoint: Breakpoint,
): "base" | "tablet" | "mobile" {
  return breakpoint === "desktop" ? "base" : breakpoint;
}
