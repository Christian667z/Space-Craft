import type { Animation, Element, Project } from "@spacecraft/studio-core";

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

function keyframes(preset: Animation["preset"]): string {
  return `sc-${preset}`;
}

export function animationKeyframesCss(): string {
  return `@keyframes sc-fade { from { opacity: 0 } to { opacity: 1 } }
@keyframes sc-slide-up { from { opacity: 0; transform: translateY(36px) } to { opacity: 1; transform: translateY(0) } }
@keyframes sc-slide-left { from { opacity: 0; transform: translateX(40px) } to { opacity: 1; transform: translateX(0) } }
@keyframes sc-zoom { from { opacity: 0; transform: scale(0.92) } to { opacity: 1; transform: scale(1) } }
@keyframes sc-rotate { from { opacity: 0; transform: rotate(-4deg) } to { opacity: 1; transform: rotate(0) } }
@keyframes sc-float { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-10px) } }`;
}

/** CSS des animations de toutes les pages d'un projet (canvas et export). */
export function animationsCss(project: Project): string {
  const rules: string[] = [];

  const walk = (element: Element): void => {
    (element.animations ?? []).forEach((animation, index) => {
      const klass = `.${animationClass(element.id, index)}`;
      const timing = `${animation.duration}ms ${animation.easing} ${animation.delay}ms`;
      if (animation.preset === "float") {
        rules.push(
          `${klass} { animation: sc-float ${timing} ease-in-out infinite; }`,
        );
        return;
      }
      if (animation.trigger === "hover") {
        rules.push(
          `${klass}:hover { animation: ${keyframes(animation.preset)} ${timing} both; }`,
        );
      } else if (animation.trigger === "load") {
        rules.push(
          `${klass} { animation: ${keyframes(animation.preset)} ${timing} both; }`,
        );
      } else {
        rules.push(
          `${klass} { opacity: 0; }\n${klass}.in-view { animation: ${keyframes(
            animation.preset,
          )} ${timing} both; }`,
        );
      }
    });
    for (const child of element.children ?? []) walk(child);
  };

  for (const page of project.pages) walk(page.root);
  if (!rules.length) return "";
  return `${animationKeyframesCss()}\n${rules.join("\n")}`;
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
