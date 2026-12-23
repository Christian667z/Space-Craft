import { describe, expect, it } from "vitest";
import {
  ICONS,
  createTemplateProject,
  exportPageToHtml,
  exportSite,
  toEmbedUrl,
} from "@spacecraft/components";
import type { Element, Project } from "@spacecraft/studio-core";

function project(): Project {
  return createTemplateProject("showcase")!;
}

function firstSection(target: Project): Element {
  return target.pages[0].root.children!.find(
    (child) => child.type === "section",
  )!;
}

describe("export parity (canvas ↔ export)", () => {
  it("exports every built-in icon with its real SVG path", () => {
    const target = project();
    const section = firstSection(target);
    for (const icon of ICONS) {
      section.children!.push({
        id: `el_icon_${icon.id}`,
        type: "icon",
        props: { icon: icon.id },
        styles: { base: {} },
      });
    }
    const html = exportSite(target)["index.html"];
    for (const icon of ICONS) {
      expect(html).toContain(`<path d="${icon.path}" />`);
    }
  });

  it("converts YouTube and Vimeo URLs and keeps Maps embed URLs", () => {
    expect(toEmbedUrl("https://www.youtube.com/watch?v=abc")).toBe(
      "https://www.youtube.com/embed/abc",
    );
    expect(toEmbedUrl("https://youtu.be/xyz")).toBe(
      "https://www.youtube.com/embed/xyz",
    );
    expect(toEmbedUrl("https://vimeo.com/12345")).toBe(
      "https://player.vimeo.com/video/12345",
    );
    const maps = "https://www.google.com/maps/embed?pb=123";
    expect(toEmbedUrl(maps)).toBe(maps);
    expect(toEmbedUrl("not a url")).toBeUndefined();
  });

  it("renders icon and embed the same in page export and site export", () => {
    const target = project();
    const section = firstSection(target);
    section.children!.push({
      id: "el_icon_x",
      type: "icon",
      props: { icon: "heart" },
      styles: { base: { color: "#F42902" } },
    });
    section.children!.push({
      id: "el_embed_x",
      type: "embed",
      props: { url: "https://vimeo.com/999", title: "Demo" },
      styles: { base: {} },
    });

    const pageHtml = exportPageToHtml(target, target.pages[0].id);
    const siteHtml = exportSite(target)["index.html"];
    const heart = ICONS.find((icon) => icon.id === "heart")!;

    for (const html of [pageHtml, siteHtml]) {
      expect(html).toContain(heart.path);
      expect(html).toContain("player.vimeo.com/video/999");
    }
  });

  it("keeps tablet and mobile overrides in the exported stylesheet", () => {
    const target = project();
    const section = firstSection(target);
    section.children!.push({
      id: "el_icon_r",
      type: "icon",
      props: { icon: "star" },
      styles: {
        base: { width: "28px" },
        tablet: { width: "20px" },
        mobile: { width: "16px" },
      },
    });
    const css = exportSite(target)["assets/css/styles.css"];
    expect(css).toMatch(
      /@media \(max-width: 980px\)[\s\S]*\.el-el-icon-r \{[\s\S]*width: 20px/,
    );
    expect(css).toMatch(
      /@media \(max-width: 640px\)[\s\S]*\.el-el-icon-r \{[\s\S]*width: 16px/,
    );
  });

  it("never injects site head/body code into the editor preview export", () => {
    const target = project();
    target.settings.headCode = '<meta name="injected" />';
    target.settings.bodyCode = "<script>window.injected = true;</script>";

    // Aperçu (utilisé par l'éditeur/marketplace) : aucun code global exécuté.
    const preview = exportPageToHtml(target, target.pages[0].id);
    expect(preview).not.toContain("injected");

    // Export final : le code global est bien présent.
    const site = exportSite(target)["index.html"];
    expect(site).toContain('<meta name="injected" />');
    expect(site).toContain("window.injected = true");
  });

  it("exports API bindings and form bindings with their runtime", () => {
    const target = project();
    target.settings.apiBaseUrl = "https://api.example.com/app/1";
    const section = firstSection(target);
    section.children!.push({
      id: "el_heading_bind",
      type: "heading",
      props: { text: "Products", level: 2 },
      styles: { base: {} },
      bindings: {
        api: {
          routePath: "/products",
          fieldMap: { text: "name" },
          repeat: true,
          conditionField: "status",
          conditionEquals: "published",
        },
      },
    });
    section.children!.push({
      id: "el_form_bind",
      type: "form",
      props: { buttonLabel: "Send" },
      styles: { base: {} },
      bindings: {
        form: {
          routePath: "/contact",
          fieldMap: { email: "email", message: "body" },
          successMessage: "Sent!",
          errorMessage: "Nope",
        },
      },
    });

    const files = exportSite(target);
    const html = files["index.html"];
    expect(html).toContain("data-sc-api=");
    expect(html).toContain("data-sc-form=");
    expect(html).toContain("data-sc-form-state");
    expect(html).toContain("Sent!");

    const js = files["assets/js/main.js"];
    expect(js).toContain("https://api.example.com/app/1");
    expect(js).toContain("bindForms");
    expect(js).toContain("data-sc-state");
    expect(js).toContain("config.repeat");
    expect(js).toContain("config.conditionField");
    expect(js).toContain("payload[config.fields[inputName]]");
    // Authentification applicative branchée dans le runtime du design.
    expect(js).toContain("spacecraft_token");
    expect(js).toContain("SpaceCraftAuth");
    expect(js).toContain("authHeaders()");
    expect(js).toContain("/auth/me");

    // États loading/success/error stylés dans le CSS exporté.
    const css = files["assets/css/styles.css"];
    expect(css).toContain('[data-sc-state="loading"]');
    expect(css).toContain('[data-sc-state="success"] .form-state');
    expect(css).toContain('[data-sc-state="error"] .form-state');
  });
});
