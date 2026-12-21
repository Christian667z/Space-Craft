import type {
  Animation,
  Breakpoint,
  Element,
  Project,
} from "@spacecraft/studio-core";

export function animationClass(elementId: string, index: number): string {
  return `ai-${elementId.replace(/_/g, "-")}-${index}`;
}

export function elementAnimationClasses(element: Element): string[] {
  return (element.animations ?? []).map((_, index) =>
    animationClass(element.id, index),
  );
}

export function hasScrollAnimation(element: Element): boolean {
  return (element.animations ?? []).some(
    (animation) => animation.trigger === "scroll",
  );
}

const KEYFRAMES: Record<string, string> = {
  fade: "from { opacity: 0 } to { opacity: 1 }",
  "slide-up":
    "from { opacity: 0; transform: translateY(36px) } to { opacity: 1; transform: translateY(0) }",
  "slide-left":
    "from { opacity: 0; transform: translateX(40px) } to { opacity: 1; transform: translateX(0) }",
  zoom: "from { opacity: 0; transform: scale(1.08) } to { opacity: 1; transform: scale(1) }",
  rotate:
    "from { opacity: 0; transform: rotate(-4deg) } to { opacity: 1; transform: rotate(0) }",
  float:
    "0%, 100% { transform: translateY(0) } 50% { transform: translateY(-10px) }",
  blur: "from { opacity: 0; filter: blur(14px) } to { opacity: 1; filter: blur(0) }",
  clip: "from { opacity: 0; clip-path: inset(0 0 100% 0) } to { opacity: 1; clip-path: inset(0 0 0 0) }",
  scale:
    "from { opacity: 0; transform: scale(0.8) } to { opacity: 1; transform: scale(1) }",
  bounce:
    "0% { opacity: 0; transform: translateY(24px) } 40% { opacity: 1; transform: translateY(-10px) } 60% { transform: translateY(0) } 75% { transform: translateY(-5px) } 100% { transform: translateY(0) }",
};

export function animationKeyframesCss(): string {
  return Object.entries(KEYFRAMES)
    .map(([name, body]) => `@keyframes sc-${name} { ${body} }`)
    .join("\n");
}

function slideKeyframes(animation: Animation): { name: string; css: string } {
  const distance = animation.distance ?? 36;
  const direction =
    animation.direction ?? (animation.preset === "slide-left" ? "left" : "up");
  const from =
    direction === "up"
      ? `translateY(${distance}px)`
      : direction === "down"
        ? `translateY(-${distance}px)`
        : direction === "left"
          ? `translateX(${distance}px)`
          : `translateX(-${distance}px)`;
  const name = `sc-slide-${animation.id.replace(/_/g, "-")}`;
  return {
    name,
    css: `@keyframes ${name} { from { opacity: 0; transform: ${from}; } to { opacity: 1; transform: translate(0, 0); } }`,
  };
}

const ALL_BREAKPOINTS: Breakpoint[] = ["desktop", "tablet", "mobile"];

/** Duplique des règles pour les breakpoints activés (et neutralise les autres). */
function scopeRules(
  payload: string[],
  klass: string,
  breakpoints?: Breakpoint[],
): string[] {
  const active =
    !breakpoints || breakpoints.length === 0 || breakpoints.length === 3;
  if (active) return payload;
  const enabled = (bp: Breakpoint) => breakpoints.includes(bp);
  const neutral = `${klass} { animation: none !important; opacity: 1 !important; transform: none !important; }`;
  const output: string[] = [];
  output.push(...(enabled("desktop") ? payload : [neutral]));
  output.push(
    `@media (max-width: 980px) and (min-width: 641px) {\n${(enabled("tablet") ? payload : [neutral]).join("\n")}\n}`,
  );
  output.push(
    `@media (max-width: 640px) {\n${(enabled("mobile") ? payload : [neutral]).join("\n")}\n}`,
  );
  return output;
}

function animationPayload(
  animation: Animation,
  klass: string,
  keyframes: string[],
): string[] {
  const timing = `${animation.duration}ms ${animation.easing} ${animation.delay}ms`;
  const rules: string[] = [];

  if (animation.preset === "float") {
    rules.push(`${klass} { animation: sc-float ${timing} ease-in-out infinite; }`);
    return rules;
  }

  if (animation.preset === "stagger") {
    const step = animation.stagger ?? 80;
    const child = `${klass} > *`;
    if (animation.trigger === "scroll") {
      rules.push(`${child} { opacity: 0; }`);
      rules.push(`${klass}.in-view > * { animation: sc-slide-up ${timing} both; }`);
    } else {
      rules.push(`${child} { animation: sc-slide-up ${timing} both; }`);
    }
    for (let index = 1; index <= 8; index++) {
      rules.push(
        `${klass}${animation.trigger === "scroll" ? ".in-view" : ""} > *:nth-child(${index}) { animation-delay: ${animation.delay + (index - 1) * step}ms; }`,
      );
    }
    return rules;
  }

  let keyframe = `sc-${animation.preset}`;
  if (animation.preset === "slide-up" || animation.preset === "slide-left") {
    const custom = slideKeyframes(animation);
    keyframe = custom.name;
    keyframes.push(custom.css);
  }

  if (animation.trigger === "hover") {
    rules.push(`${klass}:hover { animation: ${keyframe} ${timing} both; }`);
  } else if (animation.trigger === "load") {
    rules.push(`${klass} { animation: ${keyframe} ${timing} both; }`);
  } else {
    rules.push(`${klass} { opacity: 0; }`);
    rules.push(`${klass}.in-view { animation: ${keyframe} ${timing} both; }`);
  }
  return rules;
}

/** CSS des animations de toutes les pages d'un projet (canvas et export). */
export function animationsCss(project: Project): string {
  const rules: string[] = [];
  const keyframes: string[] = [];

  const walk = (element: Element): void => {
    (element.animations ?? []).forEach((animation, index) => {
      const klass = `.${animationClass(element.id, index)}`;
      rules.push(
        ...scopeRules(
          animationPayload(animation, klass, keyframes),
          klass,
          animation.breakpoints,
        ),
      );
    });
    for (const child of element.children ?? []) walk(child);
  };

  for (const page of project.pages) walk(page.root);
  if (!rules.length) return "";

  return [
    animationKeyframesCss(),
    ...keyframes,
    ...rules,
    `@media (prefers-reduced-motion: reduce) {
  [class*="ai-"], [class^="ai-"] { animation: none !important; opacity: 1 !important; transform: none !important; }
}`,
  ].join("\n");
}

/** Runtime JS pour les animations "on scroll" dans l'export. */
export const SCROLL_ANIM_SCRIPT = `document.querySelectorAll(".in-anim").forEach(function (el) {
  if (!("IntersectionObserver" in window)) { el.classList.add("in-view"); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) { entry.target.classList.add("in-view"); io.unobserve(entry.target); }
    });
  }, { threshold: 0.15 });
  io.observe(el);
});`;
