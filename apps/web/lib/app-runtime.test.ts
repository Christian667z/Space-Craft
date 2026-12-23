import { describe, expect, it } from "vitest";
import { mimeTypeOf, resolveAppFile } from "./app-runtime";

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
});
