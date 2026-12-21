import { createProject, type Project } from "@spacecraft/studio-core";
import { createElementFromType } from "./registry.js";

/** Projet de démonstration chargé au premier lancement du studio. */
export function createStarterProject(): Project {
  const project = createProject("My first site");
  const page = project.pages[0];

  const hero = createElementFromType("section");
  hero.styles.base = {
    padding: "96px 24px",
    backgroundColor: "#FDFDFF",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "20px",
    textAlign: "center",
  };

  const eyebrow = createElementFromType("text");
  eyebrow.props = { text: "SPACE CRAFT STUDIO" };
  eyebrow.styles.base = {
    fontFamily: "monospace",
    fontSize: "12px",
    letterSpacing: "0.18em",
    color: "#F42902",
    fontWeight: 700,
    margin: "0",
  };

  const heading = createElementFromType("heading");
  heading.props = { text: "Build your space", level: "1" };
  heading.styles.base = {
    fontSize: "clamp(40px, 8vw, 80px)",
    fontWeight: 800,
    lineHeight: "1.02",
    letterSpacing: "-0.04em",
    margin: "0",
  };

  const text = createElementFromType("text");
  text.props = {
    text: "Select any element to edit its content and styles. Switch breakpoints, undo your changes, then export your site.",
  };
  text.styles.base = {
    fontSize: "18px",
    lineHeight: "1.6",
    color: "#6B6B76",
    maxWidth: "560px",
    margin: "0",
  };

  const button = createElementFromType("button");
  button.props = { label: "Start editing", href: "#" };
  button.styles.base = {
    display: "inline-block",
    backgroundColor: "#F42902",
    color: "#FFFFFF",
    padding: "14px 28px",
    borderRadius: "999px",
    fontWeight: 700,
    textDecoration: "none",
  };

  hero.children = [eyebrow, heading, text, button];
  page.root.children = [hero];
  return project;
}
