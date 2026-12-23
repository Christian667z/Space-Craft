import { describe, expect, it } from "vitest";
import { adaptHtmlForBase, mimeTypeOf, resolveAppFile } from "./app-runtime";

const files: Record<string, string> = {
  "index.html": "<h1>home</h1>",
  "menu.html": "<h1>menu</h1>",
  "assets/css/styles.css": "body{}",
  "assets/js/main.js": "console.log(1)",
};

describe("app runtime file resolution", () => {
  it("serves the home page at the root", () => {
    expect(resolveAppFile(files, [])?.content).toBe("<h1>home</h1>");
    expect(resolveAppFile(files, [])?.mimeType).toContain("text/html");
  });

  it("maps clean URLs to page files", () => {
    expect(resolveAppFile(files, ["menu"])?.content).toBe("<h1>menu</h1>");
    expect(resolveAppFile(files, ["menu.html"])?.content).toBe("<h1>menu</h1>");
    expect(resolveAppFile(files, ["menu", ""])?.content).toBe("<h1>menu</h1>");
  });

  it("serves assets with the right mime type", () => {
    expect(resolveAppFile(files, ["assets", "css", "styles.css"])?.mimeType).toBe(
      "text/css; charset=utf-8",
    );
    expect(resolveAppFile(files, ["assets", "js", "main.js"])?.mimeType).toContain(
      "javascript",
    );
  });

  it("returns undefined for unknown paths", () => {
    expect(resolveAppFile(files, ["nope"])).toBeUndefined();
    expect(resolveAppFile(files, ["assets", "missing.png"])).toBeUndefined();
  });

  it("knows common mime types", () => {
    expect(mimeTypeOf("a.webp")).toBe("image/webp");
    expect(mimeTypeOf("a.unknown")).toBe("application/octet-stream");
  });

  it("injects a base tag and rewrites absolute internal links", () => {
    const html = `<!doctype html><html><head><title>x</title></head><body>
      <a href="/menu">Menu</a>
      <a href="/">Home</a>
      <img src="/assets/a.png" />
      <a href="https://example.com/x">external</a>
      <a href="//cdn.example.com/lib.js">protocol-relative</a>
      <form action="/api/app/prj_1/submit"></form>
    </body></html>`;
    const adapted = adaptHtmlForBase(html, "/app/prj_1");
    expect(adapted).toContain('<base href="/app/prj_1/" />');
    expect(adapted).toContain('href="/app/prj_1/menu"');
    expect(adapted).toContain('href="/app/prj_1/"');
    expect(adapted).toContain('src="/app/prj_1/assets/a.png"');
    expect(adapted).toContain('href="https://example.com/x"');
    expect(adapted).toContain('href="//cdn.example.com/lib.js"');
    // L'API garde son chemin absolu.
    expect(adapted).toContain('action="/api/app/prj_1/submit"');
  });

  it("does not inject a second base tag", () => {
    const html = `<head><base href="/x/" /></head>`;
    expect(adaptHtmlForBase(html, "/app/y")).toBe(html);
  });
});
