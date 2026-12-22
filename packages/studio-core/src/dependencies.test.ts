import { describe, expect, it } from "vitest";
import { checkBindings } from "./dependencies.js";
import { createElement, createProject } from "./project.js";

function projectWithBindings() {
  const project = createProject("Bindings");
  const page = project.pages[0];
  const section = createElement("section");
  const heading = createElement("heading", { props: { text: "Products" } });
  heading.bindings = {
    api: {
      routePath: "/products",
      fieldMap: { text: "name", src: "image" },
      conditionField: "status",
      conditionEquals: "published",
    },
  };
  const form = createElement("form");
  form.bindings = {
    form: {
      routePath: "/contact",
      fieldMap: { email: "email", message: "body" },
    },
  };
  section.children = [heading, form];
  page.root.children = [section];
  return { project, heading, form };
}

describe("Design ↔ Backend dependency sync", () => {
  it("reports fields that no longer exist in the bound table", () => {
    const { project } = projectWithBindings();
    const issues = checkBindings(
      project,
      [
        { path: "/products", tableId: "tbl_products" },
        { path: "/contact", tableId: "tbl_contact" },
      ],
      [
        { id: "tbl_products", columns: [{ key: "name" }, { key: "image" }] },
        { id: "tbl_contact", columns: [{ key: "email" }] },
      ],
    );
    expect(issues).toHaveLength(2);
    expect(issues.map((issue) => issue.kind)).toEqual([
      "missing-field",
      "missing-field",
    ]);
    expect(issues[0].message).toContain("status");
    expect(issues[1].message).toContain("body");
  });

  it("reports bindings whose route was deleted", () => {
    const { project } = projectWithBindings();
    const issues = checkBindings(project, [], []);
    expect(issues).toHaveLength(2);
    expect(issues.every((issue) => issue.kind === "missing-route")).toBe(true);
    expect(issues[0].message).toContain("/products");
    expect(issues[1].message).toContain("/contact");
  });

  it("returns nothing when everything is in sync", () => {
    const { project } = projectWithBindings();
    expect(
      checkBindings(
        project,
        [
          { path: "/products", tableId: "tbl_products" },
          { path: "/contact", tableId: "tbl_contact" },
        ],
        [
          {
            id: "tbl_products",
            columns: [{ key: "name" }, { key: "image" }, { key: "status" }],
          },
          { id: "tbl_contact", columns: [{ key: "email" }, { key: "body" }] },
        ],
      ),
    ).toEqual([]);
  });
});
