import { describe, expect, it } from "vitest";
import {
  cloneElementWithNewIds,
  duplicateElement,
  findElement,
  findParent,
  insertElement,
  moveElementRelative,
  moveSibling,
  removeElement,
} from "./document.js";
import { createElement } from "./project.js";

function tree() {
  const section = createElement("section");
  const heading = createElement("heading");
  const text = createElement("text");
  section.children = [heading, text];
  const page = createElement("page");
  page.children = [section];
  return { page, section, heading, text };
}

describe("document operations", () => {
  it("inserts an element without mutating the original tree", () => {
    const { page, section } = tree();
    const button = createElement("button");
    const next = insertElement(page, section.id, 1, button);

    expect(findElement(next, button.id)).toBeDefined();
    expect(findParent(next, button.id)?.id).toBe(section.id);
    expect(findElement(next, section.id)?.children?.length).toBe(3);
    // immutabilité : l'arbre d'origine n'a pas changé
    expect(findElement(page, section.id)?.children?.length).toBe(2);
  });

  it("removes an element", () => {
    const { page, heading } = tree();
    const next = removeElement(page, heading.id);
    expect(findElement(next, heading.id)).toBeUndefined();
  });

  it("moves siblings up", () => {
    const { page, heading, text } = tree();
    const moved = moveSibling(page, text.id, "up");
    expect(findParent(moved, text.id)?.children?.map((c) => c.id)).toEqual([
      text.id,
      heading.id,
    ]);
  });

  it("moves an element before a target", () => {
    const { page, heading, text } = tree();
    const moved = moveElementRelative(page, text.id, heading.id, "before");
    expect(findParent(moved, text.id)?.children?.map((c) => c.id)).toEqual([
      text.id,
      heading.id,
    ]);
  });

  it("refuses to move an element inside its own subtree", () => {
    const { page, section, heading } = tree();
    const result = moveElementRelative(page, section.id, heading.id, "inside");
    expect(result).toBe(page);
  });

  it("duplicates an element with fresh ids", () => {
    const { page, section } = tree();
    const { root, newElementId } = duplicateElement(page, section.id);
    expect(newElementId).not.toBe(section.id);
    expect(findElement(root, newElementId)?.children?.length).toBe(2);
  });

  it("clones with new ids recursively", () => {
    const { section, heading } = tree();
    const copy = cloneElementWithNewIds(section);
    expect(copy.id).not.toBe(section.id);
    expect(copy.children?.[0].id).not.toBe(heading.id);
  });
});
